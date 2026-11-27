import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import Timestamps, UUIDPk


class AdmissionCycle(UUIDPk, Timestamps, Base):
    __tablename__ = "admission_cycles"

    name: Mapped[str] = mapped_column(String(150), nullable=False)
    academic_year: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)  # e.g. 2026-27
    code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)  # used in application numbers
    description: Mapped[str | None] = mapped_column(Text)
    eligibility_criteria: Mapped[str | None] = mapped_column(Text)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    important_dates: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    required_documents: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    exam_weight: Mapped[float] = mapped_column(Float, default=50.0, nullable=False)
    proposal_weight: Mapped[float] = mapped_column(Float, default=20.0, nullable=False)
    interview_weight: Mapped[float] = mapped_column(Float, default=30.0, nullable=False)
    max_supervisor_preferences: Mapped[int] = mapped_column(Integer, default=3, nullable=False)

    programs: Mapped[list["PhdProgram"]] = relationship(back_populates="cycle")


class Department(UUIDPk, Timestamps, Base):
    __tablename__ = "departments"

    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    research_areas: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class PhdProgram(UUIDPk, Timestamps, Base):
    __tablename__ = "phd_programs"
    __table_args__ = (UniqueConstraint("cycle_id", "code", name="uq_program_cycle_code"),)

    cycle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("admission_cycles.id", ondelete="CASCADE"), index=True)
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id"), index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    code: Mapped[str] = mapped_column(String(30), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), default="full_time", nullable=False)
    total_seats: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    application_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("1500"), nullable=False)
    reserved_application_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("750"), nullable=False)
    admission_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("25000"), nullable=False)
    eligibility: Mapped[str | None] = mapped_column(Text)
    proposal_required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    cycle: Mapped[AdmissionCycle] = relationship(back_populates="programs")
    department: Mapped[Department] = relationship(lazy="joined")
