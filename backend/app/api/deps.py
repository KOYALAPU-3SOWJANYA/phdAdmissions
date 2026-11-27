import uuid
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import ROLE_APPLICANT, ROLE_COORDINATOR, ROLE_FACULTY, ROLE_SUPER_ADMIN
from app.core.security import decode_token
from app.db.session import get_db
from app.models import Applicant, Supervisor, User

bearer = HTTPBearer(auto_error=False)

DbSession = Depends(get_db)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if creds is None:
        raise unauthorized
    try:
        payload = decode_token(creds.credentials, "access")
        user_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized from None
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise unauthorized
    return user


def require_roles(*roles: str) -> Callable[[User], User]:
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role_name not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission for this action")
        return user

    return checker


require_applicant = require_roles(ROLE_APPLICANT)
require_staff = require_roles(ROLE_SUPER_ADMIN, ROLE_COORDINATOR)
require_super_admin = require_roles(ROLE_SUPER_ADMIN)
require_faculty = require_roles(ROLE_FACULTY)


def get_current_applicant(user: User = Depends(require_applicant), db: Session = Depends(get_db)) -> Applicant:
    applicant = db.scalar(select(Applicant).where(Applicant.user_id == user.id))
    if applicant is None:
        applicant = Applicant(user_id=user.id)
        db.add(applicant)
        db.commit()
        db.refresh(applicant)
    return applicant


def get_current_supervisor(user: User = Depends(require_faculty), db: Session = Depends(get_db)) -> Supervisor:
    sup = db.scalar(select(Supervisor).where(Supervisor.user_id == user.id))
    if sup is None:
        raise HTTPException(status_code=404, detail="No supervisor profile is linked to this faculty account")
    return sup
