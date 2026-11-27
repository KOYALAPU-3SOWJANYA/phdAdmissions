"""Research supervisor / faculty portal. Faculty only see applications assigned to them."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_supervisor, require_faculty
from app.db.session import get_db
from app.models import Application, Document, Evaluation, Interview, Supervisor, SupervisorPreference, User
from app.schemas.admin import EvaluationOut, EvaluationSubmitIn
from app.schemas.application import (
    AcademicRecordOut,
    DocumentOut,
    EntranceExamOut,
    EmploymentOut,
    InterviewOut,
    ResearchOut,
)
from app.schemas.catalog import SupervisorOut
from app.services import storage
from app.services.audit import log_action

router = APIRouter(prefix="/faculty", tags=["Faculty"])


class AssignmentOut(BaseModel):
    evaluation: EvaluationOut
    application_number: str | None
    applicant_name: str
    program: str | None
    research_area: str | None
    proposal_title: str | None
    preference_rank: int | None


class FacultyApplicationOut(BaseModel):
    application_id: uuid.UUID
    application_number: str | None
    applicant_name: str
    category: str | None
    program: str | None
    department: str | None
    exam_status: str
    exam_score: float | None
    research: ResearchOut | None
    academic_records: list[AcademicRecordOut]
    entrance_exams: list[EntranceExamOut]
    employments: list[EmploymentOut]
    documents: list[DocumentOut]
    interviews: list[InterviewOut]
    my_evaluations: list[EvaluationOut]


def _eval_out(e: Evaluation) -> EvaluationOut:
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


def _assigned_app(db: Session, sup: Supervisor, app_id: uuid.UUID) -> Application:
    assigned = db.scalar(select(Evaluation.id).where(Evaluation.application_id == app_id, Evaluation.supervisor_id == sup.id))
    app = db.get(Application, app_id)
    if not assigned or app is None:
        raise HTTPException(status_code=404, detail="Application not found or not assigned to you")
    return app


@router.get("/profile", response_model=SupervisorOut)
def profile(sup: Supervisor = Depends(get_current_supervisor)):
    return sup


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), sup: Supervisor = Depends(get_current_supervisor)):
    counts = dict(
        db.execute(
            select(Evaluation.status, func.count()).where(Evaluation.supervisor_id == sup.id).group_by(Evaluation.status)
        ).all()
    )
    preferred = db.scalar(select(func.count()).select_from(SupervisorPreference).where(SupervisorPreference.supervisor_id == sup.id)) or 0
    upcoming = db.scalars(
        select(Interview)
        .join(Evaluation, Evaluation.application_id == Interview.application_id)
        .where(
            Evaluation.supervisor_id == sup.id,
            Interview.status == "scheduled",
            Interview.scheduled_at >= datetime.now(timezone.utc),
        )
        .order_by(Interview.scheduled_at)
        .distinct()
        .limit(10)
    ).all()
    return {
        "pending": counts.get("assigned", 0),
        "submitted": counts.get("submitted", 0),
        "preferred_by": preferred,
        "available_vacancies": sup.available_vacancies,
        "current_scholars": sup.current_scholars,
        "upcoming_interviews": [InterviewOut.model_validate(i) for i in upcoming],
    }


@router.get("/assignments", response_model=list[AssignmentOut])
def assignments(status: str | None = None, db: Session = Depends(get_db), sup: Supervisor = Depends(get_current_supervisor)):
    q = select(Evaluation).where(Evaluation.supervisor_id == sup.id).order_by(Evaluation.created_at.desc())
    if status:
        q = q.where(Evaluation.status == status)
    result = []
    for e in db.scalars(q).all():
        app = db.get(Application, e.application_id)
        if app is None:
            continue
        rank = db.scalar(
            select(SupervisorPreference.rank).where(
                SupervisorPreference.application_id == app.id, SupervisorPreference.supervisor_id == sup.id
            )
        )
        result.append(
            AssignmentOut(
                evaluation=_eval_out(e),
                application_number=app.application_number,
                applicant_name=app.applicant.user.full_name,
                program=app.program.name if app.program else None,
                research_area=app.research.research_area if app.research else None,
                proposal_title=app.research.proposal_title if app.research else None,
                preference_rank=rank,
            )
        )
    return result


@router.get("/applications/{app_id}", response_model=FacultyApplicationOut)
def application(app_id: uuid.UUID, db: Session = Depends(get_db), sup: Supervisor = Depends(get_current_supervisor)):
    app = _assigned_app(db, sup, app_id)
    evals = db.scalars(select(Evaluation).where(Evaluation.application_id == app.id, Evaluation.supervisor_id == sup.id)).all()
    interviews = db.scalars(select(Interview).where(Interview.application_id == app.id).order_by(Interview.scheduled_at.desc())).all()
    return FacultyApplicationOut(
        application_id=app.id,
        application_number=app.application_number,
        applicant_name=app.applicant.user.full_name,
        category=app.applicant.category,
        program=app.program.name if app.program else None,
        department=app.program.department.name if app.program else None,
        exam_status=app.exam_status,
        exam_score=app.exam_score,
        research=ResearchOut.model_validate(app.research) if app.research else None,
        academic_records=[AcademicRecordOut.model_validate(r) for r in app.academic_records],
        entrance_exams=[EntranceExamOut.model_validate(x) for x in app.entrance_exams],
        employments=[EmploymentOut.model_validate(x) for x in app.employments],
        documents=[
            DocumentOut.model_validate(d)
            for d in app.documents
            if d.is_current and d.doc_type in {"research_proposal", "masters", "marks_memo", "exam_scorecard", "experience_certificate", "photo"}
        ],
        interviews=[InterviewOut.model_validate(i) for i in interviews],
        my_evaluations=[_eval_out(e) for e in evals],
    )


@router.get("/documents/{doc_id}/file")
def document_file(doc_id: uuid.UUID, db: Session = Depends(get_db), sup: Supervisor = Depends(get_current_supervisor)):
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    _assigned_app(db, sup, doc.application_id)
    return FileResponse(
        storage.file_path(doc.storage_key),
        media_type=doc.content_type,
        filename=doc.original_filename,
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/evaluations/{evaluation_id}", response_model=EvaluationOut)
def submit_evaluation(
    evaluation_id: uuid.UUID,
    data: EvaluationSubmitIn,
    request: Request,
    db: Session = Depends(get_db),
    sup: Supervisor = Depends(get_current_supervisor),
    user: User = Depends(require_faculty),
):
    ev = db.get(Evaluation, evaluation_id)
    if ev is None or ev.supervisor_id != sup.id:
        raise HTTPException(status_code=404, detail="Evaluation not found")
    app = db.get(Application, ev.application_id)
    if app and app.decision and app.decision.is_published:
        raise HTTPException(status_code=409, detail="Results are already published; evaluations are closed")
    ev.score = data.score
    ev.comments = data.comments
    ev.recommendation = data.recommendation
    ev.status = "submitted"
    ev.submitted_at = datetime.now(timezone.utc)
    log_action(db, user, "evaluation.submit", "evaluation", ev.id, data.model_dump(), request)
    db.commit()
    db.refresh(ev)
    return _eval_out(ev)

