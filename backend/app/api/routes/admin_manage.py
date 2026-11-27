"""Administration: catalog (cycles, departments, programmes, supervisors), users, announcements,
helpdesk, audit logs, settings and analytics."""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from sqlalchemy import cast, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.types import Date

from app.api.deps import require_staff, require_super_admin
from app.api.routes.public import load_settings
from app.core.constants import ROLE_FACULTY
from app.core.security import hash_password
from app.db.session import get_db
from app.models import (
    AdmissionCycle,
    AdmissionDecision,
    Announcement,
    Applicant,
    Application,
    AuditLog,
    Department,
    HelpdeskTicket,
    Payment,
    PhdProgram,
    Role,
    Setting,
    Supervisor,
    User,
)
from app.schemas.admin import AuditOut, SettingsIn, StaffUserIn, TicketAdminOut, TicketReplyIn, UserUpdateIn
from app.schemas.auth import MessageOut, UserOut
from app.schemas.catalog import (
    AnnouncementIn,
    AnnouncementOut,
    CycleIn,
    CycleOut,
    DepartmentIn,
    DepartmentOut,
    ProgramIn,
    ProgramOut,
    SupervisorIn,
    SupervisorOut,
)
from app.services.audit import log_action
from app.services.notify import notify

router = APIRouter(prefix="/admin", tags=["Admin: Management"])


def _commit(db: Session, conflict_message: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=conflict_message) from None


def _get(db: Session, model, obj_id: uuid.UUID):
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(status_code=404, detail=f"{model.__name__} not found")
    return obj


# ---------------- Dashboard & reports ----------------


@router.get("/dashboard")
def dashboard(cycle_id: uuid.UUID | None = None, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    cycle = db.get(AdmissionCycle, cycle_id) if cycle_id else db.scalar(
        select(AdmissionCycle).where(AdmissionCycle.is_active.is_(True)).order_by(AdmissionCycle.start_date.desc())
    )
    base = select(Application)
    if cycle:
        base = base.where(Application.cycle_id == cycle.id)
    sub = base.subquery()

    def count(*conds) -> int:
        q = select(func.count()).select_from(sub)
        for c in conds:
            q = q.where(c)
        return db.scalar(q) or 0

    by_status = dict(db.execute(select(sub.c.status, func.count()).group_by(sub.c.status)).all())
    by_program = db.execute(
        select(PhdProgram.name, Department.code, func.count(sub.c.id))
        .join(sub, sub.c.program_id == PhdProgram.id)
        .join(Department, Department.id == PhdProgram.department_id)
        .where(sub.c.status != "draft")
        .group_by(PhdProgram.name, Department.code)
        .order_by(func.count(sub.c.id).desc())
    ).all()
    since = datetime.now(timezone.utc) - timedelta(days=30)
    timeline = db.execute(
        select(cast(sub.c.submitted_at, Date).label("day"), func.count())
        .where(sub.c.submitted_at.is_not(None), sub.c.submitted_at >= since)
        .group_by("day")
        .order_by("day")
    ).all()
    revenue_q = select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.status == "paid")
    if cycle:
        revenue_q = revenue_q.join(Application, Application.id == Payment.application_id).where(Application.cycle_id == cycle.id)
    decisions_q = select(AdmissionDecision.decision, func.count()).join(Application, Application.id == AdmissionDecision.application_id)
    if cycle:
        decisions_q = decisions_q.where(Application.cycle_id == cycle.id)
    decisions = dict(db.execute(decisions_q.group_by(AdmissionDecision.decision)).all())
    by_category = db.execute(
        select(func.coalesce(Applicant.category, "Not given"), func.count(sub.c.id))
        .join(sub, sub.c.applicant_id == Applicant.id)
        .where(sub.c.status != "draft")
        .group_by(Applicant.category)
    ).all()
    return {
        "cycle": CycleOut.model_validate(cycle) if cycle else None,
        "totals": {
            "registered_applicants": db.scalar(select(func.count()).select_from(User).join(Role).where(Role.name == "applicant")) or 0,
            "drafts": count(sub.c.status == "draft"),
            "submitted": count(sub.c.status != "draft"),
            "pending_verification": count(sub.c.status.in_(["submitted", "under_review"])),
            "verified": count(sub.c.eligibility_status == "eligible"),
            "interviews_scheduled": count(sub.c.interview_status == "scheduled"),
            "enrolled": count(sub.c.status == "enrolled"),
            "fees_collected": float(db.scalar(revenue_q) or 0),
            "open_tickets": db.scalar(select(func.count()).select_from(HelpdeskTicket).where(HelpdeskTicket.status.in_(["open", "in_progress"]))) or 0,
        },
        "by_status": [{"status": k, "count": v} for k, v in by_status.items()],
        "by_program": [{"program": n, "department": d, "count": c} for n, d, c in by_program],
        "timeline": [{"date": d.isoformat(), "count": c} for d, c in timeline],
        "decisions": [{"decision": k, "count": v} for k, v in decisions.items()],
        "by_category": [{"category": c, "count": n} for c, n in by_category],
    }


# ---------------- Admission cycles ----------------


@router.get("/cycles", response_model=list[CycleOut])
def list_cycles(db: Session = Depends(get_db), _: User = Depends(require_staff)):
    return db.scalars(select(AdmissionCycle).order_by(AdmissionCycle.start_date.desc())).all()


def _apply_cycle(db: Session, cycle: AdmissionCycle, data: CycleIn) -> None:
    values = data.model_dump()
    values["important_dates"] = [{"label": d.label, "date": d.date.isoformat()} for d in data.important_dates]
    for k, v in values.items():
        setattr(cycle, k, v)
    if data.is_active:
        for other in db.scalars(select(AdmissionCycle).where(AdmissionCycle.id != cycle.id, AdmissionCycle.is_active.is_(True))).all():
            other.is_active = False


@router.post("/cycles", response_model=CycleOut, status_code=201)
def create_cycle(data: CycleIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    cycle = AdmissionCycle(id=uuid.uuid4())
    db.add(cycle)
    _apply_cycle(db, cycle, data)
    log_action(db, user, "cycle.create", "admission_cycle", cycle.id, {"name": data.name}, request)
    _commit(db, "A cycle with this academic year or code already exists")
    db.refresh(cycle)
    return cycle


@router.put("/cycles/{cycle_id}", response_model=CycleOut)
def update_cycle(cycle_id: uuid.UUID, data: CycleIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    cycle = _get(db, AdmissionCycle, cycle_id)
    _apply_cycle(db, cycle, data)
    log_action(db, user, "cycle.update", "admission_cycle", cycle.id, {"name": data.name}, request)
    _commit(db, "A cycle with this academic year or code already exists")
    db.refresh(cycle)
    return cycle


# ---------------- Departments ----------------


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db), _: User = Depends(require_staff)):
    return db.scalars(select(Department).order_by(Department.name)).all()


@router.post("/departments", response_model=DepartmentOut, status_code=201)
def create_department(data: DepartmentIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    dept = Department(**data.model_dump())
    db.add(dept)
    db.flush()
    log_action(db, user, "department.create", "department", dept.id, {"name": data.name}, request)
    _commit(db, "A department with this name or code already exists")
    db.refresh(dept)
    return dept


@router.put("/departments/{dept_id}", response_model=DepartmentOut)
def update_department(dept_id: uuid.UUID, data: DepartmentIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    dept = _get(db, Department, dept_id)
    for k, v in data.model_dump().items():
        setattr(dept, k, v)
    log_action(db, user, "department.update", "department", dept.id, {"name": data.name}, request)
    _commit(db, "A department with this name or code already exists")
    db.refresh(dept)
    return dept


# ---------------- Programmes ----------------


@router.get("/programs", response_model=list[ProgramOut])
def list_programs(cycle_id: uuid.UUID | None = None, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    q = select(PhdProgram).order_by(PhdProgram.name)
    if cycle_id:
        q = q.where(PhdProgram.cycle_id == cycle_id)
    return db.scalars(q).all()


@router.post("/programs", response_model=ProgramOut, status_code=201)
def create_program(data: ProgramIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    _get(db, AdmissionCycle, data.cycle_id)
    _get(db, Department, data.department_id)
    program = PhdProgram(**data.model_dump())
    db.add(program)
    db.flush()
    log_action(db, user, "program.create", "phd_program", program.id, {"name": data.name}, request)
    _commit(db, "A programme with this code already exists in the cycle")
    db.refresh(program)
    return program


@router.put("/programs/{program_id}", response_model=ProgramOut)
def update_program(program_id: uuid.UUID, data: ProgramIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    program = _get(db, PhdProgram, program_id)
    _get(db, AdmissionCycle, data.cycle_id)
    _get(db, Department, data.department_id)
    before = {"application_fee": str(program.application_fee), "admission_fee": str(program.admission_fee)}
    for k, v in data.model_dump().items():
        setattr(program, k, v)
    log_action(db, user, "program.update", "phd_program", program.id, {"before": before, "name": data.name}, request)
    _commit(db, "A programme with this code already exists in the cycle")
    db.refresh(program)
    return program


# ---------------- Supervisors ----------------


@router.get("/supervisors", response_model=list[SupervisorOut])
def list_supervisors(department_id: uuid.UUID | None = None, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    q = select(Supervisor).order_by(Supervisor.name)
    if department_id:
        q = q.where(Supervisor.department_id == department_id)
    return db.scalars(q).all()


def _check_supervisor_user(db: Session, data: SupervisorIn, current_id: uuid.UUID | None = None) -> None:
    if data.user_id is None:
        return
    u = db.get(User, data.user_id)
    if u is None or u.role_name != ROLE_FACULTY:
        raise HTTPException(status_code=400, detail="Linked account must be an existing faculty user")
    other = db.scalar(select(Supervisor).where(Supervisor.user_id == data.user_id))
    if other and other.id != current_id:
        raise HTTPException(status_code=409, detail="This faculty account is already linked to another supervisor")


@router.post("/supervisors", response_model=SupervisorOut, status_code=201)
def create_supervisor(data: SupervisorIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    _get(db, Department, data.department_id)
    _check_supervisor_user(db, data)
    sup = Supervisor(**data.model_dump())
    db.add(sup)
    db.flush()
    log_action(db, user, "supervisor.create", "supervisor", sup.id, {"name": data.name}, request)
    _commit(db, "Could not save supervisor")
    db.refresh(sup)
    return sup


@router.put("/supervisors/{sup_id}", response_model=SupervisorOut)
def update_supervisor(sup_id: uuid.UUID, data: SupervisorIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_staff)):
    sup = _get(db, Supervisor, sup_id)
    _get(db, Department, data.department_id)
    _check_supervisor_user(db, data, sup.id)
    for k, v in data.model_dump().items():
        setattr(sup, k, v)
    log_action(db, user, "supervisor.update", "supervisor", sup.id, {"name": data.name}, request)
    _commit(db, "Could not save supervisor")
    db.refresh(sup)
    return sup


# ---------------- Announcements ----------------


@router.get("/announcements", response_model=list[AnnouncementOut])
def list_announcements(db: Session = Depends(get_db), _: User = Depends(require_staff)):
    return db.scalars(select(Announcement).order_by(Announcement.publish_date.desc())).all()


@router.post("/announcements", response_model=AnnouncementOut, status_code=201)
def create_announcement(data: AnnouncementIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    a = Announcement(created_by=user.id, **data.model_dump())
    db.add(a)
    db.flush()
    log_action(db, user, "announcement.create", "announcement", a.id, {"title": data.title}, request)
    db.commit()
    db.refresh(a)
    return a


@router.put("/announcements/{ann_id}", response_model=AnnouncementOut)
def update_announcement(ann_id: uuid.UUID, data: AnnouncementIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    a = _get(db, Announcement, ann_id)
    for k, v in data.model_dump().items():
        setattr(a, k, v)
    log_action(db, user, "announcement.update", "announcement", a.id, {"title": data.title}, request)
    db.commit()
    db.refresh(a)
    return a


@router.delete("/announcements/{ann_id}", response_model=MessageOut)
def delete_announcement(ann_id: uuid.UUID, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    a = _get(db, Announcement, ann_id)
    db.delete(a)
    log_action(db, user, "announcement.delete", "announcement", ann_id, {"title": a.title}, request)
    db.commit()
    return MessageOut(message="Announcement deleted")


# ---------------- Users ----------------


@router.get("/users", response_model=list[UserOut])
def list_users(
    role: str | None = None,
    search: str | None = Query(None, max_length=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    q = select(User).join(Role).order_by(User.created_at.desc()).limit(500)
    if role:
        q = q.where(Role.name == role)
    if search:
        like = f"%{search.strip()}%"
        q = q.where(User.full_name.ilike(like) | User.email.ilike(like))
    return db.scalars(q).all()


@router.post("/users", response_model=UserOut, status_code=201)
def create_staff(data: StaffUserIn, request: Request, db: Session = Depends(get_db), admin: User = Depends(require_super_admin)):
    role = db.scalar(select(Role).where(Role.name == data.role))
    if role is None:
        raise HTTPException(status_code=400, detail="Unknown role")
    if db.scalar(select(User).where(User.email == data.email.lower())):
        raise HTTPException(status_code=409, detail="A user with this email already exists")
    u = User(
        email=data.email.lower(),
        full_name=data.full_name,
        mobile=data.mobile,
        password_hash=hash_password(data.password),
        role_id=role.id,
        is_verified=True,
    )
    db.add(u)
    db.flush()
    log_action(db, admin, "user.create", "user", u.id, {"email": u.email, "role": data.role}, request)
    _commit(db, "A user with this email already exists")
    db.refresh(u)
    return u


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(user_id: uuid.UUID, data: UserUpdateIn, request: Request, db: Session = Depends(get_db), admin: User = Depends(require_super_admin)):
    u = _get(db, User, user_id)
    if u.id == admin.id and (data.is_active is False or (data.role and data.role != "super_admin")):
        raise HTTPException(status_code=400, detail="You cannot deactivate or demote your own account")
    changes = {}
    if data.role:
        role = db.scalar(select(Role).where(Role.name == data.role))
        if role is None:
            raise HTTPException(status_code=400, detail="Unknown role")
        changes["role"] = [u.role_name, data.role]
        u.role_id = role.id
        u.role = role
    if data.is_active is not None:
        changes["is_active"] = [u.is_active, data.is_active]
        u.is_active = data.is_active
    log_action(db, admin, "user.update", "user", u.id, changes, request)
    db.commit()
    db.refresh(u)
    return u


# ---------------- Audit logs ----------------


@router.get("/audit-logs", response_model=list[AuditOut])
def audit_logs(
    action: str | None = Query(None, max_length=80),
    limit: int = Query(200, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    q = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if action:
        q = q.where(AuditLog.action.ilike(f"%{action}%"))
    return [
        AuditOut(
            id=a.id,
            actor=a.actor.email if a.actor else None,
            action=a.action,
            entity_type=a.entity_type,
            entity_id=a.entity_id,
            details=a.details,
            ip_address=a.ip_address,
            created_at=a.created_at,
        )
        for a in db.scalars(q).all()
    ]


# ---------------- Helpdesk ----------------


@router.get("/helpdesk", response_model=list[TicketAdminOut])
def helpdesk_tickets(status: str | None = None, db: Session = Depends(get_db), _: User = Depends(require_staff)):
    q = select(HelpdeskTicket).order_by(HelpdeskTicket.created_at.desc())
    if status:
        q = q.where(HelpdeskTicket.status == status)
    return [
        TicketAdminOut(
            id=t.id,
            subject=t.subject,
            category=t.category,
            message=t.message,
            status=t.status,
            response=t.response,
            responded_at=t.responded_at,
            created_at=t.created_at,
            user_name=t.user.full_name,
            user_email=t.user.email,
        )
        for t in db.scalars(q).all()
    ]


@router.post("/helpdesk/{ticket_id}/reply", response_model=MessageOut)
def reply_ticket(
    ticket_id: uuid.UUID,
    data: TicketReplyIn,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_staff),
):
    t = _get(db, HelpdeskTicket, ticket_id)
    t.response = data.response
    t.status = data.status
    t.responded_by = user.id
    t.responded_at = datetime.now(timezone.utc)
    notify(db, t.user, f"Helpdesk reply: {t.subject}", data.response, "/applicant/helpdesk", background)
    db.commit()
    return MessageOut(message="Reply sent")


# ---------------- Settings ----------------


@router.get("/settings")
def get_settings_values(db: Session = Depends(get_db), _: User = Depends(require_staff)):
    return load_settings(db)


@router.put("/settings")
def update_settings(data: SettingsIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_super_admin)):
    allowed = {"university_name", "contact_email", "contact_phone", "address", "office_hours"}
    for key, value in data.values.items():
        if key not in allowed:
            raise HTTPException(status_code=400, detail=f"Unknown setting: {key}")
        if len(value) > 500:
            raise HTTPException(status_code=400, detail=f"Value too long for {key}")
        s = db.get(Setting, key)
        if s:
            s.value = value
        else:
            db.add(Setting(key=key, value=value))
    log_action(db, user, "settings.update", "settings", None, data.values, request)
    db.commit()
    return load_settings(db)


@router.get("/reports/summary")
def report_summary(db: Session = Depends(get_db), _: User = Depends(require_staff)):
    rows = db.execute(
        select(
            Department.name,
            PhdProgram.name,
            PhdProgram.total_seats,
            func.count(Application.id).filter(Application.status != "draft"),
            func.count(Application.id).filter(Application.eligibility_status == "eligible"),
            func.count(AdmissionDecision.id).filter(AdmissionDecision.decision.in_(["selected", "provisionally_selected"])),
            func.count(Application.id).filter(Application.status == "enrolled"),
        )
        .select_from(PhdProgram)
        .join(Department, Department.id == PhdProgram.department_id)
        .outerjoin(Application, Application.program_id == PhdProgram.id)
        .outerjoin(AdmissionDecision, AdmissionDecision.application_id == Application.id)
        .group_by(Department.name, PhdProgram.name, PhdProgram.total_seats)
        .order_by(Department.name, PhdProgram.name)
    ).all()
    return [
        {
            "department": d,
            "program": p,
            "seats": seats,
            "applications": apps,
            "eligible": eligible,
            "offers": offers,
            "enrolled": enrolled,
        }
        for d, p, seats, apps, eligible, offers, enrolled in rows
    ]

