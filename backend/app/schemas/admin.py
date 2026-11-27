import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.schemas.auth import MOBILE_PATTERN, check_password_strength


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ApplicationListItem(BaseModel):
    id: uuid.UUID
    application_number: str | None
    applicant_name: str
    email: str
    program: str | None
    department: str | None
    category: str | None
    status: str
    payment_status: str
    doc_verification_status: str
    exam_status: str
    interview_status: str
    decision: str | None
    submitted_at: datetime | None


class Page(BaseModel):
    items: list[ApplicationListItem]
    total: int
    page: int
    size: int


class DocumentReviewIn(BaseModel):
    action: str = Field(pattern=r"^(approved|rejected|reupload_requested)$")
    reason: str | None = Field(None, max_length=1000)

    @model_validator(mode="after")
    def reason_needed(self) -> "DocumentReviewIn":
        if self.action != "approved" and not (self.reason and self.reason.strip()):
            raise ValueError("Enter a reason when rejecting or requesting a re-upload")
        return self


class EligibilityIn(BaseModel):
    status: str = Field(pattern=r"^(eligible|not_eligible)$")
    note: str | None = Field(None, max_length=1000)


class CorrectionIn(BaseModel):
    note: str = Field(min_length=5, max_length=2000)


class ExamUpdateIn(BaseModel):
    exam_status: str = Field(pattern=r"^(pending|qualified|exempted|not_qualified)$")
    exam_score: float | None = Field(None, ge=0, le=100)
    note: str | None = Field(None, max_length=1000)


class AssignEvaluatorsIn(BaseModel):
    supervisor_ids: list[uuid.UUID] = Field(min_length=1, max_length=5)
    evaluation_type: str = Field(pattern=r"^(proposal|interview)$")


class InterviewIn(BaseModel):
    scheduled_at: datetime
    mode: str = Field(pattern=r"^(online|offline)$")
    venue_or_link: str = Field(min_length=3, max_length=500)
    panel: str | None = Field(None, max_length=1000)
    instructions: str | None = Field(None, max_length=2000)


class InterviewUpdateIn(BaseModel):
    status: str = Field(pattern=r"^(scheduled|completed|absent|cancelled)$")
    score: float | None = Field(None, ge=0, le=100)
    remarks: str | None = Field(None, max_length=2000)


class AllocateIn(BaseModel):
    supervisor_id: uuid.UUID


class DecisionIn(BaseModel):
    decision: str = Field(pattern=r"^(selected|provisionally_selected|waitlisted|rejected|pending_review)$")
    remarks: str | None = Field(None, max_length=2000)


class PublishIn(BaseModel):
    program_id: uuid.UUID


class EvaluationOut(ORM):
    id: uuid.UUID
    application_id: uuid.UUID
    supervisor_id: uuid.UUID
    supervisor_name: str
    evaluation_type: str
    status: str
    score: float | None
    comments: str | None
    recommendation: str | None
    submitted_at: datetime | None
    created_at: datetime


class EvaluationSubmitIn(BaseModel):
    score: float = Field(ge=0, le=100)
    comments: str = Field(min_length=5, max_length=3000)
    recommendation: str = Field(pattern=r"^(recommend|neutral|not_recommend)$")


class HistoryOut(ORM):
    id: uuid.UUID
    stage: str
    from_value: str | None
    to_value: str
    note: str | None
    created_at: datetime


class StaffUserIn(BaseModel):
    full_name: str = Field(min_length=3, max_length=150)
    email: EmailStr
    mobile: str | None = Field(None, pattern=MOBILE_PATTERN)
    role: str = Field(pattern=r"^(super_admin|coordinator|faculty)$")
    password: str = Field(max_length=128)

    _strength = field_validator("password")(check_password_strength)


class UserUpdateIn(BaseModel):
    role: str | None = Field(None, pattern=r"^(super_admin|coordinator|faculty|applicant)$")
    is_active: bool | None = None


class AuditOut(BaseModel):
    id: uuid.UUID
    actor: str | None
    action: str
    entity_type: str
    entity_id: str | None
    details: dict | None
    ip_address: str | None
    created_at: datetime


class TicketAdminOut(ORM):
    id: uuid.UUID
    subject: str
    category: str
    message: str
    status: str
    response: str | None
    responded_at: datetime | None
    created_at: datetime
    user_name: str
    user_email: str


class TicketReplyIn(BaseModel):
    response: str = Field(min_length=3, max_length=3000)
    status: str = Field(pattern=r"^(in_progress|resolved|closed)$")


class SettingsIn(BaseModel):
    values: dict[str, str]
