import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
TEST_DB = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://phd_user:phd_pass@localhost:5432/phd_admission_test"
)
os.environ["DATABASE_URL"] = TEST_DB
os.environ["PAYMENT_PROVIDER"] = "mock"
os.environ["SMTP_HOST"] = ""
os.environ["STORAGE_DIR"] = str(BACKEND / "storage_test")


def _alembic(*args: str) -> None:
    subprocess.run([sys.executable, "-m", "alembic", *args], cwd=BACKEND, check=True, env=os.environ.copy(), capture_output=True)


@pytest.fixture(scope="session", autouse=True)
def database():
    _alembic("downgrade", "base")
    _alembic("upgrade", "head")
    subprocess.run([sys.executable, "-m", "scripts.seed", "--demo"], cwd=BACKEND, check=True, env=os.environ.copy(), capture_output=True)
    yield


@pytest.fixture(scope="session")
def outbox():
    return []


@pytest.fixture(scope="session")
def client(database, outbox):
    from fastapi.testclient import TestClient

    import app.api.routes.auth as auth_routes
    import app.services.notify as notify_service
    from app.core.ratelimit import login_limiter, otp_limiter, register_limiter
    from app.main import app

    def fake_send(to, subject, body):
        outbox.append({"to": to, "subject": subject, "body": body})
        return True

    auth_routes.send_email = fake_send
    notify_service.send_email = fake_send
    for limiter in (login_limiter, otp_limiter, register_limiter):
        limiter.max_calls = 10_000
    with TestClient(app) as c:
        yield c
