import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_applicant
from app.core.constants import DOCUMENT_TYPES, IMAGE_ONLY_DOCS
from app.db.session import get_db
from app.models import (
    AcademicRecord,
    AdmissionCycle,
    Applicant,
    Application,
    Document,
    Employment,
    EntranceExam,
    PhdProgram,
    ResearchDetail,
    Supervisor,
    SupervisorPreference,
)
from app.schemas.application import (
    AcademicsIn,
    ApplicationDetailOut,
    ContactIn,
    DeclarationIn,
    DocumentOut,
    EmploymentsIn,
    ExamsIn,
    PersonalIn,
    ResearchIn,
    StepIn,
)
from app.schemas.auth import MessageOut
from app.services import pdf, storage, workflow
from app.services.audit import log_action
from app.services.notify import notify
from app.services.views import application_detail

router = APIRouter(prefix="/applicant", tags=["Applicant"])


def active_cycle(db: Session) -> AdmissionCycle | None:
    return db.scalar(
        select(AdmissionCycle).where(AdmissionCycle.is_active.is_(True)).order_by(AdmissionCycle.start_date.desc())
    )


def find_application(db: Session, applicant: Applicant) -> Application | None:
    cycle = active_cycle(db)
    q = select(Application).where(Application.applicant_id == applicant.id)
    if cycle:
        found = db.scalar(q.where(Application.cycle_id == cycle.id))
        if found:
            return found
    return db.scalar(q.order_by(Application.created_at.desc()))


def get_application(db: Session, applicant: Applicant) -> Application:
    app = find_application(db, applicant)
    if app is None:
        raise HTTPException(status_code=404, detail="You have not started an application yet")
    return app


def editable_application(db: Session, applicant: Applicant) -> Application:
    app = get_application(db, applicant)
    workflow.ensure_editable(app)
    return app


@router.get("/application", response_model=ApplicationDetailOut | None)
def my_application(db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = find_application(db, applicant)
    return application_detail(db, app) if app else None


@router.post("/application", response_model=ApplicationDetailOut, status_code=201)
def start_application(db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    cycle = active_cycle(db)
    if cycle is None:
        raise HTTPException(status_code=400, detail="There is no active admission cycle at the moment")
    today = date.today()
    if not (cycle.start_date <= today <= cycle.end_date):
        raise HTTPException(status_code=400, detail="Applications are not open for the current admission cycle")
    existing = db.scalar(
        select(Application).where(Application.applicant_id == applicant.id, Application.cycle_id == cycle.id)
    )
    if existing:
        return application_detail(db, existing)
    app = Application(id=uuid.uuid4(), applicant_id=applicant.id, cycle_id=cycle.id)
    db.add(app)
    db.flush()
    workflow.record(db, app, "status", None, "draft", applicant.user, "Application started")
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.put("/application/personal", response_model=ApplicationDetailOut)
def save_personal(data: PersonalIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    program = db.get(PhdProgram, data.program_id)
    if program is None or program.cycle_id != app.cycle_id or not program.is_active:
        raise HTTPException(status_code=400, detail="Select a valid programme for the current admission cycle")
    if app.payment_status == "paid" and app.program_id and app.program_id != program.id:
        raise HTTPException(status_code=409, detail="The fee has already been paid, so the programme can no longer be changed")
    if app.program_id != program.id:
        db.execute(delete(SupervisorPreference).where(SupervisorPreference.application_id == app.id))
    app.program_id = program.id
    for field in ["date_of_birth", "gender", "nationality", "category", "is_pwd", "father_name", "mother_name", "id_proof_type"]:
        setattr(applicant, field, getattr(data, field))
    applicant.id_proof_last4 = data.id_proof_last4.upper()
    app.current_step = max(app.current_step, 2)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.put("/application/contact", response_model=ApplicationDetailOut)
def save_contact(data: ContactIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    for field, value in data.model_dump().items():
        setattr(applicant, field, value)
    app.current_step = max(app.current_step, 3)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.put("/application/academics", response_model=ApplicationDetailOut)
def save_academics(data: AcademicsIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    app.academic_records.clear()
    db.flush()
    for rec in data.records:
        app.academic_records.append(AcademicRecord(application_id=app.id, **rec.model_dump()))
    app.current_step = max(app.current_step, 4)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.put("/application/research", response_model=ApplicationDetailOut)
def save_research(data: ResearchIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    if app.program is None:
        raise HTTPException(status_code=400, detail="Complete personal information and select a programme first")
    prefs = list(dict.fromkeys(data.supervisor_preferences))
    if len(prefs) > app.cycle.max_supervisor_preferences:
        raise HTTPException(status_code=400, detail=f"You can choose at most {app.cycle.max_supervisor_preferences} supervisors")
    for sid in prefs:
        sup = db.get(Supervisor, sid)
        if sup is None or not sup.is_active or sup.department_id != app.program.department_id:
            raise HTTPException(status_code=400, detail="Choose supervisors from the department of your programme")
    values = data.model_dump(exclude={"supervisor_preferences"})
    if app.research is None:
        app.research = ResearchDetail(application_id=app.id, **values)
    else:
        for k, v in values.items():
            setattr(app.research, k, v)
    db.execute(delete(SupervisorPreference).where(SupervisorPreference.application_id == app.id))
    db.flush()
    for rank, sid in enumerate(prefs, start=1):
        db.add(SupervisorPreference(application_id=app.id, supervisor_id=sid, rank=rank))
    app.current_step = max(app.current_step, 5)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.put("/application/exams", response_model=ApplicationDetailOut)
def save_exams(data: ExamsIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    app.entrance_exams.clear()
    db.flush()
    for e in data.exams:
        app.entrance_exams.append(EntranceExam(application_id=app.id, **e.model_dump()))
    app.current_step = max(app.current_step, 6)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.put("/application/employment", response_model=ApplicationDetailOut)
def save_employment(data: EmploymentsIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    app.employments.clear()
    db.flush()
    for e in data.employments:
        app.employments.append(Employment(application_id=app.id, **e.model_dump()))
    app.current_step = max(app.current_step, 7)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.patch("/application/step", response_model=MessageOut)
def save_step(data: StepIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = get_application(db, applicant)
    if workflow.is_editable(app):
        app.current_step = max(app.current_step, data.current_step)
        db.commit()
    return MessageOut(message="Draft saved")


@router.post("/documents", response_model=DocumentOut, status_code=201)
async def upload_document(
    doc_type: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    applicant: Applicant = Depends(get_current_applicant),
):
    if doc_type not in DOCUMENT_TYPES:
        raise HTTPException(status_code=400, detail="Unknown document type")
    app = get_application(db, applicant)
    current = db.scalar(
        select(Document).where(Document.application_id == app.id, Document.doc_type == doc_type, Document.is_current.is_(True))
    )
    reupload = current is not None and current.status in {"reupload_requested", "rejected"}
    if not workflow.is_editable(app) and not reupload:
        raise HTTPException(status_code=409, detail="Documents can only be changed while the application is a draft or when a re-upload is requested")
    saved = await storage.save_upload(file, allow_pdf=doc_type not in IMAGE_ONLY_DOCS)
    version = 1
    if current:
        current.is_current = False
        version = current.version + 1
    doc = Document(application_id=app.id, doc_type=doc_type, version=version, status="pending", **saved)
    db.add(doc)
    if reupload and not workflow.is_editable(app):
        workflow.record(db, app, "documents", app.doc_verification_status, "in_progress", applicant.user, f"Re-uploaded {DOCUMENT_TYPES[doc_type]}")
        app.doc_verification_status = "in_progress"
    db.commit()
    db.refresh(doc)
    return doc


@router.delete("/documents/{doc_id}", response_model=MessageOut)
def delete_document(doc_id: uuid.UUID, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    doc = db.get(Document, doc_id)
    if doc is None or doc.application_id != app.id or not doc.is_current:
        raise HTTPException(status_code=404, detail="Document not found")
    doc.is_current = False
    db.commit()
    return MessageOut(message="Document removed")


@router.get("/documents/{doc_id}/file")
def my_document_file(doc_id: uuid.UUID, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = get_application(db, applicant)
    doc = db.get(Document, doc_id)
    if doc is None or doc.application_id != app.id:
        raise HTTPException(status_code=404, detail="Document not found")
    return FileResponse(
        storage.file_path(doc.storage_key),
        media_type=doc.content_type,
        filename=doc.original_filename,
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/application/declaration", response_model=ApplicationDetailOut)
def accept_declaration(data: DeclarationIn, db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = editable_application(db, applicant)
    app.declaration_accepted = data.accepted
    app.declaration_at = datetime.now(timezone.utc) if data.accepted else None
    app.current_step = max(app.current_step, 9 if data.accepted else 8)
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.post("/application/submit", response_model=ApplicationDetailOut)
def submit_application(
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    applicant: Applicant = Depends(get_current_applicant),
):
    app = editable_application(db, applicant)
    resubmission = app.status == "correction_requested"
    if not resubmission and date.today() > app.cycle.end_date:
        raise HTTPException(status_code=400, detail="The application deadline has passed")
    problems = workflow.missing_items(app)
    if problems:
        raise HTTPException(status_code=400, detail={"message": "Application is incomplete", "missing": problems})
    if not app.declaration_accepted:
        raise HTTPException(status_code=400, detail="Accept the declaration before submitting")
    if app.application_number is None:
        app.application_number = workflow.next_application_number(db, app)
    app.submitted_at = datetime.now(timezone.utc)
    app.correction_note = None if resubmission else app.correction_note
    workflow.set_status(db, app, "submitted", applicant.user, "Resubmitted after correction" if resubmission else "Final submission")
    if resubmission:
        app.doc_verification_status = "in_progress"
    log_action(db, applicant.user, "application.submit", "application", app.id, {"number": app.application_number}, request)
    notify(
        db,
        applicant.user,
        "Application submitted",
        f"Your PhD application {app.application_number} has been submitted successfully. "
        "You can track its progress on your dashboard.",
        "/applicant/status",
        background,
    )
    db.commit()
    db.refresh(app)
    return application_detail(db, app)


@router.get("/application/pdf")
def application_pdf(db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = get_application(db, applicant)
    content = pdf.application_summary(app)
    name = f"{app.application_number or 'application-draft'}.pdf"
    return Response(content, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/admission-letter")
def admission_letter(db: Session = Depends(get_db), applicant: Applicant = Depends(get_current_applicant)):
    app = get_application(db, applicant)
    d = app.decision
    if d is None or not d.is_published or d.offer_letter_number is None:
        raise HTTPException(status_code=404, detail="No admission letter is available")
    content = pdf.admission_letter(d, app)
    return Response(
        content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="admission-letter-{app.application_number}.pdf"'},
    )
