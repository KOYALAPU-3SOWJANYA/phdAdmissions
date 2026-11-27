export const DOCUMENT_TYPES: Record<string, string> = {
  photo: "Recent passport size photograph",
  signature: "Signature",
  id_proof: "Aadhaar or other accepted identity proof",
  ssc: "SSC certificate",
  intermediate: "Intermediate certificate",
  bachelors: "Bachelor's degree certificate",
  masters: "Master's degree certificate",
  marks_memo: "Consolidated marks memo",
  caste_certificate: "Caste certificate",
  income_certificate: "Income certificate",
  exam_scorecard: "Entrance examination scorecard",
  experience_certificate: "Experience certificate",
  research_proposal: "Research proposal",
};

export const IMAGE_ONLY_DOCS = new Set(["photo", "signature"]);

export const CATEGORIES = ["General", "OBC", "SC", "ST", "EWS"];
export const GENDERS = ["Male", "Female", "Other"];
export const ID_PROOFS = ["Aadhaar", "Passport", "Voter ID", "PAN", "Driving Licence"];
export const EXAMS = ["UGC-NET", "UGC-JRF", "CSIR-NET", "CSIR-JRF", "GATE", "SLET", "University Entrance Test", "Other"];
export const ACADEMIC_LEVELS: Record<string, string> = {
  ssc: "SSC / Class 10",
  intermediate: "Intermediate / Class 12",
  bachelors: "Bachelor's degree",
  masters: "Master's degree",
  mphil: "M.Phil",
  other: "Other",
};

export const APPLICATION_STATUSES = [
  "submitted",
  "under_review",
  "correction_requested",
  "verified",
  "not_eligible",
  "interview_scheduled",
  "decision_published",
  "enrolled",
];

export const DECISIONS = ["selected", "provisionally_selected", "waitlisted", "rejected", "pending_review"];

export const FORM_STEPS = [
  "Personal Information",
  "Contact Information",
  "Educational Qualifications",
  "Research Interests",
  "Entrance Exam Details",
  "Employment / Experience",
  "Document Upload",
  "Preview and Declaration",
  "Payment and Submission",
];

export const ROLE_HOME: Record<string, string> = {
  applicant: "/applicant",
  super_admin: "/admin",
  coordinator: "/admin",
  faculty: "/faculty",
};

export const ROLE_LABEL: Record<string, string> = {
  applicant: "Applicant",
  super_admin: "Super Admin",
  coordinator: "Admission Coordinator",
  faculty: "Research Supervisor",
};
