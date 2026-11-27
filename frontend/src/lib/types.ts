export type Role = "applicant" | "super_admin" | "coordinator" | "faculty";

export interface User {
  id: string;
  email: string;
  full_name: string;
  mobile: string | null;
  role: Role;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Message {
  message: string;
}

export interface ImportantDate {
  label: string;
  date: string;
}

export interface Cycle {
  id: string;
  name: string;
  academic_year: string;
  code: string;
  description: string | null;
  eligibility_criteria: string | null;
  start_date: string;
  end_date: string;
  is_active: boolean;
  important_dates: ImportantDate[];
  required_documents: string[];
  exam_weight: number;
  proposal_weight: number;
  interview_weight: number;
  max_supervisor_preferences: number;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  research_areas: string[];
  is_active: boolean;
}

export interface Program {
  id: string;
  cycle_id: string;
  department_id: string;
  department: Department;
  name: string;
  code: string;
  mode: "full_time" | "part_time";
  total_seats: number;
  application_fee: string;
  reserved_application_fee: string;
  admission_fee: string;
  eligibility: string | null;
  proposal_required: boolean;
  is_active: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: string;
  publish_date: string;
  is_published: boolean;
}

export interface Overview {
  cycle: Cycle | null;
  is_open: boolean;
  departments: Department[];
  programs: Program[];
  announcements: Announcement[];
  settings: Record<string, string>;
}

export interface SupervisorPublic {
  id: string;
  department_id: string;
  name: string;
  designation: string;
  specialization: string | null;
  research_interests: string | null;
  available_vacancies: number;
}

export interface Supervisor extends SupervisorPublic {
  user_id: string | null;
  department: Department;
  email: string;
  phone: string | null;
  total_vacancies: number;
  current_scholars: number;
  is_active: boolean;
}

export interface Applicant {
  id: string;
  date_of_birth: string | null;
  gender: string | null;
  nationality: string | null;
  category: string | null;
  is_pwd: boolean;
  father_name: string | null;
  mother_name: string | null;
  id_proof_type: string | null;
  id_proof_last4: string | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  alternate_mobile: string | null;
}

export interface AcademicRecord {
  id?: string;
  level: string;
  degree: string;
  specialization: string | null;
  institution: string;
  board_university: string | null;
  year_of_passing: number;
  score: number;
  score_type: "percentage" | "cgpa";
}

export interface Research {
  research_area: string | null;
  research_interests: string | null;
  proposal_title: string | null;
  proposal_abstract: string | null;
  publications: string | null;
}

export interface EntranceExam {
  id?: string;
  exam_name: string;
  roll_number: string | null;
  exam_year: number;
  score: number | null;
  max_score: number | null;
  rank: number | null;
  valid_till: string | null;
  exemption_claimed: boolean;
  exemption_reason: string | null;
}

export interface Employment {
  id?: string;
  organization: string;
  designation: string;
  from_date: string;
  to_date: string | null;
  is_current: boolean;
  description: string | null;
}

export interface DocumentItem {
  id: string;
  doc_type: string;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  status: string;
  rejection_reason: string | null;
  is_current: boolean;
  version: number;
  created_at: string;
}

export interface Payment {
  id: string;
  purpose: "application_fee" | "admission_fee";
  amount: string;
  currency: string;
  provider: string;
  order_id: string;
  provider_payment_id: string | null;
  status: "created" | "paid" | "failed";
  receipt_number: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface Application {
  id: string;
  application_number: string | null;
  status: string;
  current_step: number;
  payment_status: string;
  doc_verification_status: string;
  eligibility_status: string;
  exam_status: string;
  interview_status: string;
  admission_fee_status: string;
  declaration_accepted: boolean;
  submitted_at: string | null;
  correction_note: string | null;
  enrollment_number: string | null;
  enrolled_at: string | null;
  created_at: string;
  updated_at: string;
  cycle: Cycle;
  program: Program | null;
  applicant: Applicant;
  academic_records: AcademicRecord[];
  research: Research | null;
  entrance_exams: EntranceExam[];
  employments: Employment[];
  documents: DocumentItem[];
  payments: Payment[];
}

export interface TrackerStage {
  key: string;
  label: string;
  state: "completed" | "in_progress" | "pending" | "failed" | "action";
  detail: string;
}

export interface Interview {
  id: string;
  application_id: string;
  scheduled_at: string;
  mode: string;
  venue_or_link: string;
  panel: string | null;
  instructions: string | null;
  status: string;
  score: number | null;
  remarks: string | null;
}

export interface Decision {
  decision: string;
  remarks: string | null;
  merit_rank: number | null;
  total_score: number | null;
  offer_letter_number: string | null;
  is_published: boolean;
}

export interface Preference {
  rank: number;
  supervisor_id: string;
  supervisor_name: string;
  supervisor_designation: string;
}

export interface ApplicationDetail {
  application: Application;
  preferences: Preference[];
  tracker: TrackerStage[];
  required_documents: string[];
  missing_items: string[];
  application_fee: string | null;
  is_editable: boolean;
  interviews: Interview[];
  decision: Decision | null;
  allocated_supervisor: string | null;
}

export interface OrderResponse {
  payment_id: string;
  order_id: string;
  amount: string;
  currency: string;
  provider: "mock" | "razorpay";
  key_id: string | null;
  applicant_name: string;
  email: string;
  mobile: string | null;
  description: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Ticket {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  response: string | null;
  responded_at: string | null;
  created_at: string;
  user_name?: string;
  user_email?: string;
}

export interface ApplicationListItem {
  id: string;
  application_number: string | null;
  applicant_name: string;
  email: string;
  program: string | null;
  department: string | null;
  category: string | null;
  status: string;
  payment_status: string;
  doc_verification_status: string;
  exam_status: string;
  interview_status: string;
  decision: string | null;
  submitted_at: string | null;
}

export interface PageResult {
  items: ApplicationListItem[];
  total: number;
  page: number;
  size: number;
}

export interface Evaluation {
  id: string;
  application_id: string;
  supervisor_id: string;
  supervisor_name: string;
  evaluation_type: "proposal" | "interview";
  status: "assigned" | "submitted";
  score: number | null;
  comments: string | null;
  recommendation: string | null;
  submitted_at: string | null;
  created_at: string;
}

export interface HistoryItem {
  id: string;
  stage: string;
  from_value: string | null;
  to_value: string;
  note: string | null;
  created_at: string;
}

export interface DocumentReview {
  id: string;
  action: string;
  reason: string | null;
  created_at: string;
}

export interface Scores {
  exam: number | null;
  proposal: number | null;
  interview: number | null;
  total: number;
}

export interface AdminApplication {
  detail: ApplicationDetail;
  applicant_name: string;
  applicant_email: string;
  applicant_mobile: string | null;
  history: HistoryItem[];
  reviews: Record<string, DocumentReview[]>;
  evaluations: Evaluation[];
  interviews: Interview[];
  scores: Scores;
}

export interface MeritRow {
  rank: number;
  application_id: string;
  application_number: string | null;
  applicant_name: string;
  category: string | null;
  exam: number | null;
  proposal: number | null;
  interview: number | null;
  total: number;
  decision: string | null;
  is_published: boolean;
}

export interface AuditEntry {
  id: string;
  actor: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface Dashboard {
  cycle: Cycle | null;
  totals: Record<string, number>;
  by_status: { status: string; count: number }[];
  by_program: { program: string; department: string; count: number }[];
  timeline: { date: string; count: number }[];
  decisions: { decision: string; count: number }[];
  by_category: { category: string; count: number }[];
}

export interface Assignment {
  evaluation: Evaluation;
  application_number: string | null;
  applicant_name: string;
  program: string | null;
  research_area: string | null;
  proposal_title: string | null;
  preference_rank: number | null;
}

export interface FacultyApplication {
  application_id: string;
  application_number: string | null;
  applicant_name: string;
  category: string | null;
  program: string | null;
  department: string | null;
  exam_status: string;
  exam_score: number | null;
  research: Research | null;
  academic_records: AcademicRecord[];
  entrance_exams: EntranceExam[];
  employments: Employment[];
  documents: DocumentItem[];
  interviews: Interview[];
  my_evaluations: Evaluation[];
}
