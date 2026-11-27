import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.constants import ROLE_APPLICANT
from app.core.ratelimit import client_ip, login_limiter, otp_limiter, register_limiter
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_otp,
    hash_otp,
    hash_password,
    safe_compare,
    verify_password,
)
from app.db.session import get_db
from app.models import Applicant, OTPCode, RefreshToken, Role, User
from app.schemas.auth import (
    ChangePasswordIn,
    EmailIn,
    LoginIn,
    MessageOut,
    ProfileUpdateIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    UserOut,
    VerifyEmailIn,
)
from app.services.audit import log_action
from app.services.email import send_email

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE = "phd_refresh"


def _issue_otp(db: Session, user: User, purpose: str, background: BackgroundTasks) -> None:
    db.execute(
        update(OTPCode)
        .where(OTPCode.user_id == user.id, OTPCode.purpose == purpose, OTPCode.used.is_(False))
        .values(used=True)
    )
    code = generate_otp()
    db.add(
        OTPCode(
            user_id=user.id,
            purpose=purpose,
            code_hash=hash_otp(code),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        )
    )
    db.commit()
    what = "verify your email address" if purpose == "verify_email" else "reset your password"
    body = (
        f"Dear {user.full_name},\n\nYour one time password (OTP) to {what} is: {code}\n\n"
        f"It is valid for {settings.OTP_EXPIRE_MINUTES} minutes. Do not share it with anyone.\n\n"
        f"PhD Admissions Office\n{settings.UNIVERSITY_NAME}"
    )
    background.add_task(send_email, user.email, f"[{settings.UNIVERSITY_NAME}] Your OTP", body)


def _consume_otp(db: Session, user: User, purpose: str, code: str) -> None:
    otp = db.scalar(
        select(OTPCode)
        .where(OTPCode.user_id == user.id, OTPCode.purpose == purpose, OTPCode.used.is_(False))
        .order_by(OTPCode.created_at.desc())
    )
    invalid = HTTPException(status_code=400, detail="Invalid or expired OTP")
    if otp is None or otp.expires_at < datetime.now(timezone.utc) or otp.attempts >= 5:
        raise invalid
    if not safe_compare(otp.code_hash, hash_otp(code)):
        otp.attempts += 1
        db.commit()
        raise invalid
    otp.used = True


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        REFRESH_COOKIE,
        token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path=f"{settings.API_PREFIX}/auth",
    )


def _login_response(db: Session, user: User, response: Response) -> TokenOut:
    token, jti, exp = create_refresh_token(user.id)
    db.add(RefreshToken(user_id=user.id, jti=jti, expires_at=exp))
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    _set_refresh_cookie(response, token)
    return TokenOut(access_token=create_access_token(user.id, user.role_name), user=UserOut.model_validate(user))


@router.post("/register", response_model=MessageOut, status_code=201)
def register(data: RegisterIn, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    register_limiter.hit(client_ip(request))
    email = data.email.lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        if existing.is_verified:
            raise HTTPException(status_code=409, detail="An account with this email already exists. Please log in.")
        raise HTTPException(status_code=409, detail="This email is registered but not verified. Use 'Resend OTP' to verify it.")
    role = db.scalar(select(Role).where(Role.name == ROLE_APPLICANT))
    if role is None:
        raise HTTPException(status_code=500, detail="Roles are not initialised. Run the seed script.")
    user = User(
        id=uuid.uuid4(),
        email=email,
        full_name=data.full_name,
        mobile=data.mobile,
        password_hash=hash_password(data.password),
        role_id=role.id,
        is_verified=False,
    )
    db.add(user)
    db.add(Applicant(user_id=user.id))
    db.commit()
    db.refresh(user)
    _issue_otp(db, user, "verify_email", background)
    return MessageOut(message="Registration successful. Enter the OTP sent to your email to activate your account.")


@router.post("/verify-email", response_model=MessageOut)
def verify_email(data: VerifyEmailIn, request: Request, db: Session = Depends(get_db)):
    otp_limiter.hit(f"verify:{client_ip(request)}:{data.email.lower()}")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    if user.is_verified:
        return MessageOut(message="Email already verified. You can log in.")
    _consume_otp(db, user, "verify_email", data.code)
    user.is_verified = True
    db.commit()
    return MessageOut(message="Email verified successfully. Your account is now active.")


@router.post("/resend-otp", response_model=MessageOut)
def resend_otp(data: EmailIn, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    otp_limiter.hit(f"resend:{client_ip(request)}:{data.email.lower()}")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user and not user.is_verified:
        _issue_otp(db, user, "verify_email", background)
    return MessageOut(message="If the account exists and is not verified, a new OTP has been sent.")


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    login_limiter.hit(f"{client_ip(request)}:{data.email.lower()}")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account has been deactivated. Contact the admission office.")
    if not user.is_verified:
        raise HTTPException(status_code=403, detail="EMAIL_NOT_VERIFIED")
    if user.role_name != ROLE_APPLICANT:
        log_action(db, user, "login", "user", user.id, request=request)
    return _login_response(db, user, response)


@router.post("/refresh", response_model=TokenOut, responses={204: {"description": "No active session"}})
def refresh(response: Response, db: Session = Depends(get_db), phd_refresh: str | None = Cookie(default=None)):
    unauthorized = HTTPException(status_code=401, detail="Session expired. Please log in again.")
    if not phd_refresh:
        # No session cookie at all: a normal first visit, so answer without an error status
        return Response(status_code=204)
    try:
        payload = decode_token(phd_refresh, "refresh")
    except jwt.PyJWTError:
        raise unauthorized from None
    stored = db.scalar(select(RefreshToken).where(RefreshToken.jti == payload.get("jti")))
    if stored is None or stored.revoked or stored.expires_at < datetime.now(timezone.utc):
        raise unauthorized
    user = db.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise unauthorized
    stored.revoked = True  # rotate refresh tokens on every use
    return _login_response(db, user, response)


@router.post("/logout", response_model=MessageOut)
def logout(response: Response, db: Session = Depends(get_db), phd_refresh: str | None = Cookie(default=None)):
    if phd_refresh:
        try:
            payload = decode_token(phd_refresh, "refresh")
            db.execute(update(RefreshToken).where(RefreshToken.jti == payload.get("jti")).values(revoked=True))
            db.commit()
        except jwt.PyJWTError:
            pass
    response.delete_cookie(REFRESH_COOKIE, path=f"{settings.API_PREFIX}/auth")
    return MessageOut(message="Logged out")


@router.post("/forgot-password", response_model=MessageOut)
def forgot_password(data: EmailIn, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    otp_limiter.hit(f"forgot:{client_ip(request)}:{data.email.lower()}")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user and user.is_active:
        _issue_otp(db, user, "reset_password", background)
    return MessageOut(message="If an account exists for this email, an OTP has been sent to reset the password.")


@router.post("/reset-password", response_model=MessageOut)
def reset_password(data: ResetPasswordIn, request: Request, db: Session = Depends(get_db)):
    otp_limiter.hit(f"reset:{client_ip(request)}:{data.email.lower()}")
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    _consume_otp(db, user, "reset_password", data.code)
    user.password_hash = hash_password(data.new_password)
    user.is_verified = True  # proving inbox ownership also verifies the email
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked=True))
    db.commit()
    return MessageOut(message="Password reset successful. Please log in with your new password.")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.put("/me", response_model=UserOut)
def update_me(data: ProfileUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.full_name = " ".join(data.full_name.split())
    user.mobile = data.mobile
    db.commit()
    db.refresh(user)
    return user


@router.post("/change-password", response_model=MessageOut, status_code=status.HTTP_200_OK)
def change_password(data: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return MessageOut(message="Password changed successfully")
