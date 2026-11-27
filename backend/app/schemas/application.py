import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.catalog import CycleOut, ProgramOut


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Applicant inputs (one per form step) ----------


class PersonalIn(BaseModel):
    program_id: uuid.UUID
    date_of_birth: date
    gender: str = Field(pattern=r"^(Male|Female|Other)$")
    nationality: str = Field(min_length=2, max_length=60)
    category: str = Field(pattern=r"^(General|OBC|SC|ST|EWS)$")
    is_pwd: bool = False
    father_name: str = Field(min_length=2, max_length=150)
    mother_name: str | None = Field(None, max_length=150)
    id_proof_type: str = Field(pattern=r"^(Aadhaar|Passport|Voter ID|PAN|Driving Licence)$")
    id_proof_last4: str = Field(pattern=r"^[A-Za-z0-9]{4}$")

    @model_validator(mode="after")
    def age_check(self) -> "PersonalIn":
        today = date.today()
        age = today.year - self.date_of_birth.year - ((today.month, today.day) < (self.date_of_birth.month, self.date_of_birth.day))
        if age < 18 or age > 80:
            raise ValueError("Please enter a valid date of birth")
        return self


class ContactIn(BaseModel):
    address_line: str = Field(min_length=5, max_length=500)
    city: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=80)
    pincode: str = Field(pattern=r"^[0-9A-Za-z -]{4,12}$")
    country: str = Field(min_length=2, max_length=60)
    alternate_mobile: str | None = Field(None, pattern=r"^\+?[0-9]{10,15}$")


class AcademicRecordIn(BaseModel):
    level: str = Field(pattern=r"^(ssc|intermediate|bachelors|masters|mphil|other)$")
    degree: str = Field(min_length=2, max_length=120)
    specialization: str | None = Field(None, max_length=150)
    institution: str = Field(min_length=2, max_length=200)
    board_university: str | None = Field(None, max_length=200)
    year_of_passing: int = Field(ge=1970, le=2100)
    score: float = Field(gt=0, le=100)
    score_type: str = Field(pattern=r"^(percentage|cgpa)$")

    @model_validator(mode="after")
    def cgpa_range(self) -> "AcademicRecordIn":
        if self.score_type == "cgpa" and self.score > 10:
            raise ValueError("CGPA must be on a 10 point scale")
        return self


class AcademicsIn(BaseModel):
    records: list[AcademicRecordIn] = Field(min_length=1, max_length=10)


class ResearchIn(BaseModel):
    research_area: str = Field(min_length=2, max_length=200)
    research_interests: str = Field(min_length=10, max_length=3000)
    proposal_title: str | None = Field(None, max_length=300)
    proposal_abstract: str | None = Field(None, max_length=5000)
    publications: str | None = Field(None, max_length=5000)
    supervisor_preferences: list[uuid.UUID] = Field(default_factory=list, max_length=5)


class EntranceExamIn(BaseModel):
    exam_name: str = Field(pattern=r"^(UGC-NET|UGC-JRF|CSIR-NET|CSIR-JRF|GATE|SLET|University Entrance Test|Other)$")
    roll_number: str | None = Field(None, max_length=60)
    exam_year: int = Field(ge=2000, le=2100)
    score: float | None = Field(None, ge=0)
    max_score: float | None = Field(None, gt=0)
    rank: int | None = Field(None, ge=1)
    valid_till: date | None = None
    exemption_claimed: bool = False
    exemption_reason: str | None = Field(None, max_length=1000)

    @model_validator(mode="after")
    def check(self) -> "EntranceExamIn":
        if self.exemption_claimed and not self.exemption_reason:
            raise ValueError("Give a reason for the exemption claim")
        if not self.exemption_claimed and self.score is None:
            raise ValueError("Enter the exam score")
        if self.score is not None and self.max_score is not None and self.score > self.max_score:
            raise ValueError("Score cannot be greater than the maximum score")
        return self


class ExamsIn(BaseModel):
    exams: list[EntranceExamIn] = Field(min_length=1, max_length=5)


class EmploymentIn(BaseModel):
    organization: str = Field(min_length=2, max_length=200)
    designation: str = Field(min_length=2, max_length=150)
    from_date: date
    to_date: date | None = None
    is_current: bool = False
    description: str | None = Field(None, max_length=1000)

    @model_validator(mode="after")
    def dates(self) -> "EmploymentIn":
        if not self.is_current and self.to_date is None:
            raise ValueError("Enter the end date or mark the job as current")
        if self.to_date and self.to_date < self.from_date:
            raise ValueError("End date must be after start date")
        return self


class EmploymentsIn(BaseModel):
    employments: list[EmploymentIn] = Field(default_factory=list, max_length=10)


class StepIn(BaseModel):
    current_step: int = Field(ge=1, le=9)


class DeclarationIn(BaseModel):
    accepted: bool


# ---------- Outputs ----------


class ApplicantOut(ORM):
    id: uuid.UUID
    date_of_birth: date | None
    gender: str | None
    nationality: str | None
    category: str | None
    is_pwd: bool
    father_name: str | None
    mother_name: str | None
    id_proof_type: str | None
    id_proof_last4: str | None
    address_line: str | None
    city: str | None
    state: str | None
    pincode: str | None
    country: str | None
    alternate_mobile: str | None


class AcademicRecordOut(ORM, AcademicRecordIn):
    id: uuid.UUID


class ResearchOut(ORM):
    research_area: str | None
    research_interests: str | None
    proposal_title: str | None
    proposal_abstract: str | None
    publications: str | None


class EntranceExamOut(ORM):
    id: uuid.UUID
    exam_name: str
    roll_number: str | None
    exam_year: int
    score: float | None
    max_score: float | None
    rank: int | None
    valid_till: date | None
    exemption_claimed: bool
    exemption_reason: str | None


class EmploymentOut(ORM):
    id: uuid.UUID
    organization: str
    designation: str
    from_date: date
    to_date: date | None
    is_current: bool
    description: str | None


class DocumentReviewOut(ORM):
    id: uuid.UUID
    action: str
    reason: str | None
    created_at: datetime


class DocumentOut(ORM):
    id: uuid.UUID
    doc_type: str
    original_filename: str
    content_type: str
    size_bytes: int
    status: str
    rejection_reason: str | None
    is_current: bool
    version: int
    created_at: datetime


class PaymentOut(ORM):
    id: uuid.UUID
    purpose: str
    amount: Decimal
    currency: str
    provider: str
    order_id: str
    provider_payment_id: str | None
    status: str
    receipt_number: str | None
    paid_at: datetime | None
    created_at: datetime


class PreferenceOut(ORM):
    rank: int
    supervisor_id: uuid.UUID
    supervisor_name: str
    supervisor_designation: str


class InterviewOut(ORM):
    id: uuid.UUID
    application_id: uuid.UUID
    scheduled_at: datetime
    mode: str
    venue_or_link: str
    panel: str | None
    instructions: str | None
    status: str
    score: float | None = None
    remarks: str | None = None


class DecisionOut(ORM):
    decision: str
    remarks: str | None
    merit_rank: int | None
    total_score: float | None
    offer_letter_number: str | None
    is_published: bool


class TrackerStage(BaseModel):
    key: str
    label: str
    state: str
    detail: str


class ApplicationOut(ORM):
    id: uuid.UUID
    application_number: str | None
    status: str
    current_step: int
    payment_status: str
    doc_verification_status: str
    eligibility_status: str
    exam_status: str
    interview_status: str
    admission_fee_status: str
    declaration_accepted: bool
    submitted_at: datetime | None
    correction_note: str | None
    enrollment_number: str | None
    enrolled_at: datetime | None
    created_at: datetime
    updated_at: datetime
    cycle: CycleOut
    program: ProgramOut | None
    applicant: ApplicantOut
    academic_records: list[AcademicRecordOut]
    research: ResearchOut | None
    entrance_exams: list[EntranceExamOut]
    employments: list[EmploymentOut]
    documents: list[DocumentOut]
    payments: list[PaymentOut]


class ApplicationDetailOut(BaseModel):
    application: ApplicationOut
    preferences: list[PreferenceOut]
    tracker: list[TrackerStage]
    required_documents: list[str]
    missing_items: list[str]
    application_fee: Decimal | None
    is_editable: bool
    interviews: list[InterviewOut]
    decision: DecisionOut | None
    allocated_supervisor: str | None


class NotificationOut(ORM):
    id: uuid.UUID
    title: str
    message: str
    link: str | None
    is_read: bool
    created_at: datetime


class TicketIn(BaseModel):
    subject: str = Field(min_length=3, max_length=200)
    category: str = Field(pattern=r"^(general|application|payment|documents|technical|other)$")
    message: str = Field(min_length=10, max_length=3000)


class TicketOut(ORM):
    id: uuid.UUID
    subject: str
    category: str
    message: str
    status: str
    response: str | None
    responded_at: datetime | None
    created_at: datetime
