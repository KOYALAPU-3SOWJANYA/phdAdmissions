import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

PASSWORD_RULE = "Password must be at least 8 characters and include upper case, lower case, a number and a symbol"


def check_password_strength(value: str) -> str:
    if (
        len(value) < 8
        or not re.search(r"[A-Z]", value)
        or not re.search(r"[a-z]", value)
        or not re.search(r"\d", value)
        or not re.search(r"[^A-Za-z0-9]", value)
    ):
        raise ValueError(PASSWORD_RULE)
    return value


MOBILE_PATTERN = r"^\+?[0-9]{10,15}$"


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=3, max_length=150)
    email: EmailStr
    mobile: str = Field(pattern=MOBILE_PATTERN)
    password: str = Field(max_length=128)
    confirm_password: str

    _strength = field_validator("password")(check_password_strength)

    @field_validator("full_name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        return " ".join(v.split())

    @model_validator(mode="after")
    def passwords_match(self) -> "RegisterIn":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class EmailIn(BaseModel):
    email: EmailStr


class VerifyEmailIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class ResetPasswordIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(max_length=128)

    _strength = field_validator("new_password")(check_password_strength)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(max_length=128)

    _strength = field_validator("new_password")(check_password_strength)


class ProfileUpdateIn(BaseModel):
    full_name: str = Field(min_length=3, max_length=150)
    mobile: str = Field(pattern=MOBILE_PATTERN)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    mobile: str | None
    role: str = Field(validation_alias="role_name")
    is_active: bool
    is_verified: bool
    created_at: datetime
    last_login_at: datetime | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class MessageOut(BaseModel):
    message: str
