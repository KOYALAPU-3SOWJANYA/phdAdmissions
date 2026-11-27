import uuid

from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Notification, User
from app.services.email import send_email


def notify(
    db: Session,
    user: User,
    title: str,
    message: str,
    link: str | None = None,
    background: BackgroundTasks | None = None,
    email: bool = True,
) -> Notification:
    """Create a portal notification and (optionally) email the user. Caller commits."""
    n = Notification(id=uuid.uuid4(), user_id=user.id, title=title, message=message, link=link, emailed=email)
    db.add(n)
    if email:
        body = f"Dear {user.full_name},\n\n{message}\n\n"
        if link:
            body += f"View details: {settings.FRONTEND_URL}{link}\n\n"
        body += f"Regards,\nPhD Admissions Office\n{settings.UNIVERSITY_NAME}"
        subject = f"[{settings.UNIVERSITY_NAME}] {title}"
        if background is not None:
            background.add_task(send_email, user.email, subject, body)
        else:
            send_email(user.email, subject, body)
    return n
