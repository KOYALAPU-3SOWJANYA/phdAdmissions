import uuid
from datetime import date

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import CATEGORIES, DOCUMENT_TYPES
from app.db.session import get_db
from app.models import AdmissionCycle, Announcement, Department, PhdProgram, Setting, Supervisor
from app.schemas.catalog import AnnouncementOut, CycleOut, DepartmentOut, ProgramOut, SupervisorPublic

router = APIRouter(prefix="/public", tags=["Public"])

DEFAULT_SETTINGS = {
    "university_name": settings.UNIVERSITY_NAME,
    "contact_email": "phd.admissions@university.edu",
    "contact_phone": "+91 863 000 0000",
    "address": "Gayatri Vidya Parishad Institute of Higher Learning and Research, Visakhapatnam, Andhra Pradesh",
    "office_hours": "Monday to Saturday, 9:30 AM to 5:00 PM",
}


def load_settings(db: Session) -> dict[str, str]:
    values = dict(DEFAULT_SETTINGS)
    for s in db.scalars(select(Setting)).all():
        values[s.key] = s.value
    return values


class OverviewOut(BaseModel):
    cycle: CycleOut | None
    is_open: bool
    departments: list[DepartmentOut]
    programs: list[ProgramOut]
    announcements: list[AnnouncementOut]
    settings: dict[str, str]


@router.get("/overview", response_model=OverviewOut)
def overview(db: Session = Depends(get_db)):
    cycle = db.scalar(select(AdmissionCycle).where(AdmissionCycle.is_active.is_(True)).order_by(AdmissionCycle.start_date.desc()))
    programs: list[PhdProgram] = []
    if cycle:
        programs = list(
            db.scalars(
                select(PhdProgram).where(PhdProgram.cycle_id == cycle.id, PhdProgram.is_active.is_(True)).order_by(PhdProgram.name)
            ).all()
        )
    departments = db.scalars(select(Department).where(Department.is_active.is_(True)).order_by(Department.name)).all()
    announcements = db.scalars(
        select(Announcement)
        .where(Announcement.is_published.is_(True), Announcement.publish_date <= date.today())
        .order_by(Announcement.publish_date.desc())
        .limit(10)
    ).all()
    today = date.today()
    is_open = bool(cycle and cycle.start_date <= today <= cycle.end_date)
    return OverviewOut(
        cycle=cycle,
        is_open=is_open,
        departments=list(departments),
        programs=programs,
        announcements=list(announcements),
        settings=load_settings(db),
    )


@router.get("/supervisors", response_model=list[SupervisorPublic])
def supervisors(department_id: uuid.UUID | None = None, db: Session = Depends(get_db)):
    q = select(Supervisor).where(Supervisor.is_active.is_(True)).order_by(Supervisor.name)
    if department_id:
        q = q.where(Supervisor.department_id == department_id)
    return db.scalars(q).all()


@router.get("/meta")
def meta():
    return {"document_types": DOCUMENT_TYPES, "categories": CATEGORIES}
