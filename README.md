# PhD Admission Management System

A complete university PhD admission portal: public website, applicant portal, admin (super admin and admission coordinator) portal and faculty (research supervisor) portal.

**Stack:** React 18 + TypeScript + Vite + Tailwind CSS + shadcn style components + React Hook Form + Zod + TanStack Query + Axios + Recharts + Lucide · FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL + JWT + Argon2 + ReportLab

```
phd-admission/
├── backend/                 FastAPI API
│   ├── app/
│   │   ├── api/routes/      auth, public, applicant, payments, admin, faculty, notifications
│   │   ├── core/            config, security (JWT, Argon2), rate limiting, constants
│   │   ├── models/          27 SQLAlchemy tables
│   │   ├── schemas/         Pydantic request/response models
│   │   └── services/        workflow rules, payments, PDFs, storage, email, audit, notifications
│   ├── alembic/             database migrations
│   ├── scripts/seed.py      roles, super admin and demo data
│   └── tests/               end to end API test of the whole admission lifecycle
└── frontend/                React app
    └── src/
        ├── components/      UI kit, layouts, document uploader, application preview
        ├── pages/           public, auth, applicant (9 step wizard), admin, faculty
        └── lib/             API client (auto token refresh), auth context, types
```

## 1. Requirements

* Python 3.11 or newer
* Node.js 20 or newer
* PostgreSQL 14 or newer

## 2. Database

```sql
-- in psql as the postgres user
CREATE USER phd_user WITH PASSWORD 'phd_pass';
CREATE DATABASE phd_admission OWNER phd_user;
CREATE DATABASE phd_admission_test OWNER phd_user;   -- only needed for running tests
```

## 3. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                 # Windows: copy .env.example .env   then edit values
alembic upgrade head                 # creates all tables, sequences and roles
python -m scripts.seed --demo        # super admin + demo departments, programmes, staff
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/api/docs

## 4. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to the backend, so no CORS setup is needed in development.

## 5. Demo accounts (created by `--demo`)

| Role | Email | Password |
|---|---|---|
| Super Admin | admin@university.edu | Admin@12345 |
| Admission Coordinator | coordinator@university.edu | Demo@12345 |
| Research Supervisor | faculty.cse@university.edu | Demo@12345 |

Applicants register themselves. Without SMTP settings the OTP email is printed in the backend terminal.

## 6. Walkthrough of the full lifecycle

1. Register on the homepage, copy the OTP from the backend terminal, verify and log in.
2. Start the application and complete the 9 steps (it saves as a draft at every step).
3. Upload documents, accept the declaration, pay with the sandbox gateway, submit. An application number like `PHD202600001` is generated and the form locks.
4. Log in as the coordinator: Applications, open it, Start verification, approve documents (or request a re-upload), Verification tab: Mark eligible, Entrance exam tab: record the score.
5. Proposal evaluation tab: assign Dr. Ananya Rao. Log in as the faculty account and submit the evaluation.
6. Coordinator: schedule the interview, record its result, allocate a supervisor, save the decision.
7. Merit List & Results: choose the programme and publish. The applicant can now download the admission letter and pay the admission fee.
8. Coordinator: Decision & enrollment tab, Complete enrollment. The enrollment number is generated.

## 7. Tests and checks

```bash
cd backend && pytest -q          # 15 end to end tests on phd_admission_test
cd frontend && npm run build     # TypeScript check + production build
```

## 8. Configuration notes

* **Payments:** `PAYMENT_PROVIDER=mock` uses the built in sandbox. For Razorpay set `PAYMENT_PROVIDER=razorpay` and the `RAZORPAY_*` keys (test keys for the Razorpay sandbox) and point the Razorpay webhook to `POST /api/v1/payments/webhook`. A payment is only marked paid after the server verifies the gateway signature.
* **Email:** fill `SMTP_*` to send real emails.
* **Malware scanning:** set `CLAMAV_HOST` to scan uploads with ClamAV.
* **Admission rules:** cycles, deadlines, required documents, selection weights, programmes, seats and fees are all configurable by the super admin, so new admission years need no code changes.

## 9. Security built in

Argon2 password hashing · short lived JWT access token kept in memory plus a rotating httpOnly refresh cookie · role checks enforced on every API route · rate limited login and OTP · file type checked by magic bytes, 5 MB limit, random file names, files served only through authorised endpoints · server side payment and webhook signature verification · duplicate application prevention (one per applicant per cycle) · audit logs of admin actions · status history of every application · ID numbers never stored in full.

## 10. Production

* `npm run build` and serve `frontend/dist` with any static host (set `VITE_API_URL` to the API origin, or serve both under one domain with `/api` proxied).
* Run the API with `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4` behind Nginx with HTTPS, set `COOKIE_SECURE=true`, a long random `JWT_SECRET` and `FRONTEND_URL`.
* Schedule `pg_dump` backups and back up the `storage` folder.
