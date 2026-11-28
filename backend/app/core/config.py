from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "PhD Admission Management System"
    UNIVERSITY_NAME: str = "Gayatri Vidya Parishad Institute of Higher Learning and Research"
    ENVIRONMENT: str = "development"
    API_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+psycopg://phd_user:phd_pass@localhost:5432/phd_admission"

    JWT_SECRET: str = "change-me-to-a-long-random-secret-value-of-at-least-32-chars"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    COOKIE_SECURE: bool = False

    FRONTEND_URL: str = "http://localhost:5173"

    STORAGE_DIR: str = "./storage"
    MAX_UPLOAD_MB: int = 5

    CLAMAV_HOST: str = ""
    CLAMAV_PORT: int = 3310

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "admissions@university.edu"
    SMTP_TLS: bool = True
    # Resend email API
    RESEND_API_KEY: str = ""
    RESEND_FROM_EMAIL: str = "onboarding@resend.dev"

    PAYMENT_PROVIDER: str = "mock"
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    MOCK_PAYMENT_SECRET: str = "mock-sandbox-secret"

    SUPERADMIN_EMAIL: str = "admin@university.edu"
    SUPERADMIN_PASSWORD: str = "Admin@12345"

    OTP_EXPIRE_MINUTES: int = 10

    @property
    def storage_path(self) -> Path:
        p = Path(self.STORAGE_DIR).resolve()
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def payment_secret(self) -> str:
        return self.RAZORPAY_KEY_SECRET if self.PAYMENT_PROVIDER == "razorpay" else self.MOCK_PAYMENT_SECRET


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
