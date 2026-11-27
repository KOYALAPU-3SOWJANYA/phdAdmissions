"""Shared constants. Kept in one place so the frontend and backend speak the same vocabulary."""

ROLE_APPLICANT = "applicant"
ROLE_SUPER_ADMIN = "super_admin"
ROLE_COORDINATOR = "coordinator"
ROLE_FACULTY = "faculty"
ALL_ROLES = [ROLE_APPLICANT, ROLE_SUPER_ADMIN, ROLE_COORDINATOR, ROLE_FACULTY]
STAFF_ROLES = [ROLE_SUPER_ADMIN, ROLE_COORDINATOR]

ROLE_DESCRIPTIONS = {
    ROLE_APPLICANT: "PhD applicant",
    ROLE_SUPER_ADMIN: "Super administrator with full access",
    ROLE_COORDINATOR: "Admission coordinator",
    ROLE_FACULTY: "Research supervisor / faculty member",
}

DOCUMENT_TYPES: dict[str, str] = {
    "photo": "Recent passport size photograph",
    "signature": "Signature",
    "id_proof": "Aadhaar or other accepted identity proof",
    "ssc": "SSC certificate",
    "intermediate": "Intermediate certificate",
    "bachelors": "Bachelor's degree certificate",
    "masters": "Master's degree certificate",
    "marks_memo": "Consolidated marks memo",
    "caste_certificate": "Caste certificate",
    "income_certificate": "Income certificate",
    "exam_scorecard": "Entrance examination scorecard",
    "experience_certificate": "Experience certificate",
    "research_proposal": "Research proposal",
}

DEFAULT_REQUIRED_DOCUMENTS = [
    "photo",
    "signature",
    "id_proof",
    "ssc",
    "intermediate",
    "bachelors",
    "masters",
    "marks_memo",
]

IMAGE_ONLY_DOCS = {"photo", "signature"}

APPLICATION_STATUSES = [
    "draft",
    "submitted",
    "under_review",
    "correction_requested",
    "verified",
    "not_eligible",
    "interview_scheduled",
    "decision_published",
    "enrolled",
]

DECISIONS = ["selected", "provisionally_selected", "waitlisted", "rejected", "pending_review"]
OFFER_DECISIONS = {"selected", "provisionally_selected"}

EXAM_STATUSES = ["pending", "qualified", "exempted", "not_qualified"]
INTERVIEW_STATUSES = ["not_scheduled", "scheduled", "completed", "absent", "cancelled"]
DOC_VERIFICATION_STATUSES = ["pending", "in_progress", "approved", "rejected", "reupload_requested"]
ELIGIBILITY_STATUSES = ["pending", "eligible", "not_eligible"]

RESERVED_CATEGORIES = {"SC", "ST", "OBC", "EWS"}
CATEGORIES = ["General", "OBC", "SC", "ST", "EWS"]

TOTAL_FORM_STEPS = 9
