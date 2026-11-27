import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.constants import DOCUMENT_TYPES


class ImportantDate(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    date: date


class CycleIn(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    academic_year: str = Field(pattern=r"^\d{4}-\d{2}$")
    code: str = Field(pattern=r"^[A-Z0-9]{2,10}$")
    description: str | None = None
    eligibility_criteria: str | None = None
    start_date: date
    end_date: date
    is_active: bool = False
    important_dates: list[ImportantDate] = []
    required_documents: list[str] = []
    exam_weight: float = Field(50, ge=0, le=100)
    proposal_weight: float = Field(20, ge=0, le=100)
    interview_weight: float = Field(30, ge=0, le=100)
    max_supervisor_preferences: int = Field(3, ge=1, le=5)

    @field_validator("required_documents")
    @classmethod
    def known_docs(cls, v: list[str]) -> list[str]:
        unknown = [d for d in v if d not in DOCUMENT_TYPES]
        if unknown:
            raise ValueError(f"Unknown document types: {', '.join(unknown)}")
        return list(dict.fromkeys(v))

    @model_validator(mode="after")
    def check(self) -> "CycleIn":
        if self.end_date < self.start_date:
            raise ValueError("End date must be after start date")
        if round(self.exam_weight + self.proposal_weight + self.interview_weight, 2) != 100:
            raise ValueError("Exam, proposal and interview weights must add up to 100")
        return self


class CycleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    academic_year: str
    code: str
    description: str | None
    eligibility_criteria: str | None
    start_date: date
    end_date: date
    is_active: bool
    important_dates: list[dict]
    required_documents: list[str]
    exam_weight: float
    proposal_weight: float
    interview_weight: float
    max_supervisor_preferences: int


class DepartmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    code: str = Field(pattern=r"^[A-Z]{2,10}$")
    description: str | None = None
    research_areas: list[str] = []
    is_active: bool = True


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    code: str
    description: str | None
    research_areas: list[str]
    is_active: bool


class ProgramIn(BaseModel):
    cycle_id: uuid.UUID
    department_id: uuid.UUID
    name: str = Field(min_length=3, max_length=200)
    code: str = Field(pattern=r"^[A-Z0-9-]{2,30}$")
    mode: str = Field(pattern=r"^(full_time|part_time)$")
    total_seats: int = Field(ge=1, le=500)
    application_fee: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    reserved_application_fee: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    admission_fee: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    eligibility: str | None = None
    proposal_required: bool = True
    is_active: bool = True


class ProgramOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cycle_id: uuid.UUID
    department_id: uuid.UUID
    department: DepartmentOut
    name: str
    code: str
    mode: str
    total_seats: int
    application_fee: Decimal
    reserved_application_fee: Decimal
    admission_fee: Decimal
    eligibility: str | None
    proposal_required: bool
    is_active: bool


class SupervisorIn(BaseModel):
    department_id: uuid.UUID
    name: str = Field(min_length=3, max_length=150)
    designation: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = None
    specialization: str | None = None
    research_interests: str | None = None
    total_vacancies: int = Field(ge=0, le=50)
    current_scholars: int = Field(ge=0, le=50)
    is_active: bool = True
    user_id: uuid.UUID | None = None


class SupervisorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID | None
    department_id: uuid.UUID
    department: DepartmentOut
    name: str
    designation: str
    email: str
    phone: str | None
    specialization: str | None
    research_interests: str | None
    total_vacancies: int
    current_scholars: int
    available_vacancies: int
    is_active: bool


class SupervisorPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    department_id: uuid.UUID
    name: str
    designation: str
    specialization: str | None
    research_interests: str | None
    available_vacancies: int


class AnnouncementIn(BaseModel):
    title: str = Field(min_length=3, max_length=250)
    body: str = Field(min_length=3)
    category: str = Field("general", pattern=r"^(general|notification|result|deadline)$")
    publish_date: date
    is_published: bool = True


class AnnouncementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    body: str
    category: str
    publish_date: date
    is_published: bool
