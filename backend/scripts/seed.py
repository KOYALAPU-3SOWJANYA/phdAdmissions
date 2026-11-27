"""Seed the database with roles, a super admin and (optionally) demo data.

Usage (from the backend folder, after `alembic upgrade head`):
    python -m scripts.seed            # roles + super admin only
    python -m scripts.seed --demo     # also departments, programmes, supervisors, staff accounts, notices
"""

import argparse
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select

from app.core.config import settings
from app.core.constants import DEFAULT_REQUIRED_DOCUMENTS, ROLE_DESCRIPTIONS
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import AdmissionCycle, Announcement, Department, PhdProgram, Role, Supervisor, User

DEMO_PASSWORD = "Demo@12345"

DEPARTMENTS = [
    ("Computer Science and Engineering", "CSE", ["Artificial Intelligence", "Machine Learning", "Natural Language Processing", "Computer Vision", "Cyber Security", "Distributed Systems"]),
    ("Electronics and Communication Engineering", "ECE", ["VLSI Design", "Signal Processing", "Wireless Communication", "Embedded Systems"]),
    ("Physics", "PHY", ["Condensed Matter Physics", "Quantum Optics", "Astrophysics"]),
    ("Chemistry", "CHE", ["Organic Synthesis", "Materials Chemistry", "Computational Chemistry"]),
    ("Mathematics", "MAT", ["Graph Theory", "Applied Analysis", "Cryptography"]),
    ("Management Studies", "MGT", ["Finance", "Marketing", "Operations", "Human Resources"]),
]

SUPERVISORS = [
    ("CSE", "Dr. Ananya Rao", "Professor", "Machine Learning", "Deep learning, explainable AI, medical imaging", 4, 1, "faculty.cse@university.edu"),
    ("CSE", "Dr. Vikram Reddy", "Associate Professor", "Natural Language Processing", "Low resource languages, Telugu NLP, speech", 3, 1, None),
    ("CSE", "Dr. Kavya Sharma", "Assistant Professor", "Cyber Security", "Network security, privacy preserving ML", 2, 0, None),
    ("ECE", "Dr. Suresh Kumar", "Professor", "VLSI Design", "Low power VLSI, hardware accelerators", 4, 2, None),
    ("ECE", "Dr. Meera Iyer", "Associate Professor", "Signal Processing", "Biomedical signal processing", 3, 0, None),
    ("PHY", "Dr. Arjun Nair", "Professor", "Condensed Matter", "2D materials, superconductivity", 3, 1, None),
    ("CHE", "Dr. Priya Menon", "Associate Professor", "Materials Chemistry", "Catalysis, energy materials", 3, 0, None),
    ("MAT", "Dr. Rahul Verma", "Professor", "Graph Theory", "Spectral graph theory, combinatorics", 2, 0, None),
    ("MGT", "Dr. Lakshmi Prasad", "Associate Professor", "Finance", "Behavioural finance, fintech", 3, 1, None),
]


def ensure_roles(db) -> dict[str, Role]:
    roles = {r.name: r for r in db.scalars(select(Role)).all()}
    for name, desc in ROLE_DESCRIPTIONS.items():
        if name not in roles:
            role = Role(name=name, description=desc)
            db.add(role)
            db.flush()
            roles[name] = role
    return roles


def ensure_user(db, roles, email: str, name: str, role: str, password: str, mobile: str | None = None) -> User:
    user = db.scalar(select(User).where(User.email == email.lower()))
    if user is None:
        user = User(
            email=email.lower(),
            full_name=name,
            mobile=mobile,
            password_hash=hash_password(password),
            role_id=roles[role].id,
            is_verified=True,
        )
        db.add(user)
        db.flush()
        print(f"  created {role:12s} {email}  /  {password}")
    return user


def seed_demo(db, roles) -> None:
    today = date.today()
    cycle = db.scalar(select(AdmissionCycle).where(AdmissionCycle.academic_year == "2026-27"))
    if cycle is None:
        cycle = AdmissionCycle(
            name="PhD Admissions 2026-27",
            academic_year="2026-27",
            code="2026",
            description="Admissions to full time and part time PhD programmes for the academic year 2026-27.",
            eligibility_criteria=(
                "Master's degree in a relevant discipline with at least 55% marks or equivalent CGPA "
                "(50% for SC/ST/OBC/differently abled candidates).\n"
                "A valid UGC/CSIR NET, GATE or similar national score, or a pass in the University Entrance Test.\n"
                "Candidates with NET-JRF are exempted from the entrance test.\n"
                "Part time candidates must have at least two years of relevant work experience."
            ),
            start_date=today - timedelta(days=15),
            end_date=today + timedelta(days=60),
            is_active=True,
            important_dates=[
                {"label": "Online applications open", "date": (today - timedelta(days=15)).isoformat()},
                {"label": "Last date to apply", "date": (today + timedelta(days=60)).isoformat()},
                {"label": "Document verification", "date": (today + timedelta(days=70)).isoformat()},
                {"label": "Interviews", "date": (today + timedelta(days=85)).isoformat()},
                {"label": "Merit list published", "date": (today + timedelta(days=100)).isoformat()},
                {"label": "Enrollment", "date": (today + timedelta(days=115)).isoformat()},
            ],
            required_documents=DEFAULT_REQUIRED_DOCUMENTS,
        )
        db.add(cycle)
        db.flush()
        print("  created admission cycle 2026-27")

    depts: dict[str, Department] = {}
    for name, code, areas in DEPARTMENTS:
        d = db.scalar(select(Department).where(Department.code == code))
        if d is None:
            d = Department(name=name, code=code, research_areas=areas, description=f"Department of {name}")
            db.add(d)
            db.flush()
        depts[code] = d

    for code, d in depts.items():
        for mode, label in [("full_time", "Full Time"), ("part_time", "Part Time")]:
            pcode = f"PHD-{code}-{'FT' if mode == 'full_time' else 'PT'}"
            if db.scalar(select(PhdProgram).where(PhdProgram.cycle_id == cycle.id, PhdProgram.code == pcode)) is None:
                db.add(
                    PhdProgram(
                        cycle_id=cycle.id,
                        department_id=d.id,
                        name=f"PhD in {d.name} ({label})",
                        code=pcode,
                        mode=mode,
                        total_seats=8 if mode == "full_time" else 4,
                        application_fee=Decimal("1500"),
                        reserved_application_fee=Decimal("750"),
                        admission_fee=Decimal("25000") if mode == "full_time" else Decimal("30000"),
                        eligibility="Master's degree in a relevant discipline with 55% marks.",
                        proposal_required=True,
                    )
                )

    for dept_code, name, desig, spec, interests, vac, cur, email in SUPERVISORS:
        if db.scalar(select(Supervisor).where(Supervisor.name == name)):
            continue
        user_id = None
        sup_email = email or f"{name.split()[-1].lower()}@university.edu"
        if email:
            user_id = ensure_user(db, roles, email, name, "faculty", DEMO_PASSWORD).id
        db.add(
            Supervisor(
                user_id=user_id,
                department_id=depts[dept_code].id,
                name=name,
                designation=desig,
                email=sup_email,
                phone="+91 90000 00000",
                specialization=spec,
                research_interests=interests,
                total_vacancies=vac,
                current_scholars=cur,
            )
        )

    ensure_user(db, roles, "coordinator@university.edu", "Admission Coordinator", "coordinator", DEMO_PASSWORD, "9000000001")

    if not db.scalar(select(Announcement.id).limit(1)):
        db.add_all(
            [
                Announcement(
                    title="PhD Admissions 2026-27: online applications are open",
                    body="Applications are invited for full time and part time PhD programmes in all departments. Read the eligibility criteria before applying.",
                    category="notification",
                    publish_date=today - timedelta(days=15),
                ),
                Announcement(
                    title="Fee concession for reserved categories",
                    body="SC, ST, OBC and EWS candidates pay a reduced application fee of INR 750 on producing a valid certificate.",
                    category="general",
                    publish_date=today - timedelta(days=10),
                ),
                Announcement(
                    title=f"Last date to apply: {(today + timedelta(days=60)).strftime('%d %B %Y')}",
                    body="Complete your application, upload documents and pay the fee before the deadline. Incomplete applications will not be considered.",
                    category="deadline",
                    publish_date=today - timedelta(days=2),
                ),
            ]
        )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true", help="Insert demo departments, programmes and accounts")
    args = parser.parse_args()
    db = SessionLocal()
    try:
        print("Seeding database...")
        roles = ensure_roles(db)
        ensure_user(db, roles, settings.SUPERADMIN_EMAIL, "Super Administrator", "super_admin", settings.SUPERADMIN_PASSWORD, "9000000000")
        if args.demo:
            seed_demo(db, roles)
        db.commit()
        print("Done.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
