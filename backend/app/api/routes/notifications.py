import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_applicant
from app.db.session import get_db
from app.models import HelpdeskTicket, Notification, User
from app.schemas.application import NotificationOut, TicketIn, TicketOut
from app.schemas.auth import MessageOut

router = APIRouter(tags=["Notifications & Helpdesk"])


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(
        select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(100)
    ).all()


@router.get("/notifications/unread-count")
def unread_count(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    n = db.scalar(
        select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
    )
    return {"count": n or 0}


@router.post("/notifications/{notification_id}/read", response_model=MessageOut)
def mark_read(notification_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    db.commit()
    return MessageOut(message="Marked as read")


@router.post("/notifications/read-all", response_model=MessageOut)
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.execute(update(Notification).where(Notification.user_id == user.id).values(is_read=True))
    db.commit()
    return MessageOut(message="All notifications marked as read")


@router.get("/helpdesk/tickets", response_model=list[TicketOut])
def my_tickets(db: Session = Depends(get_db), user: User = Depends(require_applicant)):
    return db.scalars(
        select(HelpdeskTicket).where(HelpdeskTicket.user_id == user.id).order_by(HelpdeskTicket.created_at.desc())
    ).all()


@router.post("/helpdesk/tickets", response_model=TicketOut, status_code=201)
def create_ticket(data: TicketIn, db: Session = Depends(get_db), user: User = Depends(require_applicant)):
    open_count = db.scalar(
        select(func.count())
        .select_from(HelpdeskTicket)
        .where(HelpdeskTicket.user_id == user.id, HelpdeskTicket.status.in_(["open", "in_progress"]))
    )
    if (open_count or 0) >= 5:
        raise HTTPException(status_code=429, detail="You already have 5 open tickets. Please wait for a reply.")
    t = HelpdeskTicket(user_id=user.id, **data.model_dump())
    db.add(t)
    db.commit()
    db.refresh(t)
    return t
