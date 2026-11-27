"""Admission coordinator / super admin: review and process applications."""

import csv
import io
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_staff
from app.core.constants import DOCUMENT_TYPES, OFFER_DECISIONS
from app.db.session import get_db
from app.models import (
    AdmissionDecision,
    Applicant,
    Application,
    Department,
    Document,
    DocumentReview,
    Evaluation,
    Interview,
    PhdProgram,
    StatusHistory,
    Supervisor,
    User,
)
from app.schemas.admin import (
    AllocateIn,
    ApplicationListItem,
    AssignEvaluatorsIn,
    CorrectionIn,
    DecisionIn,
    DocumentReviewIn,
    EligibilityIn,
    EvaluationOut,
    ExamUpdateIn,
    HistoryOut,
    InterviewIn,
    InterviewUpdateIn,
    Page,
    PublishIn,
)
from app.schemas.application import ApplicationDetailOut, DocumentReviewOut, InterviewOut
from app.schemas.auth import MessageOut
from app.services import storage, workflow
from app.services.audit import log_action
from app.services.notify import notify
from app.services.views import application_detail

router = APIRouter(prefix="/admin", tags=["Admin: Applications"])


def load_app(db: Session, app_id: uuid.UUID) -> Application:
    app = db.get(Application, app_id)
    if app is None or app.status == "draft":
        raise HTTPException(status_code=404, detail="Application not found")
    return app


def _list_query(status: str | None, program_id: uuid.UUID | None, department_id: uuid.UUID | None, search: str | None):
    q = (
        select(Application, User, PhdProgram, Department, Applicant, AdmissionDecision)
        .join(Applicant, Application.applicant_id == Applicant.id)
        .join(User, Applicant.user_id == User.id)
        .outerjoin(PhdProgram, Application.program_id == PhdProgram.id)
        .outerjoin(Department, PhdProgram.department_id == Department.id)
        .outerjoin(AdmissionDecision, AdmissionDecision.application_id == Application.id)
        .where(Application.status != "draft")
    )
    if status:
        q = q.where(Application.status == status)
    if program_id:
        q = q.where(Application.program_id == program_id)
    if department_id:
        q = q.where(PhdProgram.department_id == department_id)
    if search:
        like = f"%{search.strip()}%"
        q = q.where(or_(User.full_name.ilike(like), User.email.ilike(like), Application.application_number.ilike(like)))
    return q


def _item(row) -> ApplicationListItem:
    app, user, program, dept, applicant, decision = row
    return ApplicationListItem(
        id=app.id,
        application_number=app.application_number,
        applicant_name=user.full_name,
        email=user.email,
        program=program.name if program else None,
        department=dept.name if dept else None,
        category=applicant.category,
        status=app.status,
        payment_status=app.payment_status,
        doc_verification_status=app.doc_verification_status,
        exam_status=app.exam_status,
        interview_status=app.interview_status,
        decision=decision.decision if decision else None,
        submitted_at=app.submitted_at,
    )


@router.get("/applications", response_model=Page)
def list_applications(
    status: str | None = None,
    program_id: uuid.UUID | None = None,
    department_id: uuid.UUID | None = None,
    search: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_staff),
):
    q = _list_query(status, program_id, department_id, search)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.execute(q.order_by(Application.submitted_at.desc().nullslast()).offset((page - 1) * size).limit(size)).all()
    return Page(items=[_item(r) for r in rows], total=total, page=page, size=size)


@router.get("/applications/export")
def export_applications(
    request: Request,
    status: str | None = None,
    program_id: uuid.UUID | None = None,
    department_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    rows = db.execute(_list_query(status, program_id, department_id, None).order_by(Application.application_number)).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Application No", "Name", "Email", "Department", "Programme", "Category", "Status", "Payment", "Documents", "Exam", "Interview", "Decision", "Submitted"]
    )
    for r in rows:
        i = _item(r)
        writer.writerow(
            [i.application_number, i.applicant_name, i.email, i.department, i.program, i.category, i.status, i.payment_status,
             i.doc_verification_status, i.exam_status, i.interview_status, i.decision or "", i.submitted_at.isoformat() if i.submitted_at else ""]
        )
    log_action(db, user, "applications.export", "application", None, {"count": len(rows)}, request)
    db.commit()
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="applications.csv"'},
    )


class AdminApplicationOut(BaseModel):
    detail: ApplicationDetailOut
    applicant_name: str
    applicant_email: str
    applicant_mobile: str | None
    history: list[HistoryOut]
    reviews: dict[str, list[DocumentReviewOut]]
    evaluations: list[EvaluationOut]
    interviews: list[InterviewOut]
    scores: dict


def _evaluation_out(e: Evaluation) -> EvaluationOut:
    return EvaluationOut(
        id=e.id,
        application_id=e.application_id,
        supervisor_id=e.supervisor_id,
        supervisor_name=e.supervisor.name,
        evaluation_type=e.evaluation_type,
        status=e.status,
        score=e.score,
        comments=e.comments,
        recommendation=e.recommendation,
        submitted_at=e.submitted_at,
        created_at=e.created_at,
    )


@router.get("/applications/{app_id}", response_model=AdminApplicationOut)
def get_application(app_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    app = load_app(db, app_id)
    user = app.applicant.user
    history = db.scalars(
        select(StatusHistory).where(StatusHistory.application_id == app.id).order_by(StatusHistory.created_at.desc())
    ).all()
    reviews: dict[str, list[DocumentReviewOut]] = {}
    for r in db.scalars(select(DocumentReview).where(DocumentReview.application_id == app.id).order_by(DocumentReview.created_at)).all():
        reviews.setdefault(str(r.document_id), []).append(DocumentReviewOut.model_validate(r))
    evaluations = db.scalars(select(Evaluation).where(Evaluation.application_id == app.id).order_by(Evaluation.created_at)).all()
    interviews = db.scalars(select(Interview).where(Interview.application_id == app.id).order_by(Interview.scheduled_at.desc())).all()
    return AdminApplicationOut(
        detail=application_detail(db, app, applicant_view=False),
        applicant_name=user.full_name,
        applicant_email=user.email,
        applicant_mobile=user.mobile,
        history=[HistoryOut.model_validate(h) for h in history],
        reviews=reviews,
        evaluations=[_evaluation_out(e) for e in evaluations],
        interviews=[InterviewOut.model_validate(i) for i in interviews],
        scores=workflow.score_breakdown(db, app),
    )


@router.post("/applications/{app_id}/start-review", response_model=MessageOut)
def start_review(app_id: uuid.UUID, request: Request, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    app = load_app(db, app_id)
    if app.status != "submitted":
        raise HTTPException(status_code=409, detail="Only newly submitted applications can be moved to review")
    workflow.set_status(db, app, "under_review", user, "Verification started")
    if app.doc_verification_status == "pending":
        app.doc_verification_status = "in_progress"
    log_action(db, user, "application.start_review", "application", app.id, request=request)
    db.commit()
    return MessageOut(message="Application moved to review")


def _refresh_doc_status(db: Session, app: Application, actor: User, background: BackgroundTasks) -> None:
    required = set(workflow.required_documents(app))
    current = {d.doc_type: d for d in app.documents if d.is_current}
    statuses = [d.status for d in current.values()]
    if any(s == "reupload_requested" for s in statuses):
        new = "reupload_requested"
    elif any(s == "rejected" for s in statuses):
        new = "rejected"
    elif required.issubset(current.keys()) and all(current[c].status == "approved" for c in required) and all(
        s == "approved" for s in statuses
    ):
        new = "approved"
    else:
        new = "in_progress"
    if new != app.doc_verification_status:
        workflow.record(db, app, "documents", app.doc_verification_status, new, actor)
        app.doc_verification_status = new
        if new == "approved":
            notify(db, app.applicant.user, "Documents verified", "All your uploaded documents have been verified.", "/applicant/status", background)


@router.post("/documents/{doc_id}/review", response_model=MessageOut)
def review_document(
    doc_id: uuid.UUID,
    data: DocumentReviewIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    doc = db.get(Document, doc_id)
    if doc is None or not doc.is_current:
        raise HTTPException(status_code=404, detail="Document not found")
    app = load_app(db, doc.application_id)
    if app.status in {"draft", "enrolled"}:
        raise HTTPException(status_code=409, detail="Documents cannot be reviewed at this stage")
    doc.status = data.action
    doc.rejection_reason = data.reason if data.action != "approved" else None
    db.add(DocumentReview(document_id=doc.id, application_id=app.id, reviewer_id=user.id, action=data.action, reason=data.reason))
    label = DOCUMENT_TYPES.get(doc.doc_type, doc.doc_type)
    if data.action == "reupload_requested":
        notify(
            db,
            app.applicant.user,
            "Document re-upload requested",
            f"Please upload your {label} again. Reason: {data.reason}",
            "/applicant/documents",
            background,
        )
    elif data.action == "rejected":
        notify(db, app.applicant.user, "Document rejected", f"Your {label} was rejected. Reason: {data.reason}", "/applicant/documents", background)
    db.flush()
    db.refresh(app)
    _refresh_doc_status(db, app, user, background)
    log_action(db, user, f"document.{data.action}", "document", doc.id, {"application": app.application_number, "type": doc.doc_type}, request)
    db.commit()
    return MessageOut(message="Document review saved")


@router.get("/documents/{doc_id}/file")
def document_file(doc_id: uuid.UUID, request: Request, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    log_action(db, user, "document.view", "document", doc.id, request=request)
    db.commit()
    return FileResponse(
        storage.file_path(doc.storage_key),
        media_type=doc.content_type,
        filename=doc.original_filename,
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/applications/{app_id}/eligibility", response_model=MessageOut)
def set_eligibility(
    app_id: uuid.UUID,
    data: EligibilityIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    if app.status not in {"submitted", "under_review", "verified", "not_eligible"}:
        raise HTTPException(status_code=409, detail="Eligibility cannot be changed at this stage")
    if data.status == "eligible" and app.doc_verification_status != "approved":
        raise HTTPException(status_code=409, detail="Approve all required documents before marking the applicant eligible")
    workflow.record(db, app, "eligibility", app.eligibility_status, data.status, user, data.note)
    app.eligibility_status = data.status
    if data.status == "eligible":
        workflow.set_status(db, app, "verified", user, data.note)
        notify(db, app.applicant.user, "Application verified", "Your application has been verified and found eligible for the next stage.", "/applicant/status", background)
    else:
        workflow.set_status(db, app, "not_eligible", user, data.note)
        notify(
            db,
            app.applicant.user,
            "Eligibility update",
            f"Your application does not meet the eligibility requirements. {data.note or ''}".strip(),
            "/applicant/status",
            background,
        )
    log_action(db, user, "application.eligibility", "application", app.id, data.model_dump(), request)
    db.commit()
    return MessageOut(message="Eligibility updated")


@router.post("/applications/{app_id}/request-correction", response_model=MessageOut)
def request_correction(
    app_id: uuid.UUID,
    data: CorrectionIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    if app.status not in {"submitted", "under_review", "verified"}:
        raise HTTPException(status_code=409, detail="Corrections can only be requested before interviews and decisions")
    app.correction_note = data.note
    app.declaration_accepted = False
    workflow.set_status(db, app, "correction_requested", user, data.note)
    notify(
        db,
        app.applicant.user,
        "Correction requested",
        f"The admission office has unlocked your application for correction: {data.note}",
        "/applicant/application",
        background,
    )
    log_action(db, user, "application.request_correction", "application", app.id, {"note": data.note}, request)
    db.commit()
    return MessageOut(message="Correction requested; the application is unlocked for the applicant")


@router.post("/applications/{app_id}/exam", response_model=MessageOut)
def update_exam(
    app_id: uuid.UUID,
    data: ExamUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    if data.exam_status == "qualified" and data.exam_score is None:
        raise HTTPException(status_code=400, detail="Enter the normalised exam score (out of 100) for qualified candidates")
    workflow.record(db, app, "exam", app.exam_status, data.exam_status, user, data.note)
    app.exam_status = data.exam_status
    app.exam_score = data.exam_score
    log_action(db, user, "application.exam", "application", app.id, data.model_dump(), request)
    db.commit()
    return MessageOut(message="Examination details updated")


@router.post("/applications/{app_id}/evaluators", response_model=list[EvaluationOut])
def assign_evaluators(
    app_id: uuid.UUID,
    data: AssignEvaluatorsIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    created = []
    for sid in dict.fromkeys(data.supervisor_ids):
        sup = db.get(Supervisor, sid)
        if sup is None or not sup.is_active:
            raise HTTPException(status_code=400, detail="Supervisor not found or inactive")
        exists = db.scalar(
            select(Evaluation).where(
                Evaluation.application_id == app.id,
                Evaluation.supervisor_id == sid,
                Evaluation.evaluation_type == data.evaluation_type,
            )
        )
        if exists:
            continue
        ev = Evaluation(application_id=app.id, supervisor_id=sid, evaluation_type=data.evaluation_type)
        db.add(ev)
        created.append(ev)
        if sup.user_id:
            faculty_user = db.get(User, sup.user_id)
            if faculty_user:
                notify(
                    db,
                    faculty_user,
                    "New evaluation assigned",
                    f"You have been assigned the {data.evaluation_type} evaluation of application {app.application_number}.",
                    "/faculty/assignments",
                    background,
                )
    log_action(db, user, "application.assign_evaluators", "application", app.id, data.model_dump(), request)
    db.commit()
    for ev in created:
        db.refresh(ev)
    return [_evaluation_out(e) for e in created]


@router.delete("/evaluations/{evaluation_id}", response_model=MessageOut)
def remove_evaluator(evaluation_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    ev = db.get(Evaluation, evaluation_id)
    if ev is None:
        raise HTTPException(status_code=404, detail="Evaluation not found")
    if ev.status == "submitted":
        raise HTTPException(status_code=409, detail="Submitted evaluations cannot be removed")
    db.delete(ev)
    log_action(db, user, "evaluation.remove", "evaluation", evaluation_id)
    db.commit()
    return MessageOut(message="Evaluator removed")


@router.post("/applications/{app_id}/interviews", response_model=InterviewOut, status_code=201)
def schedule_interview(
    app_id: uuid.UUID,
    data: InterviewIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    if app.eligibility_status != "eligible":
        raise HTTPException(status_code=409, detail="Only eligible applicants can be scheduled for an interview")
    if app.exam_status not in {"qualified", "exempted"}:
        raise HTTPException(status_code=409, detail="The applicant must qualify or be exempted from the entrance exam first")
    if data.scheduled_at.tzinfo is None:
        data.scheduled_at = data.scheduled_at.replace(tzinfo=timezone.utc)
    if data.scheduled_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Interview time must be in the future")
    for old in db.scalars(select(Interview).where(Interview.application_id == app.id, Interview.status == "scheduled")).all():
        old.status = "cancelled"
    interview = Interview(application_id=app.id, created_by=user.id, **data.model_dump())
    db.add(interview)
    workflow.record(db, app, "interview", app.interview_status, "scheduled", user)
    app.interview_status = "scheduled"
    workflow.set_status(db, app, "interview_scheduled", user)
    when = data.scheduled_at.strftime("%d %b %Y, %I:%M %p UTC")
    notify(
        db,
        app.applicant.user,
        "Interview scheduled",
        f"Your interview is scheduled on {when} ({data.mode}). Venue / link: {data.venue_or_link}.",
        "/applicant/interview",
        background,
    )
    log_action(db, user, "interview.schedule", "application", app.id, data.model_dump(), request)
    db.commit()
    db.refresh(interview)
    return interview


@router.put("/interviews/{interview_id}", response_model=InterviewOut)
def update_interview(
    interview_id: uuid.UUID,
    data: InterviewUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    interview = db.get(Interview, interview_id)
    if interview is None:
        raise HTTPException(status_code=404, detail="Interview not found")
    app = load_app(db, interview.application_id)
    if data.status == "completed" and data.score is None:
        raise HTTPException(status_code=400, detail="Enter the interview score")
    interview.status = data.status
    interview.score = data.score
    interview.remarks = data.remarks
    new_status = {"completed": "completed", "absent": "absent", "cancelled": "cancelled", "scheduled": "scheduled"}[data.status]
    workflow.record(db, app, "interview", app.interview_status, new_status, user, data.remarks)
    app.interview_status = new_status
    log_action(db, user, "interview.update", "interview", interview.id, data.model_dump(), request)
    db.commit()
    db.refresh(interview)
    return interview


@router.post("/applications/{app_id}/allocate-supervisor", response_model=MessageOut)
def allocate_supervisor(
    app_id: uuid.UUID,
    data: AllocateIn,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    sup = db.scalar(select(Supervisor).where(Supervisor.id == data.supervisor_id).with_for_update(of=Supervisor))
    if sup is None or not sup.is_active:
        raise HTTPException(status_code=404, detail="Supervisor not found")
    if app.program and sup.department_id != app.program.department_id:
        raise HTTPException(status_code=400, detail="Supervisor must belong to the programme's department")
    if app.allocated_supervisor_id == sup.id:
        return MessageOut(message="Supervisor already allocated")
    if sup.available_vacancies <= 0:
        raise HTTPException(status_code=409, detail="This supervisor has no vacancies left")
    if app.allocated_supervisor_id:
        old = db.scalar(select(Supervisor).where(Supervisor.id == app.allocated_supervisor_id).with_for_update(of=Supervisor))
        if old and old.current_scholars > 0:
            old.current_scholars -= 1
    sup.current_scholars += 1
    app.allocated_supervisor_id = sup.id
    workflow.record(db, app, "supervisor", None, sup.name, user)
    log_action(db, user, "application.allocate_supervisor", "application", app.id, {"supervisor": sup.name}, request)
    db.commit()
    return MessageOut(message=f"{sup.name} allocated as supervisor")


@router.post("/applications/{app_id}/decision", response_model=MessageOut)
def record_decision(
    app_id: uuid.UUID,
    data: DecisionIn,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    if app.status == "enrolled":
        raise HTTPException(status_code=409, detail="The applicant is already enrolled")
    if data.decision in OFFER_DECISIONS and app.eligibility_status != "eligible":
        raise HTTPException(status_code=409, detail="Only eligible applicants can be selected")
    scores = workflow.score_breakdown(db, app)
    d = app.decision
    if d is None:
        d = AdmissionDecision(application_id=app.id, decision=data.decision)
        db.add(d)
    elif d.is_published and d.decision != data.decision:
        workflow.record(db, app, "decision", d.decision, data.decision, user, "Published decision changed")
    d.decision = data.decision
    d.remarks = data.remarks
    d.total_score = scores["total"]
    d.decided_by = user.id
    log_action(db, user, "application.decision", "application", app.id, data.model_dump(), request)
    db.commit()
    return MessageOut(message="Decision recorded. Publish the merit list to notify applicants.")


class MeritRow(BaseModel):
    rank: int
    application_id: uuid.UUID
    application_number: str | None
    applicant_name: str
    category: str | None
    exam: float | None
    proposal: float | None
    interview: float | None
    total: float
    decision: str | None
    is_published: bool


@router.get("/merit-list", response_model=list[MeritRow])
def merit_list(program_id: uuid.UUID, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    apps = db.scalars(
        select(Application).where(
            Application.program_id == program_id,
            Application.eligibility_status == "eligible",
            Application.status.not_in(["draft", "correction_requested"]),
        )
    ).all()
    rows = []
    for a in apps:
        s = workflow.score_breakdown(db, a)
        rows.append((a, s))
    rows.sort(key=lambda r: (-r[1]["total"], -(r[1]["exam"] or 0), r[0].submitted_at or datetime.max.replace(tzinfo=timezone.utc)))
    return [
        MeritRow(
            rank=i,
            application_id=a.id,
            application_number=a.application_number,
            applicant_name=a.applicant.user.full_name,
            category=a.applicant.category,
            exam=s["exam"],
            proposal=s["proposal"],
            interview=s["interview"],
            total=s["total"],
            decision=a.decision.decision if a.decision else None,
            is_published=bool(a.decision and a.decision.is_published),
        )
        for i, (a, s) in enumerate(rows, start=1)
    ]


@router.post("/merit-list/publish", response_model=MessageOut)
def publish_results(
    data: PublishIn,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    program = db.get(PhdProgram, data.program_id)
    if program is None:
        raise HTTPException(status_code=404, detail="Programme not found")
    ranking = {r.application_id: r for r in merit_list(data.program_id, db, user)}
    decisions = db.scalars(
        select(AdmissionDecision)
        .join(Application, Application.id == AdmissionDecision.application_id)
        .where(Application.program_id == program.id, AdmissionDecision.decision != "pending_review")
    ).all()
    if not decisions:
        raise HTTPException(status_code=400, detail="Record decisions before publishing results")
    offers = sum(1 for d in decisions if d.decision in OFFER_DECISIONS)
    if offers > program.total_seats:
        raise HTTPException(status_code=409, detail=f"{offers} offers exceed the {program.total_seats} available seats")
    published = 0
    for d in decisions:
        if d.is_published:
            continue
        app = db.get(Application, d.application_id)
        if app is None:
            continue
        row = ranking.get(app.id)
        d.merit_rank = row.rank if row else None
        d.total_score = row.total if row else d.total_score
        d.is_published = True
        if d.decision in OFFER_DECISIONS and not d.offer_letter_number:
            d.offer_letter_number = f"OFFER/{app.cycle.code}/{app.application_number}"
        workflow.set_status(db, app, "decision_published", user, d.decision)
        workflow.record(db, app, "decision", None, d.decision, user)
        msg = {
            "selected": "Congratulations! You have been selected for admission. Download your admission letter and pay the admission fee from the portal.",
            "provisionally_selected": "You have been provisionally selected. Download your provisional admission letter and follow the instructions.",
            "waitlisted": "You have been placed on the waitlist. We will inform you if a seat becomes available.",
            "rejected": "We regret to inform you that you have not been selected this time.",
        }[d.decision]
        notify(db, app.applicant.user, "Admission decision published", msg, "/applicant/status", background)
        published += 1
    log_action(db, user, "results.publish", "program", program.id, {"published": published}, request)
    db.commit()
    return MessageOut(message=f"Published {published} decisions")


@router.post("/applications/{app_id}/enroll", response_model=MessageOut)
def enroll(
    app_id: uuid.UUID,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    app = load_app(db, app_id)
    d = app.decision
    if d is None or not d.is_published or d.decision not in OFFER_DECISIONS:
        raise HTTPException(status_code=409, detail="Only applicants with a published offer can be enrolled")
    if app.admission_fee_status != "paid":
        raise HTTPException(status_code=409, detail="The admission fee has not been paid yet")
    if app.status == "enrolled":
        raise HTTPException(status_code=409, detail="Already enrolled")
    app.enrollment_number = workflow.next_enrollment_number(db, app)
    app.enrolled_at = datetime.now(timezone.utc)
    workflow.set_status(db, app, "enrolled", user, app.enrollment_number)
    notify(
        db,
        app.applicant.user,
        "Enrollment completed",
        f"Welcome to the PhD programme! Your enrollment number is {app.enrollment_number}.",
        "/applicant/status",
        background,
    )
    log_action(db, user, "application.enroll", "application", app.id, {"enrollment": app.enrollment_number}, request)
    db.commit()
    return MessageOut(message=f"Enrolled with number {app.enrollment_number}")
