import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import Timestamps, UUIDPk


class Supervisor(UUIDPk, Timestamps, Base):
    __tablename__ = "supervisors"

    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), unique=True)
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id"), index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    designation: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20))
    specialization: Mapped[str | None] = mapped_column(String(200))
    research_interests: Mapped[str | None] = mapped_column(Text)
    total_vacancies: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    current_scholars: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    department: Mapped["Department"] = relationship(lazy="joined")  # noqa: F821

    @property
    def available_vacancies(self) -> int:
        return max(self.total_vacancies - self.current_scholars, 0)


class Interview(UUIDPk, Timestamps, Base):
    __tablename__ = "interviews"

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), default="offline", nullable=False)  # online | offline
    venue_or_link: Mapped[str] = mapped_column(String(500), nullable=False)
    panel: Mapped[str | None] = mapped_column(Text)
    instructions: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="scheduled", nullable=False)
    score: Mapped[float | None] = mapped_column(Float)
    remarks: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))


class Evaluation(UUIDPk, Timestamps, Base):
    __tablename__ = "evaluations"
    __table_args__ = (
        UniqueConstraint("application_id", "supervisor_id", "evaluation_type", name="uq_evaluation_unique"),
    )

    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.id", ondelete="CASCADE"), index=True)
    supervisor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("supervisors.id", ondelete="CASCADE"), index=True)
    evaluation_type: Mapped[str] = mapped_column(String(20), nullable=False)  # proposal | interview
    status: Mapped[str] = mapped_column(String(20), default="assigned", nullable=False)
    score: Mapped[float | None] = mapped_column(Float)  # out of 100
    comments: Mapped[str | None] = mapped_column(Text)
    recommendation: Mapped[str | None] = mapped_column(String(20))  # recommend | neutral | not_recommend
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    supervisor: Mapped["Supervisor"] = relationship(lazy="joined")


class AdmissionDecision(UUIDPk, Timestamps, Base):
    __tablename__ = "admission_decisions"

    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    decision: Mapped[str] = mapped_column(String(30), nullable=False)
    remarks: Mapped[str | None] = mapped_column(Text)
    total_score: Mapped[float | None] = mapped_column(Float)
    merit_rank: Mapped[int | None] = mapped_column(Integer)
    offer_letter_number: Mapped[str | None] = mapped_column(String(40), unique=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
