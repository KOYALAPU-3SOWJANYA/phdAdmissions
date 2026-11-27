"""Builders that turn ORM objects into response schemas (shared by applicant, admin and faculty routes)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Application, Interview
from app.schemas.application import (
    ApplicationDetailOut,
    ApplicationOut,
    DecisionOut,
    InterviewOut,
    PreferenceOut,
    TrackerStage,
)
from app.services import workflow


def application_detail(db: Session, app: Application, applicant_view: bool = True) -> ApplicationDetailOut:
    app_out = ApplicationOut.model_validate(app)
    app_out.documents = [d for d in app_out.documents if d.is_current] if applicant_view else app_out.documents
    interviews = db.scalars(
        select(Interview).where(Interview.application_id == app.id).order_by(Interview.scheduled_at.desc())
    ).all()
    interview_out = []
    for i in interviews:
        item = InterviewOut.model_validate(i)
        if applicant_view:
            item.score = None
            item.remarks = None
        interview_out.append(item)
    decision = None
    if app.decision and (app.decision.is_published or not applicant_view):
        decision = DecisionOut.model_validate(app.decision)
        if applicant_view:
            decision.total_score = None
    fee = None
    if app.program is not None:
        fee = workflow.application_fee_for(app)
    return ApplicationDetailOut(
        application=app_out,
        preferences=[
            PreferenceOut(
                rank=p.rank,
                supervisor_id=p.supervisor_id,
                supervisor_name=p.supervisor.name,
                supervisor_designation=p.supervisor.designation,
            )
            for p in app.preferences
        ],
        tracker=[TrackerStage(**s) for s in workflow.progress_tracker(app)],
        required_documents=workflow.required_documents(app),
        missing_items=workflow.missing_items(app) if workflow.is_editable(app) else [],
        application_fee=fee,
        is_editable=workflow.is_editable(app),
        interviews=interview_out,
        decision=decision,
        allocated_supervisor=(
            f"{app.allocated_supervisor.name}, {app.allocated_supervisor.designation}" if app.allocated_supervisor else None
        ),
    )
