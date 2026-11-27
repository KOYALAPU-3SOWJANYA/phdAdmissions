"""Admission workflow rules: numbering, history, progress tracker, validation and scoring."""

import uuid
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.constants import DOCUMENT_TYPES, RESERVED_CATEGORIES
from app.models import Application, Evaluation, Interview, StatusHistory, User

LOCKED_STATUSES = {
    "submitted",
    "under_review",
    "verified",
    "not_eligible",
    "interview_scheduled",
    "decision_published",
    "enrolled",
}


def is_editable(app: Application) -> bool:
    return app.status in {"draft", "correction_requested"}


def ensure_editable(app: Application) -> None:
    if not is_editable(app):
        raise HTTPException(
            status_code=409,
            detail="This application has been submitted and is locked. Corrections are only possible when the admission office requests them.",
        )


def next_application_number(db: Session, app: Application) -> str:
    seq = db.scalar(text("SELECT nextval('application_number_seq')"))
    return f"PHD{app.cycle.code}{int(seq):05d}"


def next_enrollment_number(db: Session, app: Application) -> str:
    seq = db.scalar(text("SELECT nextval('enrollment_number_seq')"))
    dept = app.program.department.code if app.program else "GEN"
    return f"{app.cycle.code}{dept}PHD{int(seq):04d}"


def record(
    db: Session,
    app: Application,
    stage: str,
    from_value: str | None,
    to_value: str,
    actor: User | None,
    note: str | None = None,
) -> None:
    db.add(
        StatusHistory(
            id=uuid.uuid4(),
            application_id=app.id,
            stage=stage,
            from_value=from_value,
            to_value=to_value,
            note=note,
            changed_by=actor.id if actor else None,
        )
    )


def set_status(db: Session, app: Application, new_status: str, actor: User | None, note: str | None = None) -> None:
    if app.status != new_status:
        record(db, app, "status", app.status, new_status, actor, note)
        app.status = new_status


def application_fee_for(app: Application) -> Decimal:
    if app.program is None:
        raise HTTPException(status_code=400, detail="Select a PhD programme first")
    category = (app.applicant.category or "").upper()
    if category in RESERVED_CATEGORIES:
        return Decimal(app.program.reserved_application_fee)
    return Decimal(app.program.application_fee)


def required_documents(app: Application) -> list[str]:
    docs = list(app.cycle.required_documents or [])
    if app.program and app.program.proposal_required and "research_proposal" not in docs:
        docs.append("research_proposal")
    category = (app.applicant.category or "").upper()
    if category in {"SC", "ST", "OBC"} and "caste_certificate" not in docs:
        docs.append("caste_certificate")
    if category == "EWS" and "income_certificate" not in docs:
        docs.append("income_certificate")
    if app.entrance_exams and any(not e.exemption_claimed for e in app.entrance_exams):
        if "exam_scorecard" not in docs:
            docs.append("exam_scorecard")
    if app.employments and "experience_certificate" not in docs:
        docs.append("experience_certificate")
    return [d for d in docs if d in DOCUMENT_TYPES]


def missing_items(app: Application) -> list[str]:
    """Everything that blocks final submission, in plain language."""
    a = app.applicant
    problems: list[str] = []
    if app.program is None:
        problems.append("Select the PhD programme you are applying for")
    for field, label in [
        ("date_of_birth", "date of birth"),
        ("gender", "gender"),
        ("nationality", "nationality"),
        ("category", "category"),
        ("father_name", "father's name"),
    ]:
        if not getattr(a, field):
            problems.append(f"Personal information: {label} is missing")
    for field, label in [("address_line", "address"), ("city", "city"), ("state", "state"), ("pincode", "PIN code")]:
        if not getattr(a, field):
            problems.append(f"Contact information: {label} is missing")
    levels = {r.level for r in app.academic_records}
    if "masters" not in levels:
        problems.append("Educational qualifications: add your Master's degree")
    if "bachelors" not in levels:
        problems.append("Educational qualifications: add your Bachelor's degree")
    r = app.research
    if r is None or not r.research_area or not r.research_interests:
        problems.append("Research interests: area and interests are required")
    elif app.program and app.program.proposal_required and (not r.proposal_title or not r.proposal_abstract):
        problems.append("Research interests: proposal title and abstract are required for this programme")
    if not app.entrance_exams:
        problems.append("Entrance exam details: add a qualifying exam or claim an exemption")
    current = {d.doc_type for d in app.documents if d.is_current}
    for code in required_documents(app):
        if code not in current:
            problems.append(f"Documents: upload {DOCUMENT_TYPES[code]}")
    if app.payment_status != "paid":
        problems.append("Payment: application fee has not been paid")
    return problems


def progress_tracker(app: Application) -> list[dict]:
    def stage(key: str, label: str, state: str, detail: str) -> dict:
        return {"key": key, "label": label, "state": state, "detail": detail}

    submitted = app.status not in {"draft"}
    current_docs = [d for d in app.documents if d.is_current]
    form_done = submitted or app.current_step > 6
    docs_done = submitted or (bool(current_docs) and all(c in {d.doc_type for d in current_docs} for c in required_documents(app)))

    def doc_state() -> tuple[str, str]:
        mapping = {
            "approved": ("completed", "Verified"),
            "rejected": ("failed", "Rejected"),
            "reupload_requested": ("action", "Re-upload requested"),
            "in_progress": ("in_progress", "In progress"),
        }
        if not submitted:
            return "pending", "Pending"
        return mapping.get(app.doc_verification_status, ("in_progress", "Pending"))

    exam_map = {
        "qualified": ("completed", "Qualified"),
        "exempted": ("completed", "Exempted"),
        "not_qualified": ("failed", "Not qualified"),
    }
    interview_map = {
        "scheduled": ("in_progress", "Scheduled"),
        "completed": ("completed", "Completed"),
        "absent": ("failed", "Absent"),
        "cancelled": ("pending", "Cancelled"),
    }
    decision = app.decision if app.decision and app.decision.is_published else None
    if decision:
        dec_state = "failed" if decision.decision == "rejected" else "completed"
        dec_detail = decision.decision.replace("_", " ").title()
    else:
        dec_state, dec_detail = "pending", "Awaiting review"

    d_state, d_detail = doc_state()
    e_state, e_detail = exam_map.get(app.exam_status, ("pending", "Pending"))
    i_state, i_detail = interview_map.get(app.interview_status, ("pending", "Not scheduled"))

    return [
        stage("registration", "Registration", "completed", "Completed"),
        stage("form", "Application Form", "completed" if form_done else "in_progress", "Completed" if form_done else "In progress"),
        stage("documents", "Document Upload", "completed" if docs_done else "pending", "Completed" if docs_done else "Pending"),
        stage(
            "payment",
            "Application Payment",
            "completed" if app.payment_status == "paid" else "pending",
            "Completed" if app.payment_status == "paid" else "Pending",
        ),
        stage("verification", "Document Verification", d_state, d_detail),
        stage("exam", "Entrance Examination", e_state, e_detail),
        stage("interview", "Interview", i_state, i_detail),
        stage("decision", "Admission Decision", dec_state, dec_detail),
        stage(
            "enrollment",
            "Enrollment",
            "completed" if app.status == "enrolled" else "pending",
            f"Enrolled ({app.enrollment_number})" if app.status == "enrolled" else "Pending",
        ),
    ]


def score_breakdown(db: Session, app: Application) -> dict:
    evals = db.scalars(
        select(Evaluation).where(Evaluation.application_id == app.id, Evaluation.status == "submitted")
    ).all()
    proposal_scores = [e.score for e in evals if e.evaluation_type == "proposal" and e.score is not None]
    interview_scores = [e.score for e in evals if e.evaluation_type == "interview" and e.score is not None]
    interview = db.scalar(
        select(Interview)
        .where(Interview.application_id == app.id, Interview.status == "completed")
        .order_by(Interview.scheduled_at.desc())
    )
    if interview and interview.score is not None:
        interview_scores.append(interview.score)

    def avg(values: list[float]) -> float | None:
        return round(sum(values) / len(values), 2) if values else None

    exam = app.exam_score
    proposal = avg(proposal_scores)
    interview_avg = avg(interview_scores)
    c = app.cycle
    total = round(
        (exam or 0) * c.exam_weight / 100 + (proposal or 0) * c.proposal_weight / 100 + (interview_avg or 0) * c.interview_weight / 100,
        2,
    )
    return {"exam": exam, "proposal": proposal, "interview": interview_avg, "total": total}
