import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import Timestamps, UUIDPk, utcnow


class Application(UUIDPk, Timestamps, Base):
    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("applicant_id", "cycle_id", name="uq_application_applicant_cycle"),)

    application_number: Mapped[str | None] = mapped_column(String(30), unique=True, index=True)
    applicant_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applicants.id", ondelete="CASCADE"), index=True)
    cycle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("admission_cycles.id"), index=True)
    program_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("phd_programs.id"), index=True)

    status: Mapped[str] = mapped_column(String(30), default="draft", nullable=False, index=True)
    current_step: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    payment_status: Mapped[str] = mapped_column(String(20), default="unpaid", nullable=False)
    doc_verification_status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    eligibility_status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    exam_status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    exam_score: Mapped[float | None] = mapped_column(Float)  # normalised to 100
    interview_status: Mapped[str] = mapped_column(String(20), default="not_scheduled", nullable=False)
    admission_fee_status: Mapped[str] = mapped_column(String(20), default="unpaid", nullable=False)

    declaration_accepted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    declaration_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    correction_note: Mapped[str | None] = mapped_column(Text)
    remarks: Mapped[str | None] = mapped_column(Text)

    allocated_supervisor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("supervisors.id"))
    enrollment_number: Mapped[str | None] = mapped_column(String(30), unique=True)
    enrolled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    applicant: Mapped["Applicant"] = relationship(lazy="joined")  # noqa: F821
    cycle: Mapped["AdmissionCycle"] = relationship(lazy="joined")  # noqa: F821
    program: Mapped["PhdProgram | None"] = relationship(lazy="joined")  # noqa: F821
    allocated_supervisor: Mapped["Supervisor | None"] = relationship()  # noqa: F821

    academic_records: Mapped[list["AcademicRecord"]] = relationship(
        cascade="all, delete-orphan", order_by="AcademicRecord.created_at"
    )
    research: Mapped["ResearchDetail | None"] = relationship(cascade="all, delete-orphan", uselist=False)
    entrance_exams: Mapped[list["EntranceExam"]] = relationship(
        cascade="all, delete-orphan", order_by="EntranceExam.created_at"
    )
    employments: Mapped[list["Employment"]] = relationship(
        cascade="all, delete-orphan", order_by="Employment.created_at"
    )
    documents: Mapped[list["Document"]] = relationship(cascade="all, delete-orphan", order_by="Document.created_at")
    payments: Mapped[list["Payment"]] = relationship(cascade="all, delete-orphan", order_by="Payment.created_at")
    preferences: Mapped[list["SupervisorPreference"]] = relationship(
        cascade="all, delete-orphan", order_by="SupervisorPreference.rank"
    )
    decision: Mapped["AdmissionDecision | None"] = relationship(uselist=False)  # noqa: F821


class AcademicRecord(UUIDPk, Timestamps, Base):
    __tablename__ = "academic_records"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    level: Mapped[str] = mapped_column(String(30), nullable=False)  # ssc, intermediate, bachelors, masters, mphil
    degree: Mapped[str] = mapped_column(String(120), nullable=False)
    specialization: Mapped[str | None] = mapped_column(String(150))
    institution: Mapped[str] = mapped_column(String(200), nullable=False)
    board_university: Mapped[str | None] = mapped_column(String(200))
    year_of_passing: Mapped[int] = mapped_column(Integer, nullable=False)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    score_type: Mapped[str] = mapped_column(String(20), default="percentage", nullable=False)


class ResearchDetail(UUIDPk, Timestamps, Base):
    __tablename__ = "research_details"

    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    research_area: Mapped[str | None] = mapped_column(String(200))
    research_interests: Mapped[str | None] = mapped_column(Text)
    proposal_title: Mapped[str | None] = mapped_column(String(300))
    proposal_abstract: Mapped[str | None] = mapped_column(Text)
    publications: Mapped[str | None] = mapped_column(Text)


class EntranceExam(UUIDPk, Timestamps, Base):
    __tablename__ = "entrance_exams"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    exam_name: Mapped[str] = mapped_column(String(60), nullable=False)  # UGC-NET, CSIR-NET, GATE, ...
    roll_number: Mapped[str | None] = mapped_column(String(60))
    exam_year: Mapped[int] = mapped_column(Integer, nullable=False)
    score: Mapped[float | None] = mapped_column(Float)
    max_score: Mapped[float | None] = mapped_column(Float)
    rank: Mapped[int | None] = mapped_column(Integer)
    valid_till: Mapped[date | None] = mapped_column(Date)
    exemption_claimed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    exemption_reason: Mapped[str | None] = mapped_column(Text)


class Employment(UUIDPk, Timestamps, Base):
    __tablename__ = "employments"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    organization: Mapped[str] = mapped_column(String(200), nullable=False)
    designation: Mapped[str] = mapped_column(String(150), nullable=False)
    from_date: Mapped[date] = mapped_column(Date, nullable=False)
    to_date: Mapped[date | None] = mapped_column(Date)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)


class Document(UUIDPk, Timestamps, Base):
    __tablename__ = "documents"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    doc_type: Mapped[str] = mapped_column(String(40), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    content_type: Mapped[str] = mapped_column(String(80), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    reviews: Mapped[list["DocumentReview"]] = relationship(order_by="DocumentReview.created_at")


class DocumentReview(UUIDPk, Timestamps, Base):
    __tablename__ = "document_reviews"

    document_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(30), nullable=False)  # approved | rejected | reupload_requested
    reason: Mapped[str | None] = mapped_column(Text)

    reviewer: Mapped["User | None"] = relationship()  # noqa: F821


class Payment(UUIDPk, Timestamps, Base):
    __tablename__ = "payments"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    purpose: Mapped[str] = mapped_column(String(30), nullable=False)  # application_fee | admission_fee
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(5), default="INR", nullable=False)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    order_id: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    provider_payment_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="created", nullable=False, index=True)
    receipt_number: Mapped[str | None] = mapped_column(String(40), unique=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failure_reason: Mapped[str | None] = mapped_column(Text)
    gateway_payload: Mapped[dict | None] = mapped_column(JSONB)


class SupervisorPreference(UUIDPk, Timestamps, Base):
    __tablename__ = "supervisor_preferences"
    __table_args__ = (
        UniqueConstraint("application_id", "rank", name="uq_pref_rank"),
        UniqueConstraint("application_id", "supervisor_id", name="uq_pref_supervisor"),
    )

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    supervisor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("supervisors.id", ondelete="CASCADE"), index=True)
    rank: Mapped[int] = mapped_column(Integer, nullable=False)

    supervisor: Mapped["Supervisor"] = relationship(lazy="joined")  # noqa: F821


class StatusHistory(UUIDPk, Base):
    __tablename__ = "application_status_history"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    stage: Mapped[str] = mapped_column(String(40), nullable=False)
    from_value: Mapped[str | None] = mapped_column(String(40))
    to_value: Mapped[str] = mapped_column(String(40), nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    changed_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
