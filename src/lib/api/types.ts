// Every type the API surface uses.
//
// Kept as one module rather than split by domain: they cross-reference heavily
// (a WorkoutAssignmentDetail extends WorkoutAssignment, PtClient appears in
// half a dozen envelopes), and 213 interfaces split across ten files would
// trade one long file for a web of circular imports. Length is not the problem
// here — the endpoint list was.
//
// Re-exported wholesale from index.ts, so '@/lib/api' still resolves every
// type the 142 consumer files import from it.

import type { Role } from '../roles';

// ─────────────────────────── Types ───────────────────────────────────

export type User = {
  id: string;
  name?: string;
  email: string;
  role?: Role;
  trainer_id?: string;
  pt_client_id?: string;
  is_active?: boolean;
  organization_id?: string | null;
  organization_name?: string | null;
  organization_logo_url?: string | null;
  /**
   * Founder's Club. Carried on the session rather than fetched, because the
   * badge appears in six places and these two columns change roughly once,
   * ever. `founder_number` is 1–20 and permanent; see FounderBadge.tsx.
   */
  is_founder?: boolean;
  founder_number?: number | null;
  /** The account's My Profile photo (a stored /uploads path), or null. */
  avatar_url?: string | null;
};

// Types matching the /api/profile/* contract exactly (src/routes/profile.js).
/** The studio's own contact details (GET/PUT /api/profile/studio). */
export type StudioContact = {
  name: string;
  phone: string | null;
  address: string | null;
  hours: string | null;
};

export type StudioContactInput = Pick<StudioContact, 'phone' | 'address' | 'hours'>;

export interface ProfileMe {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  location: string;
  bio: string;
  avatarUrl: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  mfaEnabled: boolean;
  /** "Head Coach" — what they do, as opposed to `role`, which is what the software lets them click. */
  jobTitle: string;
  /** 'YYYY-MM-DD' or null. */
  experienceSince: string | null;
  /** Derived from experienceSince by the server, never stored. */
  yearsExperience: number | null;
  specialisations: string[];
  certifications: Certification[];
  credentialSummary: CredentialSummary;

  // ── Professional profile (migration 133) ──────────────────────────────────
  coverUrl: string | null;
  designation: string;
  philosophy: string;
  trainingStyle: string;
  currentGym: string;
  languages: string[];
  coachingModes: CoachingMode[];
  previousGyms: ProfileGym[];
  education: ProfileEducation[];
  achievements: ProfileAchievement[];
  workingHours: WorkingHours;
  /** Derived server-side, so no two screens can add up a week differently. */
  weeklyMinutes: number;
  /**
   * How many portfolio items exist — the count only, because the gallery has
   * its own endpoint and putting thirty items inside every profile read to
   * render one tab badge would be a poor trade.
   */
  portfolioCount: number;
  /**
   * Percentage AND checklist from one server call over one weight table, so
   * the ring and the next-step list can never disagree. The client computes
   * none of this — it describes SAVED data, so it must change when the server
   * accepts a write, not while somebody is typing.
   */
  completion: ProfileCompletion;
}

export interface CompletionItem {
  key: string;
  label: string;
  weight: number;
  /** Which tab the field lives on, so a step can link to itself. */
  tab: ProfileTab;
  done: boolean;
}

/** The tabs a completion step can send someone to. Security and Preferences
 *  hold nothing that is scored, so they are deliberately not in this union. */
export type ProfileTab = 'overview' | 'credentials' | 'portfolio';

export type PortfolioKind = 'image' | 'before_after' | 'video_link';

/**
 * One gallery item, exactly as `present()` returns it (src/lib/portfolio.js).
 * The storage key is never in this shape — it is what authorisation is keyed
 * on server-side, and the served URL is all a browser needs.
 */
export interface PortfolioItem {
  id: string;
  kind: PortfolioKind;
  title: string;
  caption: string;
  /** The image. For a video_link this is the poster. */
  url: string;
  /** The "after" image, before/after only. */
  afterUrl: string | null;
  /** The YouTube or Vimeo link, video_link only. */
  externalUrl: string | null;
  /** Both assets summed, already a number. */
  bytes: number;
  pinned: boolean;
  sortOrder: number;
  createdAt: string;
}

/** Server-enforced; mirrored here only so the UI can say no before uploading. */
export const PORTFOLIO_LIMITS = {
  items: 30,
  pinned: 3,
  imageBytes: 8 * 1024 * 1024,
  posterBytes: 4 * 1024 * 1024,
} as const;

export interface ProfileCompletion {
  percent: number;
  earned: number;
  total: number;
  items: CompletionItem[];
  /** The heaviest outstanding items, capped at three. */
  nextSteps: Omit<CompletionItem, 'done'>[];
}

export type CoachingMode = 'online' | 'offline' | 'hybrid' | 'home' | 'video';

export type AchievementKind =
  | 'competition' | 'certification' | 'award' | 'record'
  | 'media' | 'speaking' | 'publication' | 'other';

/** A past workplace. `to: null` means still there. Months, not dates. */
export interface ProfileGym {
  id: string;
  name: string;
  role: string;
  /** 'YYYY-MM' or null. */
  from: string | null;
  to: string | null;
}

export interface ProfileEducation {
  id: string;
  institution: string;
  degree: string;
  field: string;
  year: number | null;
}

export interface ProfileAchievement {
  id: string;
  title: string;
  kind: AchievementKind;
  issuer: string;
  year: number | null;
  detail: string;
}

export type TimeRange = { from: string; to: string };

/**
 * Availability, keyed by day. A day holds a LIST of ranges because split
 * shifts are the norm in this trade — 06:00–10:00 and 17:00–21:00 is one
 * coach's ordinary Tuesday.
 */
export type WorkingHours = Partial<Record<
  'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', TimeRange[]
>>;

/**
 * A professional certificate. `status` and `daysLeft` are computed server-side
 * on every read — a device with a skewed clock, or simply left open overnight,
 * would show a lapsed certificate as current, and whether someone is qualified
 * to take a session today is not a question to answer against that.
 */
export interface Certification {
  id: string;
  name: string;
  issuer: string;
  /** 'YYYY-MM-DD' or null. */
  issued_on: string | null;
  expires_on: string | null;
  credential_id: string;
  /** 'unknown' means no expiry was recorded — deliberately NOT the same as valid. */
  status: 'expired' | 'expiring' | 'valid' | 'unknown';
  daysLeft: number | null;
}

export interface CredentialSummary {
  total: number;
  expired: number;
  expiring: number;
  unknown: number;
}

/** The fields `updateProfile` may send. Anything omitted is left untouched. */
export interface ProfileUpdate {
  name: string;
  email: string;
  /** Required by the server only when `email` differs from the saved one. */
  currentPassword?: string;
  phone?: string;
  location?: string;
  bio?: string;
  job_title?: string;
  experience_since?: string | null;
  specialisations?: string[];
  certifications?: Array<Omit<Certification, 'status' | 'daysLeft'>>;
  designation?: string;
  philosophy?: string;
  training_style?: string;
  current_gym?: string;
  languages?: string[];
  coaching_modes?: CoachingMode[];
  previous_gyms?: ProfileGym[];
  education?: ProfileEducation[];
  achievements?: ProfileAchievement[];
  working_hours?: WorkingHours;
}

export interface NotificationPreferences {
  email_logins: boolean;
  email_payments: boolean;
  email_reports: boolean;
  email_marketing: boolean;
  push_logins: boolean;
  push_tasks: boolean;
  push_mentions: boolean;
  whatsapp_alerts: boolean;
  frequency: string;
}

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  language: string;
  timezone: string;
  dateFormat: string;
  timeFormat: string;
  compactMode: boolean;
}

export interface ProfileDevice {
  id: string;
  name: string;
  type: 'desktop' | 'mobile' | 'tablet';
  browser: string;
  os: string;
  ip: string;
  location: string;
  lastSeen: string;
  isCurrent: boolean;
}

export interface ProfileSession {
  id: string;
  ip: string;
  location: string;
  device: string;
  browser: string;
  createdAt: string;
  lastActive: string;
  isCurrent: boolean;
}

export interface ActivityEvent {
  id: string;
  type: string;
  description: string;
  ip: string;
  location: string;
  createdAt: string;
  category: string;
}

export interface ActivityFeed {
  events: ActivityEvent[];
  hasMore: boolean;
  total: number;
}

export type Client = {
  id: string;
  name: string;
  first_name?: string;
  last_name?: string;
  country_code?: string;
  mobile?: string;
  phone?: string;
  is_mobile_redacted?: boolean;
  alt_country_code?: string;
  alt_mobile?: string;
  email?: string;
  emergency_no?: string;
  gender?: string;
  dob?: string;
  anniversary?: string;
  weight?: number;
  height?: number;
  reference_no?: string;
  aadhaar_no?: string;
  pan_no?: string;
  gst_no?: string;
  company_name?: string;
  address?: string;
  street?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  client_id?: string;
  member_code?: string;
  trainer_id?: string;
  trainer_name?: string;
  package_type?: string;
  membership_plan?: string;
  status?: string;
  balance_amount?: number;
  balance_due?: number;
  frozen_from?: string;
  frozen_until?: string;
  freeze_from?: string;
  freeze_until?: string;
  pt_start_date?: string;
  pt_end_date?: string;
  expiry_date?: string;
  pt_sessions_left?: number;
  pt_sessions_total?: number;
  subscription_end_date?: string;
  subscription_start_date?: string;
  plan_name?: string;
  photo_url?: string;
  notes?: string;
  joining_date?: string;
  created_at?: string;
  updated_at?: string;
  is_frozen?: boolean;
  paid_amount?: number;
  final_amount?: number;
  combo_plan?: string;
  interested_in?: string;
  // Written by the intake screens (migration 050) and read by the AI
  // generators' prefill — the vocabulary differs per column, so the prefill
  // translates rather than trusting any of them as a form value.
  goal?: string | null;
  injuries?: string | null;
  workout_experience_level?: string | null;
  frequency?: string | null;
  /** Recorded weekly frequency, preferred over `frequency` by the AI generators. */
  sessions_per_week?: number | null;
  /** "Mon, Wed, Fri" — the fallback when no session count was recorded. */
  preferred_training_days?: string | null;
};

export type DuesItem = {
  id: string;
  name?: string;
  client_id?: string;
  mobile?: string;
  photo_url?: string | null;
  balance_amount?: number;
  pt_end_date?: string;
  status?: string;
  trainer_name?: string;
};

/** Shape of GET /api/reports/dues/summary — aggregates over ALL debtors. */
export type DuesSummary = {
  total_outstanding: number;
  debtor_count: number;
  high_risk_count: number;
  medium_risk_count: number;
};

export type Payment = {
  id: string;
  receipt_no?: string;
  client_id?: string;
  client_name?: string;
  amount: number;
  method: string;
  date: string;
  notes?: string;
  trainer_name?: string;
};

export type Attendance = {
  id?: string;
  ref_id: string;
  ref_type?: string;
  ref_name?: string;
  date?: string;
  check_in?: string;
  check_out?: string;
  status: string;
  method?: string;
  /** The API's GET selects `method AS check_in_method`; normalised in the endpoint. */
  check_in_method?: string;
  notes?: string;
  trainer_id?: string;
  trainer_name?: string;
  created_at?: string;
};

export type Trainer = {
  id: string;
  name: string;
  mobile?: string;
  email?: string;
  role?: string;
  /** primary specialization string (comma-separated) */
  specialty?: string;
  /** alias used by some API responses */
  specialization?: string;
  is_active?: boolean;
  created_at?: string;
  /** stats returned by /api/trainers list */
  active_clients?: number;
  total_clients?: number;
  month_revenue?: number | string;
  total_revenue?: number | string;
  experience_years?: number;
};

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export type LeaveRequest = {
  id: string;
  trainer_id?: string;
  trainer_name?: string;
  leave_type?: string;
  from_date?: string;
  to_date?: string;
  reason?: string;
  status: LeaveStatus;
  notes?: string;
  admin_note?: string;
  approved_by?: string;
  approved_at?: string;
  days?: number;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
};

export type LeaveRequestPayload = {
  trainer_id: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  reason?: string;
};

export type TrainerSummaryRow = {
  id: string | number;
  name: string;
  active_clients?: number;
  total_clients?: number;
  month_revenue?: number;
  total_revenue?: number;
  [key: string]: unknown;
};

export type PtClientBase = {
  id: string;
  unique_id?: string;
  client_id: string;
  name: string;
  mobile: string;
  email?: string;
  photo_url?: string;
  gender?: string;
  dob?: string;
  weight?: number;
  notes?: string;
  address?: string;
  emergency_no?: string;
  trainer_name: string;
  package_type: string;
  final_amount: number;
  paid_amount: number;
  balance_amount: number;
  pt_end_date: string;
  days_left: number;
  status: string;
  /** Whether the client has ever had a PT term (server-computed). */
  has_pt_term?: boolean;
};

// ─────────────────────── PAR-Q / Health Screening ──────────────────────
// Types matching the /api/pt-os/parq/* contract exactly. Fields marked
// "server-computed" are never sent by the client — the backend computes
// and returns them; any value the client sends for those is ignored.

export type ParqAnswerValue = 'yes' | 'no';

export interface ParqAnswer {
  question_id: number;
  answer: ParqAnswerValue;
  explanation?: string;
  diagnosis_date?: string;
  treatment?: string;
  doctor_name?: string;
  hospital?: string;
  notes?: string;
}

export interface ParqCurrentHealth {
  known_disease: boolean;
  known_disease_details?: string;
  activity_level: string;
  dietary_habits: string;
  water_intake: string;
  caffeine: boolean;
  caffeine_details?: string;
  alcohol: boolean;
  alcohol_details?: string;
  smoking: boolean;
  smoking_details?: string;
  tobacco: boolean;
  tobacco_details?: string;
  nicotine: boolean;
  nicotine_details?: string;
  sleep_hours?: number;
  medications: boolean;
  medications_details?: string;
  supplements: boolean;
  supplements_details?: string;
  steroids_ped: boolean;
  steroids_ped_details?: string;
  recreational_drugs: boolean;
  recreational_drugs_details?: string;
  current_treatment: boolean;
  current_treatment_details?: string;
  has_pain: boolean;
  pain_scale?: number;
  pain_location?: string;
  pain_description?: string;
}

export interface ParqPastHistory {
  heart_disease: boolean;
  respiratory_disease: boolean;
  asthma: boolean;
  copd: boolean;
  tuberculosis: boolean;
  joint_problems: boolean;
  back_pain: boolean;
  neck_pain: boolean;
  knee_pain: boolean;
  shoulder_pain: boolean;
  hip_pain: boolean;
  previous_fractures: boolean;
  surgeries: boolean;
  hospitalization: boolean;
  exercise_history?: string;
  occupation?: string;
  work_posture?: string;
  daily_sitting_hours?: number;
  previous_injuries?: string;
  previous_physiotherapy: boolean;
  previous_trainer: boolean;
  exercise_experience?: string;
}

export interface ParqTrainerNotes {
  observations?: string;
  posture?: string;
  movement_limitations?: string;
  recommendations?: string;
  contraindications?: string;
  precautions?: string;
  summary?: string;
}

export type FamilyRelation = 'father' | 'mother' | 'brother' | 'sister' | 'grandparent';

export interface FamilyHistoryRow {
  id?: string;
  relation: FamilyRelation;
  heart_disease: boolean;
  diabetes: boolean;
  stroke: boolean;
  hypertension: boolean;
  cancer: boolean;
  hyperlipidemia: boolean;
  kidney_disease: boolean;
  sudden_death: boolean;
  age_of_onset?: number;
  notes?: string;
}

export type ParqStatus = 'draft' | 'submitted' | 'reviewed';
export type ParqRiskLevel = 'low' | 'medium' | 'high';
export type WorkoutGateStatus = 'blocked' | 'cleared';

export interface ParqForm {
  id?: string;
  client_id: string;
  assessment_date: string;
  full_name: string;
  gender: string;
  dob: string;
  mobile: string;
  email?: string;
  emergency_contact?: string;
  emergency_phone?: string;
  blood_group?: string;
  height_cm?: number;
  weight_kg?: number;
  bmi?: number;
  trainer_name?: string;
  current_health: ParqCurrentHealth;
  past_history: ParqPastHistory;
  parq_answers: ParqAnswer[];
  trainer_notes: ParqTrainerNotes;
  status: ParqStatus;
  // server-computed — never sent by the client
  parq_yes_count?: number;
  risk_level?: ParqRiskLevel;
  risk_message?: string;
  workout_gate_status?: WorkoutGateStatus;
  created_at?: string;
  updated_at?: string;
}

export interface ParqFormDetail extends ParqForm {
  family_history: FamilyHistoryRow[];
  medical_clearance: MedicalClearance | null;
  consent: ConsentRecord | null;
  documents: ParqDocument[];
}

export type ClearanceApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface MedicalClearance {
  id?: string;
  /** Column is `parq_form_id`; the route returns the row with SELECT *. */
  parq_form_id?: string;
  doctor_name: string;
  hospital: string;
  clearance_date: string;
  certificate_url?: string;
  doctor_contact?: string;
  expiry_date?: string;
  approval_status: ClearanceApprovalStatus;
}

export interface ConsentCheckboxes {
  info_true: boolean;
  understands_risk: boolean;
  will_inform_changes: boolean;
  understands_incorrect_info_risk: boolean;
  voluntary_participation: boolean;
  consents_emergency_care: boolean;
  agrees_data_storage: boolean;
}

export interface ConsentRecord {
  id?: string;
  /** Column is `parq_form_id`; the route returns the row with SELECT *. */
  parq_form_id?: string;
  consent_checkboxes: ConsentCheckboxes;
  client_signature: string;
  trainer_signature: string;
  location?: string;
  pdf_url?: string;
  created_at?: string;
}

export type ParqDocumentType = 'medical_report' | 'medical_certificate' | 'other';

export interface ParqDocument {
  id: string;
  /** Column is `parq_form_id`; the route returns the row with SELECT *. */
  parq_form_id?: string;
  doc_type: ParqDocumentType;
  file_url: string;
  file_name?: string;
  /** Column is `created_at`; there is no `uploaded_at`. */
  created_at?: string;
}

export interface ParqGateStatus {
  workout_gate_status: WorkoutGateStatus;
  risk_level: ParqRiskLevel;
}

// ─────────────────── Personal Training Informed Consent ────────────────
// Types matching the /api/pt-os/informed-consent/* contract exactly.

export type InformedConsentStatus =
  | 'draft' | 'pending_client_signature' | 'pending_trainer_signature'
  | 'completed' | 'revoked' | 'expired' | 'archived';

// Fixed 10 keys — Section 4 (client responsibilities), Section 6
// (confidentiality), Section 7 (voluntary participation), Section 8
// (final declaration). All must be true before a signature can be captured.
export interface InformedConsentAcknowledgements {
  understands_risk?: boolean;
  accurate_medical_history?: boolean;
  will_inform_pain?: boolean;
  will_stop_if_dizzy?: boolean;
  will_stop_if_chest_pain?: boolean;
  will_communicate_changes?: boolean;
  will_follow_instructions?: boolean;
  understands_confidentiality?: boolean;
  voluntary_participation?: boolean;
  final_declaration?: boolean;
}

export interface InformedConsent {
  id: string;
  client_id: string;
  trainer_id?: string | null;
  version: number;
  previous_version_id?: string | null;
  status: InformedConsentStatus;
  full_name: string;
  gender?: string | null;
  dob?: string | null;
  mobile?: string | null;
  email?: string | null;
  emergency_contact?: string | null;
  emergency_phone?: string | null;
  address?: string | null;
  occupation?: string | null;
  acknowledgements: InformedConsentAcknowledgements;
  physician_advised_against?: boolean | null;
  physician_name?: string | null;
  hospital?: string | null;
  medical_condition?: string | null;
  medical_clearance_file_url?: string | null;
  exercise_consent_text?: string | null;
  exercise_consent_checked?: boolean;
  exercise_consent_date?: string | null;
  exercise_consent_signature?: string | null;
  exercise_consent_signed_at?: string | null;
  client_signature?: string | null;
  trainer_signature?: string | null;
  witness_signature?: string | null;
  witness_name?: string | null;
  client_signed_at?: string | null;
  trainer_signed_at?: string | null;
  witness_signed_at?: string | null;
  ip_address?: string | null;
  device?: string | null;
  browser?: string | null;
  pdf_url?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface InformedConsentActivity {
  id: string;
  user_id?: string;
  user_name?: string;
  action: string;
  new_data?: unknown;
  ip_address?: string;
  created_at: string;
}

// ─────────────────────────────── Workout Log ────────────────────────────
// Types matching the /api/pt-os/workout-log/* contract exactly. is_pr_* and
// summary fields are always server-computed — never sent by the client.

/** Distance unit for a logged cardio actual — stored with the value, never converted on read. */
export type WorkoutDistanceUnit = 'm' | 'km' | 'mile';
/** Speed unit for a logged cardio actual. */
export type WorkoutSpeedUnit = 'kmh' | 'mph';

export interface WorkoutSet {
  id: string;
  session_exercise_id: string;
  set_number: number;
  weight_kg?: number | null;
  reps?: number | null;
  rpe?: number | null;
  rir?: number | null;
  tempo?: string | null;
  rest_seconds?: number | null;
  /** Cardio actuals — all NULL for strength sets (mirrors cardio_performances). */
  duration_seconds?: number | null;
  distance?: number | null;
  distance_unit?: WorkoutDistanceUnit | null;
  average_speed?: number | null;
  speed_unit?: WorkoutSpeedUnit | null;
  calories_burned?: number | null;
  average_heart_rate?: number | null;
  cadence?: number | null;
  steps_completed?: number | null;
  floors_completed?: number | null;
  rounds_completed?: number | null;
  completed: boolean;
  /** Warm-ups are recorded but excluded from volume, PRs and muscle sets. */
  set_type?: 'warmup' | 'working' | 'dropset' | 'amrap' | null;
  notes?: string | null;
  is_pr_weight: boolean;
  is_pr_reps: boolean;
  is_pr_volume: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkoutSessionExercise {
  id: string;
  session_id: string;
  exercise_id?: string | null;
  exercise_name: string;
  sort_order: number;
  notes?: string | null;
  /** Which fields this exercise can be logged AS. NULL for ad-hoc rows whose
   *  library exercise went away — the logger falls back to strength fields. */
  exercise_type?: string | null;
  prescription_mode_primary?: string | null;
  prescription_mode_allowed?: string[] | null;
  created_at: string;
  sets: WorkoutSet[];
}

export interface WorkoutSessionSummary {
  total_sets: number;
  total_reps: number;
  total_volume: number;
  exercises_completed: number;
  exercises_total: number;
  avg_rpe: number | null;
  /** Every set laid out, done or not — the denominator for completion. */
  planned_sets: number;
  /** null when nothing was planned: a freestyle session is not 0% complete. */
  completion_pct: number | null;
  /** Sets that beat a previous best. Counted per SET, not per exercise. */
  prs: number;
}

/** One client on a trainer's roster for a given day. */
export interface TodayClient {
  /** Null for a client on today's list who has no programme assigned. */
  assignment_id: string | null;
  client_id: string;
  client_name: string;
  client_photo: string | null;
  plan_id: string | null;
  plan_name: string | null;
  progress_pct: number | null;
  planned_exercises: number;
  /**
   * Wall-clock 'HH:MM', or null when nobody has said when.
   *
   * A booked slot carries a real appointment time and an enrolment carries the
   * hour the client usually arrives; a programme names a weekday and never an
   * hour. The roster is ordered by this server-side.
   */
  start_time: string | null;
  /** Why this client is on today's list — the server's answer, not a guess. */
  source: 'booked' | 'programme' | 'enrolled';
  /** The programme prescribes nothing for this weekday — an answer, not a gap.
   *  Only ever true for a `programme` row: a booked client with no plan also
   *  has zero planned exercises and is emphatically not resting. */
  is_rest_day: boolean;
  session_id: string | null;
  session_status: WorkoutSessionStatus | null;
  /** Exercises in the whole programme, any day. 0 is a programme with nothing
   *  written yet — not a rest day. Null with no programme. */
  plan_exercise_total?: number | null;
  /** Week of the block since it started, NOT held to its length, beside that
   *  length: week 7 of 4 is a programme that ran past its end. */
  programme_week?: number | null;
  duration_weeks?: number | null;
}

export interface TodayRoster {
  date: string;
  day_of_week: string;
  clients: TodayClient[];
}

/**
 * 'abandoned' is an empty log left open on an earlier day, closed by the
 * server's sweep (migration 220). It is kept, and counted nowhere.
 */
/**
 * 'voided' is a finished workout the studio retired (migration 295): the row
 * and its sets stay for the audit trail but stop counting as work.
 */
export type WorkoutSessionStatus = 'in_progress' | 'completed' | 'abandoned' | 'voided';

/** The trainer's decision on a member's submitted workout. */
export type WorkoutReviewStatus = 'pending' | 'approved' | 'changes_requested';

export interface WorkoutSession {
  id: string;
  client_id: string;
  trainer_id?: string | null;
  workout_assignment_id?: string | null;
  session_date: string;
  program_name?: string | null;
  workout_day?: string | null;
  notes?: string | null;
  duration_minutes?: number | null;
  status: WorkoutSessionStatus;
  /** 'member' for a workout the client did on their own (migration 283). */
  source?: 'studio' | 'member';
  started_at?: string | null;
  submitted_at?: string | null;
  /** The member submitted this and the trainer has not decided yet. */
  review_status?: WorkoutReviewStatus;
  review_feedback?: string | null;
  reviewed_at?: string | null;
  /** The plan day the member was shown when they started, kept as a snapshot. */
  prescribed?: unknown | null;
  created_at: string;
  updated_at: string;
  exercise_count?: number;
  completed_set_count?: number;
  /** Completed set volume (kg × reps) for this session, when the list query
   *  supplies it. */
  volume?: number;
}

/**
 * The LIVE programme day behind a session.
 *
 * `planned` is what the member was prescribed (a snapshot on a member
 * session); this is what the plan says now, with the row ids the plan API
 * needs to edit it. It never contains the member's session exercises or sets.
 */
export interface WorkoutSessionProgramme {
  plan_id: string;
  plan_name: string;
  assignment_id: string;
  /** 1 = Monday … 7 = Sunday. */
  day_of_week: number;
  week: number;
  duration_weeks?: number | null;
  progression_type?: ProgressionType;
  source?: 'derived' | 'override';
  /** False for a shared platform template, which every studio can read and none can edit. */
  editable: boolean;
  exercises: WorkoutPlannedExercise[];
}

export interface WorkoutSessionDetail extends WorkoutSession {
  exercises: WorkoutSessionExercise[];
  summary: WorkoutSessionSummary;
  planned: WorkoutPlanned | null;
  /** Absent on an older server or a freestyle session with no assignment. */
  programme?: WorkoutSessionProgramme | null;
}

/**
 * A trainer's own workout (GET /api/pt-os/my-workout-log/sessions/:id).
 *
 * Same canonical workout_sessions row as a client log, but with no client:
 * owner_user_id names the trainer, client_id is NULL and source is 'personal'.
 */
export interface PersonalWorkoutSession {
  id: string;
  owner_user_id: string;
  trainer_id?: string | null;
  session_date: string;
  program_name?: string | null;
  workout_day?: string | null;
  notes?: string | null;
  duration_minutes?: number | null;
  status: WorkoutSessionStatus;
  source: 'personal';
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
  exercise_count?: number;
  completed_set_count?: number;
  volume?: number;
}

export interface PersonalWorkoutSessionDetail extends PersonalWorkoutSession {
  exercises: WorkoutSessionExercise[];
  summary: WorkoutSessionSummary;
}

/** One submitted member workout waiting for the trainer's review. */
export interface WorkoutPendingReview {
  id: string;
  client_id: string;
  client_name: string;
  session_date: string;
  submitted_at: string | null;
  program_name: string | null;
  workout_day: string | null;
  duration_minutes: number | null;
  exercise_count: number;
  set_count: number;
  volume: number;
}

export type WorkoutReviewDecision = 'approved' | 'changes_requested';

export interface WorkoutProgressPoint {
  session_date: string;
  /** Strength shape. Absent on a cardio-only session. */
  best_weight?: number;
  best_reps?: number;
  est_1rm?: number | null;
  volume?: number;
  /** Cardio shape: the longest effort and the longest distance, in metres. */
  best_duration_seconds?: number;
  best_distance_m?: number;
}

export interface WorkoutVolumePoint {
  period: string;
  volume: number;
  session_count: number;
}

// ── Training analytics ─────────────────────────────────────────────
//
// Everything below is MEASURED from the log or is a range the studio stored.
// Nothing here is modelled or scored: there is no fatigue index and no
// recovery percentage, because neither has a measurement behind it. Recovery
// is `days_since`, which is a fact.

export interface AdherenceWeek {
  week_start: string;
  planned: number;
  /** Capped at `planned` — a bonus session cannot fill another week's hole. */
  completed: number;
  /** Sessions beyond the weekly target. Reported, but never counted as adherence. */
  extra: number;
}

export interface WorkoutAdherence {
  planned: number;
  completed: number;
  /** null when there is no active programme — nothing to be adherent to. */
  pct: number | null;
  weeks: AdherenceWeek[];
}

/** Weekly sets for one muscle, against the studio's range for it. */
export interface MuscleWeek {
  target_muscle: string;
  sets: number;
  last_trained: string | null;
  /** Days since this muscle was last worked. Not a recovery score. */
  days_since: number | null;
  mev_sets: number | null;
  mrv_sets: number | null;
  /** null when the studio has set no range — not a default "fine". */
  status: 'below' | 'within' | 'above' | null;
}

export interface WorkoutPr {
  session_date: string;
  exercise_name: string;
  weight_kg: number | null;
  reps: number | null;
  /** One set can break several records at once; that is still one moment. */
  kinds: Array<'weight' | 'reps' | 'volume'>;
}

export interface WorkoutThisWeek {
  week_start: string | null;
  /** Prescribed days that have passed with nothing logged. */
  missed: number[];
  /** Prescribed days still ahead — deliberately not counted as missed. */
  remaining: number[];
}

export interface TrainingAnalytics {
  as_of: string;
  weeks: number;
  plan: { id: string; name: string; duration_weeks: number } | null;
  adherence: WorkoutAdherence;
  this_week: WorkoutThisWeek | null;
  prs: WorkoutPr[];
  muscles: MuscleWeek[];
  /** Sets whose exercise has no muscle recorded. Shown, never silently dropped. */
  unattributed_sets: number;
}

export interface MuscleLandmark {
  target_muscle: string;
  mev_sets: number | null;
  mrv_sets: number | null;
  /** true when this studio has replaced the shared default. */
  is_custom: boolean;
}

export interface WorkoutPreviousExercise {
  session_date: string;
  sets: WorkoutSet[];
}

export interface WorkoutPlannedExercise {
  /** The plan row this prescription came from; absent on a member session's
   *  prescription snapshot, which has no row of its own. */
  row_id?: string;
  exercise_id: string | null;
  name: string;
  sets: number;
  reps: number;
  rest_seconds: number | null;
  sort_order?: number;
  notes?: string | null;

  // The prescription for the week the client is actually in, already resolved
  // by the server. Week 1's numbers plus the plan's rule, or a hand-written
  // override for this week — the trainer on the floor is handed the answer,
  // not the inputs.
  target_weight?: number | null;
  tempo?: string | null;
  rpe?: number | null;
  /** Reps in reserve as the coach wrote it; `rpe` is the 1-10 equivalent. */
  rir?: number | null;
  warmup_sets?: number | null;
  superset_group?: string | null;
  config?: Record<string, unknown> | null;
  /** Which week these numbers describe. */
  week_number?: number;
  /** The library's tracking mode; `config.tracking_mode` may override it. */
  prescription_mode_primary?: string | null;
}

export interface WorkoutPlanned {
  /** Absent on a member session's prescription snapshot. */
  plan_id?: string;
  /** The plan weekday this prescription belongs to, 1 = Monday. */
  day_of_week: number;
  plan_name: string;
  exercises: WorkoutPlannedExercise[];
  /** Which week of the programme this session falls in, from its start date. */
  week?: number;
  duration_weeks?: number;
  progression_type?: ProgressionType;
  /**
   * 'derived' = week 1 plus the rule; 'override' = the trainer wrote this week
   * by hand; 'snapshot' = what the member was shown when they started.
   * Worth surfacing: a derived number is a suggestion the rule produced, a
   * written one is an instruction.
   */
  source?: 'derived' | 'override' | 'snapshot';
}

// ── Diet Plans ──────────────────────────────────────────────────────
export interface Meal {
  id: string;
  name: string;
  description?: string | null;
  meal_type: 'breakfast' | 'lunch' | 'snacks' | 'dinner' | 'pre_workout' | 'post_workout';
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  serving_size?: string | null;
  image_url?: string | null;
  is_active: boolean;
}

/** One row of the studio's food reference catalog. */
export interface FoodRef {
  id: string;
  organization_id: string | null;
  name: string;
  category: string | null;
  source: string;
  serving_unit: string;
  /** Grams per one serving unit; macros are quoted for this much. */
  serving_grams: number;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  fiber_g: number | null;
}

export interface DietTemplateMeal {
  id: string;
  meal_id: string;
  name: string;
  meal_type: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  day_of_week: number | null;
  sort_order: number;
}

export interface DietTemplate {
  id: string;
  name: string;
  description?: string | null;
  goal: string;
  daily_calories: number;
  daily_protein_g: number | null;
  daily_carbs_g: number | null;
  daily_fats_g: number | null;
  is_active: boolean;
  meal_count: number;
  meals: DietTemplateMeal[];
}

export type PtSessionStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';

export interface PtSession {
  id: string;
  client_id: string;
  client_name?: string | null;
  client_mobile?: string | null;
  trainer_id?: string | null;
  title?: string | null;
  session_date: string;
  start_time?: string | null;
  end_time?: string | null;
  duration_minutes?: number | null;
  session_type?: string | null;
  status: PtSessionStatus;
  notes?: string | null;
  recurrence_id?: string | null;
}

export interface PtLead {
  id: string;
  name: string;
  mobile?: string | null;
  email?: string | null;
  source: string;
  status: 'new' | 'contacted' | 'trial_scheduled' | 'converted' | 'lost';
  interested_package?: string | null;
  trainer_id?: string | null;
  trainer_name?: string | null;
  follow_up_date?: string | null;
  notes?: string | null;
  converted_client_id?: string | null;
  converted_at?: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * A row from a studio's own business-write audit trail (GET
 * /api/pt-os/activity-log) — client/payment/commission writes made by the
 * studio's own staff. Unlike the platform Audit Centre's AuditEntry, this is
 * always scoped to one organization, so there is no organization_id/name to
 * carry.
 */
export interface ActivityLogEntry {
  id: string | number;
  user_id: string | null;
  user_name: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  old_data?: unknown;
  new_data?: unknown;
  created_at: string;
}

export interface ClientBirthday {
  id: string;
  name: string;
  mobile?: string | null;
  email?: string | null;
  photo_url?: string | null;
  dob: string;
  status: string;
  trainer_id?: string | null;
  trainer_name?: string | null;
  days_until_birthday: number;
  turning_age: number;
  is_today: boolean;
}

export interface DietAssignment {
  id: string;
  diet_template_id: string;
  client_id: string;
  trainer_id?: string | null;
  start_date: string;
  end_date?: string | null;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  notes?: string | null;
  template_name: string;
  template_goal: string;
  daily_calories: number;
  daily_protein_g: number | null;
  daily_carbs_g: number | null;
  daily_fats_g: number | null;
}

export interface NutritionLog {
  client_id: string;
  log_date: string;
  calories_consumed: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  water_glasses: number | null;
  notes?: string | null;
}

// ── Exercise Library ───────────────────────────────────────────────
// One shape for an exercise, everywhere. The fields below the divider are
// served by /api/exercises; the legacy /api/workouts/exercises reader returns
// only the ones above it, which is why they are optional rather than split
// across two interfaces that would drift.

export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type ExerciseVisibility = 'public' | 'organization' | 'private';
export type MuscleRole = 'primary' | 'secondary' | 'stabilizer' | 'stretched';

export interface ExerciseMuscleLink {
  slug: string;
  name: string;
  body_region: string;
  role: MuscleRole;
}

export interface ExerciseRelation {
  id: string;
  name: string;
  slug: string;
  difficulty: string;
  relation_type: 'progression' | 'regression' | 'alternative';
}

export interface LibraryExercise {
  id: string;
  name: string;
  description?: string | null;
  muscle_group: string;
  /** Editorial body group (migration 299); falls back to muscle_group. */
  body_group?: string | null;
  body_part: string | null;
  target_muscle: string | null;
  secondary_muscles: string | null;
  equipment: string | null;
  difficulty: string;
  instructions: string | null;
  /** Demo media, rendered by the detail drawer and the member's workout. */
  video_url?: string | null;
  image_url?: string | null;
  gif_url: string | null;
  exercise_type: string | null;
  force: string | null;
  mechanic: string | null;
  sets_default: number | null;
  reps_default: number | null;
  rest_seconds: number | null;
  source_id: string | null;

  // ── served by /api/exercises ────────────────────────────────────
  slug?: string;
  primary_muscle?: string | null;
  primary_muscle_slug?: string | null;
  body_region?: string | null;
  equipment_name?: string | null;
  equipment_slug?: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  movement_pattern?: string | null;
  plane_of_motion?: string | null;
  /** Leg master taxonomy (migration 297); null on legacy rows. */
  family?: string | null;
  training_type?: string | null;
  laterality?: 'bilateral' | 'unilateral' | null;
  verification_status?: 'verified' | 'needs_review' | 'duplicate_review' | null;
  equipment_alternatives?: string[];

  coaching_cues?: string[];
  common_mistakes?: string[];
  safety_tips?: string[];
  contraindications?: string[];
  breathing_tips?: string | null;
  tempo_recommendation?: string | null;
  progression_notes?: string | null;
  recommended_reps?: string | null;
  recommended_sets?: string | null;
  beginner_notes?: string | null;
  advanced_notes?: string | null;
  trainer_notes?: string | null;

  tags?: string[];
  search_keywords?: string | null;
  visibility?: ExerciseVisibility;
  is_custom?: boolean;
  archived_at?: string | null;
  deleted_at?: string | null;
  version?: number;
  prescription_mode_primary?: string | null;
  prescription_mode_allowed?: string[];

  primary_muscle_id?: string | null;
  equipment_id?: string | null;
  category_id?: string | null;
  organization_id?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;

  is_favorite?: boolean;
  can_edit?: boolean;
  use_count?: number;
  used_at?: string;

  /** Served by the list and detail endpoints; the card prefers this map. */
  muscles?: ExerciseMuscleLink[];
  progressions?: ExerciseRelation[];
  regressions?: ExerciseRelation[];
  alternatives?: ExerciseRelation[];
}

export interface ExerciseFacet {
  /** Present on lookup-backed facets (muscles, equipment, categories). */
  id?: string;
  slug: string;
  name: string;
  count?: number;
  body_region?: string;
  is_gym_only?: boolean;
}

export interface ExerciseMeta {
  muscles: ExerciseFacet[];
  muscles_by_region: Record<string, ExerciseFacet[]>;
  equipment: ExerciseFacet[];
  categories: ExerciseFacet[];
  difficulties: ExerciseFacet[];
  movement_patterns: ExerciseFacet[];
  families: ExerciseFacet[];
  training_types: ExerciseFacet[];
  verification_statuses: ExerciseFacet[];
  body_groups: ExerciseFacet[];
  mechanics: ExerciseFacet[];
  forces: ExerciseFacet[];
  total: number;
  custom_total: number;
  /**
   * Complete lookups for the editor's dropdowns. The facet lists above only
   * contain values some exercise already uses, which is right for filtering
   * and wrong for authoring.
   */
  all_muscles: ExerciseFacet[];
  all_equipment: ExerciseFacet[];
  all_categories: ExerciseFacet[];
}

export interface ExerciseListResult {
  exercises: LibraryExercise[];
  total: number;
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface ExerciseVersion {
  id: string;
  version: number;
  snapshot: Record<string, unknown>;
  change_summary: string | null;
  created_at: string;
  changed_by_name: string | null;
}

// ── Workout Plans (templates) ──────────────────────────────────────
export interface WorkoutPlanExercise {
  id: string;
  exercise_id: string | null;
  /** 1 for the authored week; higher only for a hand-written override. */
  week_number?: number;
  name: string;
  muscle_group?: string | null;
  sets: number;
  reps: number;
  rest_seconds: number;
  day_of_week: number;
  sort_order: number;
  notes?: string | null;

  // ── Programming parameters (migration 136) ──────────────────────────────
  // All optional: rows written before the migration have NULL in every one of
  // them, and a plan authored through the older whole-plan PUT still may.
  /** Prescribed load. Unit is a studio display preference, not stored here. */
  target_weight?: number | null;
  /** Four-figure tempo, e.g. "3-1-2-0". "X" means explosive. */
  tempo?: string | null;
  /** Target intensity on the 1-10 RPE scale; `rir` keeps the coach's scale. */
  rpe?: number | null;
  /** Reps in reserve as the coach wrote it; `rpe` stays the 1-10 equivalent. */
  rir?: number | null;
  /** Count of warm-up sets before the working sets. */
  warmup_sets?: number | null;
  /** Exercises sharing a value are performed together: superset, giant set, circuit. */
  superset_group?: string | null;
  /** True when the week resolved for a powerlifting block is a deload. */
  is_deload?: boolean;
  /**
   * Named swaps for this movement, as written. The AI save path stores
   * `{ name, exercise_id }` once the name resolves, so a surface can open the
   * library row directly; trainer-entered lists may still be plain strings.
   */
  alternatives?: Array<string | { name: string; exercise_id?: string; reason?: string }> | null;
  /** Coaching cues for this movement, as written. */
  cues?: string[] | null;
  /**
   * Per-method parameters that would otherwise each need a column: drop sets,
   * AMRAP/EMOM caps, timed sets, pause reps, voice notes. Deliberately loose —
   * the point is that a new set type ships without a migration.
   */
  config?: Record<string, unknown> | null;

  // Demo media, joined from the exercise library so a card can show it without
  // a second request.
  video_url?: string | null;
  gif_url?: string | null;

  /**
   * How the library measures this exercise (load × reps, hold, carry, cardio …),
   * joined from `exercises`. The builder shows the fields that mode needs; a
   * row can override it via `config.tracking_mode`. See lib/training-tracking.
   */
  exercise_type?: string | null;
  prescription_mode_primary?: string | null;
  prescription_mode_allowed?: string[] | null;

  /**
   * Library movement pattern and compound/isolation tag, joined the same way.
   * The builder's auto-sequence orders by them; rows from an exercise with
   * neither still sort (they fall in with the accessories).
   */
  movement_pattern?: string | null;
  mechanic?: string | null;
}

/** Fields the builder may write on a planned exercise. */
export type WorkoutExerciseInput = Partial<
  Pick<WorkoutPlanExercise,
    'exercise_id' | 'day_of_week' | 'sort_order' | 'sets' | 'reps' | 'rest_seconds' |
    'notes' | 'target_weight' | 'tempo' | 'rpe' | 'rir' | 'warmup_sets' | 'superset_group' |
    'alternatives' | 'cues' | 'config'>
>;

/** How a programme's numbers move from one week to the next. */
export type ProgressionType = 'none' | 'weight' | 'reps' | 'rpe' | 'block';

/** Where the rule lands for one exercise: week 1 versus the final week. */
export interface ProgressionPreview {
  id: string;
  first: { week: number; target_weight: number | null; reps: number | null; rpe: number | null };
  last: { week: number; target_weight: number | null; reps: number | null; rpe: number | null };
}

/** One archived state of a plan. Read-only history, never assignable. */
export interface WorkoutPlanVersion {
  id: string;
  version: number;
  created_at: string;
  created_by_name?: string | null;
  duration_weeks: number;
  progression_type: ProgressionType;
  progression_amount: number | null;
  progression_every_weeks: number;
  exercise_count: number;
}

/** One client's enrolment on a plan, as the plans list returns it. */
export interface WorkoutPlanAssignment {
  client_id: string;
  client_name: string;
  /** That client's own progress through the plan, 0-100. */
  progress_pct: number;
  /** ISO date the client started, used to work out which week they are in. */
  start_date: string | null;
  /** The CLIENT's status. An expired client's programme is shown but kept
   *  out of the studio's numbers. */
  client_status?: string | null;
  /** The assignment's own end, when it has one. */
  end_date?: string | null;
}

export interface WorkoutPlan {
  id: string;
  name: string;
  description?: string | null;
  goal: string;
  difficulty: string;
  duration_weeks: number;
  sessions_per_week: number;
  is_template: boolean;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  exercise_count: number;
  /**
   * How far along the plan is, 0-100.
   *
   * Scoped to one client (`?client_id=`), this is that client's own figure.
   * Studio-wide it is the mean across `assignments` — it used to be the
   * literal 0 the SQL emitted when no client was named, which is why every
   * card on the plans screen read "0% complete".
   */
  progress: number;
  /**
   * The clients actually running this plan.
   *
   * Filtered server-side to the caller's studio, and for a trainer to their
   * own clients — so `length` is "assigned clients you can see", not a
   * studio-wide count. Empty for a plan nobody has been assigned.
   */
  assignments: WorkoutPlanAssignment[];
  exercises: WorkoutPlanExercise[];

  // ── Weeks and progression (migration 137) ───────────────────────────────
  /** 'none' repeats the week unchanged — the behaviour before weeks existed. */
  progression_type?: ProgressionType;
  progression_amount?: number | null;
  progression_every_weeks?: number;
  /** Which week the returned exercises describe. 1 unless ?week= was passed. */
  week?: number;
  /** 'base' = the stored week 1, 'derived' = an earlier week + rule, 'override' = this week was edited. */
  week_source?: 'base' | 'derived' | 'override';
  /**
   * The week these numbers are built from — week 1, or the latest earlier week
   * the trainer edited. Equal to `week` when this week is itself an edit.
   */
  anchor_week?: number;
  /** Weeks that have been edited, so the builder can mark them. Never includes 1. */
  override_weeks?: number[];
  /** null when there is no rule to preview. */
  progression_preview?: ProgressionPreview[] | null;
  version?: number;
  parent_plan_id?: string | null;

  // ── Session protocols (migration 258) ───────────────────────────────────
  // JSONB as written by the generator or the trainer: an array of lines or a
  // structured object. Absent when the programme records none.
  warmup_protocol?: unknown;
  mobility_protocol?: unknown;
  cooldown_protocol?: unknown;

  // ── Periodisation (migration 260) ───────────────────────────────────────
  /** NULL for legacy/linear plans; powerlifting_block when weeks came from the block engine. */
  periodization_model?: 'linear' | 'powerlifting_block' | null;
  split_name?: string | null;
  /** Week labels for a block: [{week, phase, label, is_deload}]. */
  block_phases?: BlockPhase[] | null;
  /** Opt-in deload cadence for a linear plan. NULL means no automatic deload. */
  deload_every_weeks?: number | null;
  deload_intensity_pct?: number | null;
  /** The phase label for the week this response describes, when it is a block. */
  phase?: BlockPhase | null;
}

/** One week's label inside a powerlifting block. */
export interface BlockPhase {
  week: number;
  phase: 'base' | 'strength' | 'intensification' | 'peaking' | 'taper';
  label: string;
  is_deload: boolean;
  week_in_phase?: number;
  phase_weeks?: number;
}

export interface WorkoutAssignment {
  id: string;
  workout_plan_id: string;
  client_id: string;
  trainer_id?: string | null;
  start_date: string;
  end_date?: string | null;
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  progress_pct: number;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  plan_name: string;
  plan_goal: string;
  duration_weeks: number;
  sessions_per_week: number;
  /**
   * Which week of the programme this client is on today.
   *
   * Computed by the server with the same function the session engine uses, so
   * a screen that asks the plan for `?week=` passes this number rather than
   * working it out again from `start_date` — two implementations of "what week
   * is this client on" eventually disagree, and the trainer then edits a
   * different week than the member is training.
   */
  current_week?: number | null;
}

export interface WorkoutAssignmentDetail extends WorkoutAssignment {
  exercises: WorkoutPlanExercise[];
}

// ── Global search ────────────────────────────────────────────────────────────
// One shape for every searchable entity. The generic fields (title, subtitle,
// meta, href, badges) are what the dropdown renders for ANY type, so a new
// backend provider needs no frontend change to become searchable. `fields` is
// the escape hatch for a renderer that wants richer, type-specific detail —
// today only the client card uses it.

export type SearchBadgeTone = 'positive' | 'neutral' | 'muted' | 'warning';

export interface SearchBadge {
  label: string;
  tone: SearchBadgeTone;
}

export interface SearchItem {
  id: string;
  /** Entity type, e.g. 'client'. Drives which renderer the dropdown picks. */
  type: string;
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  /** Where clicking the result goes. */
  href: string;
  avatar_url?: string | null;
  badges?: SearchBadge[];
  fields?: Record<string, unknown>;
}

export interface SearchGroup {
  /** Stable machine name, e.g. 'clients' | 'archived_clients'. */
  type: string;
  /** Human heading rendered above the group. */
  label: string;
  total: number;
  items: SearchItem[];
}

export interface SearchResponse {
  query: string;
  /** Server-ordered: the order groups arrive in is the order they render. */
  groups: SearchGroup[];
  took_ms: number;
}


// ── Subscription self-checkout types ─────────────────────────────────────────
//
// Amounts here are INTEGER whole rupees (matching subscription_plans.price_inr
// and subscription_payments.amount_inr), NOT the NUMERIC strings the member
// payment types carry. UPI cannot move paise reliably, and the whole billing
// chain is integer — so these are numbers, and arithmetic on them is safe.

export type SubCheckoutStatus =
  | 'AWAITING_PAYMENT' | 'AWAITING_VERIFICATION'
  | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';

export type SubCheckoutRequest = {
  id: string;
  organization_id: string;
  request_no: string;
  plan_code: string;
  plan_name?: string | null;
  duration_months?: number | null;
  list_price_inr: number;
  discount_inr: number;
  amount_inr: number;
  coupon_code: string | null;
  /** 'activation' for a brand-new subscription; 'upgrade'/'renewal' when an
      already-active studio priced this through checkout — amount_inr already
      has proration_credit_inr netted out in that case. */
  direction: 'activation' | 'renewal' | 'upgrade';
  proration_credit_inr: number;
  previous_plan_code: string | null;
  upi_id: string;
  merchant_name: string;
  status: SubCheckoutStatus;
  expires_at: string;
  utr: string | null;
  screenshot_url: string | null;
  payer_note: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  rejected_reason: UpiRejectReason | null;
  rejected_note: string | null;
  payment_id: string | null;
  created_at: string;
  updated_at: string;
};

export type SubCheckoutQueueRow = SubCheckoutRequest & {
  organization_name: string;
  organization_slug: string;
  subscription_status: string | null;
  current_period_end: string | null;
};

export type SubCheckoutStats = {
  awaiting_count: number;
  awaiting_amount_inr: number;
  unpaid_count: number;
  approved_today: number;
  approved_today_amount_inr: number;
  collected_inr: number;
};

export type PlatformPaymentSettings = {
  upi_id: string;
  merchant_name: string;
  instructions: string | null;
  is_enabled: boolean;
  request_ttl_minutes: number;
  created_at: string;
  updated_at: string;
};

export type PlatformPaymentSettingsInput = {
  upi_id: string;
  merchant_name: string;
  instructions?: string | null;
  is_enabled?: boolean;
  request_ttl_minutes?: number;
};

// ── Manual UTR payment types ──────────────────────────────────────────────────

export type UpiOrderStatus =
  | 'CREATED' | 'PAYMENT_PENDING' | 'VERIFICATION_PENDING'
  | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';

export type UpiSubmissionStatus =
  'VERIFICATION_PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type UpiRejectReason =
  | 'DUPLICATE_UTR' | 'WRONG_UTR' | 'PAYMENT_NOT_RECEIVED'
  | 'AMOUNT_MISMATCH' | 'FAKE_SCREENSHOT' | 'OTHER';

export type UpiSettings = {
  id: string;
  organization_id: string;
  upi_id: string;
  merchant_name: string;
  gst_percent: string;
  gst_number: string | null;
  is_enabled: boolean;
  instructions: string | null;
  order_ttl_minutes: number;
  created_at: string;
  updated_at: string;
};

export type UpiSettingsInput = {
  upi_id: string;
  merchant_name: string;
  gst_percent?: number;
  gst_number?: string | null;
  is_enabled?: boolean;
  instructions?: string | null;
  order_ttl_minutes?: number;
};

export type UpiCreateOrderInput = {
  client_id?: string | null;
  plan_id?: string | null;
  plan_name: string;
  duration_months: number;
  base_amount: number;
  notes?: string | null;
};

export type UpiSubmitUtrInput = {
  utr: string;
  screenshot_url?: string | null;
  screenshot_mime?: string | null;
  notes?: string | null;
};

/**
 * Amounts arrive as strings because they are Postgres NUMERIC — node-postgres
 * does not parse them into JS numbers, and it is right not to: a float cannot
 * hold every 2-decimal rupee value exactly. Format them, do not arithmetic
 * them.
 */
/**
 * What an order pays for. `membership` buys a plan and extends the membership
 * window; `balance` pays down what the member already owes and buys no time,
 * so it carries duration_months 0 and its activation has no window;
 * `renewal` is a new term the trainer offered this client at a price they
 * chose — it extends the window and leaves any older balance owed.
 */
export type UpiOrderKind = 'membership' | 'balance' | 'renewal';

/** A trainer's renewal offer to one client (POST /api/payments/upi/renewal-offers). */
export type RenewalOfferInput = {
  client_id: string;
  duration_months: number;
  /** Price before GST; the studio's GST setting is added on top. */
  amount: number;
  package_name?: string | null;
  note?: string | null;
  /** How long the member has to pay it: 1–30 days, default 7. */
  valid_days?: number | null;
};

/** Where a member's plan stands (GET /api/me/renewal). */
export type MeRenewalPhase = 'active' | 'ending' | 'expired' | 'none';

export type MeRenewal = {
  plan: {
    package_name: string | null;
    start_date: string | null;
    end_date: string | null;
    duration_months: number | null;
    price: number | null;
    balance: number;
    /** Negative once the plan has ended; null with no end date on record. */
    days_left: number | null;
    phase: MeRenewalPhase;
  };
  /** The trainer's live offer, or null. */
  offer: {
    id: string;
    order_no: string;
    status: UpiOrderStatus;
    package_name: string;
    duration_months: number;
    base_amount: number;
    gst_percent: number;
    gst_amount: number;
    total_amount: number;
    note: string | null;
    expires_at: string;
    created_at: string;
    /** The dates paying it would buy — extended from the current end if it has not passed. */
    window: { activated_from: string; activated_to: string };
  } | null;
  /** A renewal request the trainer has not opened yet. */
  requested_at: string | null;
};

/** Whether the member's pause or deletion request is still waiting for the trainer. */
export type MeRequestState = { requested_at: string | null };

export type MePauseInput = {
  start_date: string;
  end_date?: string | null;
  reason?: string | null;
};

export type UpiOrder = {
  id: string;
  kind: UpiOrderKind;
  organization_id: string;
  order_no: string;
  client_id: string;
  client_name?: string;
  plan_id: string | null;
  plan_name: string;
  duration_months: number;
  base_amount: string;
  gst_percent: string;
  gst_amount: string;
  total_amount: string;
  upi_id: string;
  merchant_name: string;
  status: UpiOrderStatus;
  expires_at: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type UpiAppIntent = { key: string; label: string; url: string };

export type UpiPaymentView = {
  intent_url: string;
  app_intents: UpiAppIntent[];
  qr_data_url: string;
};

export type UpiSubmission = {
  id: string;
  utr: string;
  screenshot_url: string | null;
  notes: string | null;
  status: UpiSubmissionStatus;
  submitted_at: string;
  verified_at: string | null;
  rejected_reason: UpiRejectReason | null;
  rejected_note: string | null;
};

export type UpiActivation = {
  receipt_no: string;
  amount: string;
  utr: string;
  /** null for a balance payment, which activates no window. */
  activated_from: string | null;
  activated_to: string | null;
  approved_at: string;
};

export type UpiOrderDetail = {
  order: UpiOrder & { client_name: string; client_mobile: string | null; client_email: string | null };
  /** null once the order can no longer be paid — no QR for a settled order. */
  payment: UpiPaymentView | null;
  submissions: UpiSubmission[];
  activation: UpiActivation | null;
  reject_reasons: Record<UpiRejectReason, string>;
};

export type UpiHistoryRow = UpiOrder & {
  client_name: string;
  utr: string | null;
  submission_status: UpiSubmissionStatus | null;
  submitted_at: string | null;
  rejected_reason: UpiRejectReason | null;
  rejected_note: string | null;
  screenshot_url: string | null;
  receipt_no: string | null;
  activated_from: string | null;
  activated_to: string | null;
};

export type UpiQueueRow = UpiOrder & {
  client_name: string;
  client_mobile: string | null;
  client_email: string | null;
  client_photo_url: string | null;
  submission_id: string | null;
  utr: string | null;
  screenshot_url: string | null;
  submission_notes: string | null;
  submitted_at: string | null;
  submission_status: UpiSubmissionStatus | null;
  rejected_reason: UpiRejectReason | null;
  rejected_note: string | null;
};

export type UpiQueueParams = {
  q?: string;
  status?: 'VERIFICATION_PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';
  sort?: 'newest' | 'oldest' | 'amount_high' | 'amount_low';
  limit?: number;
  offset?: number;
};

export type UpiQueueStats = {
  pending_count: number;
  pending_amount: string;
  approved_today: number;
  approved_today_amount: string;
  total_collected: string;
  rejected_today: number;
};

export type UpiAuditEntry = {
  action: string;
  from_status: string | null;
  to_status: string | null;
  detail: Record<string, unknown> | null;
  actor_name: string | null;
  actor_role: string | null;
  created_at: string;
};

// ── Platform Super Admin types ────────────────────────────────────────────────
export type Organization = {
  id: string; name: string; slug: string;
  status: 'active' | 'suspended'; created_at: string;
  logo_url?: string | null;
  user_count?: number; trainer_count?: number; client_count?: number;
};
export type OrgUser = {
  id: string; name: string; email: string; role: string;
  trainer_id: string | null; is_active: boolean;
  last_login?: string | null; created_at?: string; organization_id?: string;
};
/** GET /api/platform/organizations/:id — the organizations row plus its accounts. */
export type OrganizationDetail = Organization & {
  users: OrgUser[];
  plan_code?: string | null;
  subscription_status?: string | null;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
};

/**
 * A row in the platform user directory (GET /api/platform/users).
 *
 * Wider than OrgUser because the directory answers questions a per-studio user
 * list never had to: which studio is this, does the account still exist, does it
 * hold platform access, and is anybody signed in as it right now.
 *
 * `has_platform_grant` is the live platform_owners grant, NOT `role ===
 * 'super_admin'`. The two can disagree — a role with no grant cannot reach the
 * console — and the directory reports the one that decides access.
 */
export type PlatformUser = OrgUser & {
  deleted_at: string | null;
  organization_name: string | null;
  organization_status: string | null;
  has_platform_grant: boolean;
  mfa_enabled: boolean;
  active_sessions: number;
};

/** Header counts for the directory (GET /api/platform/users/summary). */
export type PlatformUserSummary = {
  /** Every account, soft-deleted included (the directory footer's total). */
  total: number; active: number; inactive: number; deleted: number;
  /** Studio trainers — each studio's one owner account. */
  owners: number; members: number; platform: number;
  never_signed_in: number; dormant_90d: number;
};

/** Filters the directory accepts. Every one is optional and they compose. */
export type PlatformUserQuery = {
  q?: string;
  /** A studio role, or 'platform' for the operators. */
  role?: string;
  status?: 'active' | 'inactive' | 'deleted';
  /** Organization id — the only way to scope the directory to one studio. */
  org?: string;
  limit?: number;
  offset?: number;
};

export type StudioOverview = {
  id: string; name: string; slug: string;
  status: 'active' | 'suspended'; logo_url?: string | null; created_at: string;
  admin_count: number; last_login: string | null;
  total_clients: number; active_clients: number;
  revenue: number | string; outstanding: number | string;
  sessions_this_month: number;
};
export type PlatformTotals = {
  studios: number; active_studios: number; suspended_studios: number;
  total_clients: number; active_clients: number;
  revenue: number; outstanding: number; sessions_this_month: number;
};
export type PlatformOverview = { totals: PlatformTotals; studios: StudioOverview[] };

export type ActivityEntry = {
  id: string | number; user_id: string | null; user_name: string | null;
  action: string; entity_type: string | null; entity_id: string | null;
  new_data?: unknown; ip_address?: string | null; created_at: string;
  organization_id: string | null; organization_name: string | null;
};

/** Audit Centre row — the investigative view, so it carries the previous value
 *  and the user agent that the dashboard's lighter activity feed omits. */
export type AuditEntry = ActivityEntry & {
  old_data?: unknown;
  user_agent?: string | null;
};

export type OrgInternalNotes = {
  internal_notes: string | null;
  internal_notes_updated_at: string | null;
  internal_notes_updated_by: string | null;
};

export type AuditFilters = { actions: string[]; entity_types: string[] };

export type AuditQuery = {
  org_id?: string; user_id?: string; action?: string; entity_type?: string;
  from?: string; to?: string; q?: string; limit?: number; offset?: number;
};

// ── Command Center ────────────────────────────────────────────────────────────
/** How a card is graded. `unavailable` is a gap in observability, not an
 *  outage — a probe that cannot run (no Docker socket, no REDIS_URL) rather
 *  than one that ran and found trouble. It deliberately ranks BELOW `warning`
 *  so an un-wired dependency does not paint the console amber forever. */
export type CommandCenterStatus =
  | 'healthy'
  /** Working, in a reduced mode an operator needs to know about. */
  | 'degraded'
  | 'warning'
  /** The probe ran and did not answer in time. */
  | 'timeout'
  | 'critical'
  /** The probe could not run at all. See `expected` on the card. */
  | 'unavailable';

/** One card. Every collector returns this shape, including on failure, so the
 *  client never has to special-case a missing card. */
// ── Card payloads, typed per collector ─────────────────────────────────────
//
// `data` used to be `unknown`, read through a runtime path walker:
//
//     pick(d, 'memory.heap_used_ratio')
//
// A path that no longer exists returns undefined, renders as an em-dash, and
// is indistinguishable from a metric that is legitimately absent — so a rename
// during a refactor silently blanked a number on an operations console rather
// than failing anything. The backend declares the same field list in
// modules/command-center/telemetry-contract.js and asserts its collectors
// still emit it; these are the reading half of that contract.

export interface RuntimeTelemetry {
  uptime_seconds: number;
  node_version: string;
  pid: number;
  cpu_percent: number | null;
  memory: {
    rss_bytes: number; heap_used_bytes: number;
    heap_limit_bytes: number | null; heap_used_ratio: number | null;
  };
  event_loop_lag_ms: { p50: number | null; p99: number | null };
  gc?: { collections: number; total_ms: number } | null;
  active_handles: number;
  active_requests: number;
}

export interface HttpTelemetry {
  window_ms: number;
  samples: number;
  latency_ms: { p50: number; p95: number; p99: number; max: number } | null;
  status: { client_errors: number; server_errors: number } | null;
  slowest_endpoints: Array<{ endpoint: string; count: number; p95_ms: number; errors: number }>;
  note?: string;
}

export interface DatabaseTelemetry {
  latency_ms: number;
  pool: { total: number | null; idle: number | null; waiting: number | null };
  connections: { total: number; max_connections: number; used_ratio: number | null } | null;
  size_bytes: number | null;
  migrations: { applied: number | null; latest: string | null; applied_at: string | null };
  longest_running_query: { duration_ms: number; query: string } | null;
  slow_queries: Array<{ query: string; mean_ms: number }> | null;
}

export interface RedisTelemetry {
  latency_ms: number;
  ready: boolean;
  memory: { used_human: string | null; used_ratio: number | null; policy: string | null };
  clients: { connected: number | null; blocked: number | null };
  stats: { ops_per_sec: number | null; keyspace_hits: number | null; keyspace_misses: number | null };
  server: { version: string | null; uptime_seconds: number | null };
}

/** What one queue does when Redis is unreachable. See redis-degradation.js. */
export type QueueDegradationMode = 'inline' | 'deferred' | 'stopped';

export interface QueueDegradation {
  active: boolean;
  state: 'up' | 'down' | 'not_configured';
  headline: string | null;
  queues: Array<{ queue: string; mode: QueueDegradationMode; impact: string; source: string }>;
}

export interface QueuesTelemetry {
  summary?: { status: string };
  queues?: Array<{
    name: string; reachable: boolean;
    waiting?: number; active?: number; failed?: number; delayed?: number;
    completed?: number; paused?: boolean; starved?: boolean;
  }>;
  totals?: { waiting: number; active: number; failed: number };
  problems?: Array<{ severity: CommandCenterStatus; text: string }>;
  /** Present when Redis is absent or unreachable: what that costs, per queue. */
  degradation?: QueueDegradation;
}

export type AiTier = 'primary' | 'secondary' | 'fallback';

/** Where a tier's effective model came from: the Control Centre override
 *  (platform_ai_settings), an AI_*_MODEL variable, or the built-in default. */
export type AiRoutingSource = 'override' | 'env' | 'default';

/** Configuration versus reality, decided on the server. */
export type AiReconciliationState = 'consistent' | 'mismatch' | 'runtime_failure' | 'not_verified';

export interface AiReconciliationFinding {
  code: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  /** Which two sources disagreed, so the finding can be checked by hand. */
  source: string;
}

/** What one API process saw its own gateway calls do. Process-scoped: the
 *  worker and any second replica keep their own. */
export interface AiObservedTraffic {
  scope: 'process';
  since: string;
  calls_15m: number;
  failures_15m: number;
  consecutive_failures: number;
  latency_ms: { avg: number; p95: number; max: number; samples: number } | null;
  last_success: {
    at: string; requested_model: string | null; served_model: string | null;
    provider: string | null; latency_ms: number | null;
  } | null;
  last_failure: {
    at: string; requested_model: string | null; error_class: string;
    http_status: number | null; error: string | null;
  } | null;
}

export interface AiTelemetry {
  /** The EFFECTIVE model per tier — what a request routes to right now. */
  routing: Record<AiTier, string | null> & {
    sources: Record<AiTier, AiRoutingSource>;
    override: Record<AiTier, string | null>;
    from_env: Record<AiTier, string | null>;
    updated_at: string | null;
  };
  /** The model that served the most recent RETURNED request — never the
   *  configured one. Null when nothing has been served. */
  active_model: string | null;
  active_model_at?: string | null;
  active_used_fallback?: boolean | null;
  last_request_at: string | null;
  /** Null when ai_usage_log could not be read. Latencies are null with no traffic. */
  today: {
    requests: number; avg_latency_ms: number | null; max_latency_ms?: number | null;
    p95_latency_ms?: number | null; tokens?: number; fallbacks: number;
    fallback_rate?: number | null; models_used?: number;
    cost_inr: number | null; cost_is_floor?: boolean;
  } | null;
  last_hour: {
    requests: number | null; avg_latency_ms?: number | null; max_latency_ms?: number | null;
    fallbacks?: number; fallback_rate: number | null;
  } | null;
  /** Null when no monthly rupee budget is set — never a guessed target. */
  budget: {
    monthly_cost_inr: number; spent_month_inr: number;
    warn_at_pct: number; pct: number; cost_is_floor: boolean;
  } | null;
  served_models_24h?: Array<{ model: string; requests: number; last_at: string }> | null;
  gateway: { kind: AiGatewayKind | null; endpoint: string | null; status: CommandCenterStatus; reason: string | null };
  observed?: AiObservedTraffic;
  reconciliation: {
    state: AiReconciliationState;
    findings: AiReconciliationFinding[];
    verified: { catalog: boolean; traffic: boolean; gateway: boolean };
  };
  usage_readable?: boolean;
  note?: string;
}

/** What sits at AI_BASE_URL (or the active engine when OpenCode serves traffic). */
export type AiGatewayKind =
  | 'not_configured' | 'invalid' | 'openrouter' | 'freellmapi' | 'openai_compatible' | 'unreachable' | 'opencode';

export type AiProviderStatus = 'healthy' | 'rate_limited' | 'invalid' | 'unknown';

export interface AiGatewayProvider {
  id: string;
  name: string;
  status: AiProviderStatus;
  enabled_keys: number | null;
  resume_at: string | null;
  last_error: string | null;
  requests_remaining_pct: number | null;
  /** Joined from the catalog; null when the catalog was not readable. */
  models_total: number | null;
  models_available: number | null;
}

export interface AiConfiguredModelState {
  tier: AiTier;
  id: string | null;
  /** A router id ("auto") serves a different model per request by design. */
  router: boolean;
  /** null = the catalog could not be read, so presence is unknown. */
  in_catalog: boolean | null;
  available: boolean | null;
  unavailable_reason: string | null;
}

/** A gateway surface the ERP tried to read. `exposed: null` = it did not answer. */
interface AiGatewaySurface { source: string; exposed: boolean | null; reason: string | null }

export interface FreeLlmApiTelemetry {
  gateway: { kind: AiGatewayKind; endpoint: string | null; checked_at: string };
  service: {
    reachable: boolean; live: boolean | null; version: string | null; uptime_s: number | null;
    checks: { db: unknown; encryption_key: unknown } | null;
    latency_ms: number | null; http_status: number | null;
    error_class: string | null; error: string | null;
  } | null;
  readiness: { ready: boolean | null; ready_upstreams: number | null; reason: string | null; http_status: number | null } | null;
  providers: (AiGatewaySurface & {
    total: number | null; healthy: number | null; rate_limited: number | null;
    invalid: number | null; unknown: number | null;
    items: AiGatewayProvider[] | null;
  }) | null;
  models: (AiGatewaySurface & {
    total: number | null; available: number | null; unavailable: number | null;
    routers: Array<{ id: string; available: boolean | null }>;
    by_provider: Array<{ provider: string; total: number; available: number }>;
    configured: AiConfiguredModelState[];
  }) | null;
  /** Per-key health is never held by the ERP: `healthy` and `per_key` stay
   *  null and `healthy_unavailable_reason` says why. */
  keys: {
    source: string;
    total: number | null;
    healthy: null;
    healthy_unavailable_reason: string;
    per_key: null;
    by_provider: Array<{
      provider: string; name: string; enabled_keys: number | null;
      provider_status: AiProviderStatus; resume_at: string | null;
    }> | null;
  } | null;
  traffic: {
    scope: 'process'; since: string; window_ms: number; calls: number; failures: number;
    failure_rate: number | null; consecutive_failures: number;
    latency_ms: AiObservedTraffic['latency_ms'];
    last_success: AiObservedTraffic['last_success'];
    last_failure: AiObservedTraffic['last_failure'];
    providers: Array<{ provider: string; calls: number; avg_latency_ms: number | null }>;
  };
}

/** GET /command-center/ai/models — the full catalog, read on demand. */
export interface AiModelInventoryEntry {
  id: string;
  provider: string | null;
  available: boolean | null;
  unavailable_reason: string | null;
  configured_tiers: AiTier[];
  /** Null when the usage log was unreadable — not "never used". */
  last_used_at: string | null;
  requests_30d: number | null;
}

export interface AiModelInventory {
  gateway: { kind: AiGatewayKind; endpoint: string | null; status: CommandCenterStatus; reason: string | null };
  checked_at: string;
  source: string | null;
  exposed: boolean | null;
  reason: string | null;
  usage_readable: boolean;
  configured: Array<{ tier: AiTier; id: string | null; router: boolean }>;
  models: AiModelInventoryEntry[] | null;
  routers: AiModelInventoryEntry[] | null;
  served_not_in_catalog: Array<{ id: string; last_used_at: string; requests_30d: number }> | null;
}

/** `ai.test` output. On failure it arrives on the error payload instead. */
export interface AiTestOutput {
  ok: boolean;
  latency_ms: number;
  requested_model: string | null;
  requested_tier: string | null;
  model?: string | null;
  served_tier?: string | null;
  provider?: string | null;
  provider_source?: string;
  used_fallback?: boolean | null;
  gateway_fallback_attempts?: number | null;
  gateway: { endpoint: string | null; openrouter: boolean | null; kind?: string | null; status?: string; reason?: string | null };
  reply?: string | null;
  attempts?: Array<{ model: string | null; tier: string | null; error_class: string; http_status: number | null; error: string }>;
  summary?: string;
}

export interface SecurityTelemetry {
  auth: {
    failed_1h: number; failed_24h: number; failing_ips_1h: number;
    targeted_accounts_1h: number; success_1h: number; active_sessions: number;
  };
  posture: { score: number | null; failed_count: number; checks: Array<{ key: string; ok: boolean }> };
}

export interface SmtpTelemetry {
  configured: boolean;
  host: string | null; port: number | null; from: string | null;
  missing_vars?: string[];
  delivery: {
    invitations_total: number; invitations_sent: number; invitations_errored: number;
    attempted_never_sent: number; last_sent_at: string | null; last_error: string | null;
  };
  live_probe?: { ok: boolean } | null;
}

/** The newest backup `scripts/backup-database.js` verified with pg_restore -l. */
export interface BackupTelemetry {
  /** Null when no verified run has ever been recorded — not "just now". */
  last_ok_at: string | null;
  age_hours: number | null;
  size_bytes: number | null;
  tables: number | null;
  /** False = the dump exists only on the VPS, which is not off-site. */
  offsite: boolean;
  stale_after_hours: number;
}

/** The VPS host (backend `host` collector): /proc + statfs. Ratios are 0–1. */
export interface HostTelemetry {
  cpu: { cores: number | null; busy_ratio: number | null; steal_ratio: number | null };
  memory: { total_bytes: number | null; available_bytes: number | null; used_bytes: number | null; used_ratio: number | null };
  swap: { total_bytes: number; used_bytes: number; used_ratio: number | null };
  load: { one: number; five: number; fifteen: number; running_threads: number | null; total_threads: number | null };
  load_per_core: number | null;
  uptime_seconds: number | null;
  disk: { path: string; total_bytes?: number; free_bytes?: number; used_bytes?: number; used_ratio?: number | null; error?: string } | null;
  source?: string;
}

/** The payload union, discriminated by the card's `name`. */
export type CommandCenterTelemetry =
  | RuntimeTelemetry | HttpTelemetry | DatabaseTelemetry | RedisTelemetry
  | QueuesTelemetry | AiTelemetry | FreeLlmApiTelemetry | SecurityTelemetry | SmtpTelemetry
  | HostTelemetry | BackupTelemetry;

export interface CommandCenterCard {
  name: string;
  status: CommandCenterStatus;
  /**
   * Collector-specific payload.
   *
   * Null whenever the card is not carrying a reading — unavailable, degraded
   * or timed out. Narrow it with the card name before reading fields; the
   * per-card interfaces above are what each one resolves to.
   */
  data: CommandCenterTelemetry | null;
  latency_ms: number | null;
  /** Why the card is not green, in words an operator can act on. */
  reason: string | null;
  checked_at: string;
  /** Served from the per-collector TTL cache rather than freshly probed. */
  cached?: boolean;
  /** How old a cached reading is. `cached` alone cannot tell 200ms from 29s,
   *  and the smtp collector's TTL is 30 seconds. */
  age_ms?: number;
  /**
   * Whose state this card describes.
   *
   * `runtime` and `http` measure the ONE API process that answered the
   * request — its event-loop lag, its heap, its request ring. Everything else
   * describes the platform. Behind a second replica those are very different
   * claims wearing the same green dot, so the card carries it.
   */
  scope?: 'platform' | 'process';
  /**
   * True when this capability is deliberately not wired up on this deployment
   * (no REDIS_URL, no Docker socket) rather than a probe that should have run
   * and did not. An expected absence is shown and counted, but does not
   * degrade the platform rollup — otherwise the status light sits amber
   * forever and stops meaning anything.
   */
  expected?: boolean;
}

/**
 * How much of the platform this snapshot actually measured.
 *
 * The most important block on the payload. A status line alone cannot
 * distinguish "I checked eight things and they are fine" from "I checked two
 * things and they are fine", and those are very different claims to put a
 * green dot on.
 */
export interface CommandCenterObservability {
  total: number;
  /** Cards backed by a probe that answered, or by a cached reading. */
  probed: number;
  /** Probes that could not run and SHOULD have: blind spots. */
  unavailable: number;
  /** Capabilities this deployment has deliberately not wired up. */
  not_configured: number;
  timed_out: number;
  /** Served from the per-collector TTL cache rather than freshly probed. */
  stale: number;
  /** probed / (total - not_configured). 1 means everything was measured. */
  coverage: number;
}

/** Graded companion to `status`; same evidence, finer resolution. */
export interface CommandCenterHealth {
  /** 0–100, or null when no card could be measured. Never 0 for "no data". */
  score: number | null;
  grade: 'A' | 'B' | 'C' | 'D' | 'F' | 'unknown';
  worst: CommandCenterStatus;
  measured: number;
  not_configured: number;
  /** True when process-scope cards were counted at half weight. */
  process_weighted: boolean;
  components: Record<'healthy' | 'warning' | 'degraded' | 'timeout' | 'critical' | 'unavailable', number>;
}

/** Why the rollup is not green, before anyone opens a card. */
export interface CommandCenterDegradedReason {
  card: string;
  status: CommandCenterStatus;
  scope: 'platform' | 'process';
  reason: string | null;
}

export interface CommandCenterSnapshot {
  status: CommandCenterStatus;
  /** Which build answered. Same for every card, so it belongs to the reading. */
  release?: {
    service: string; version: string; sha: string; builtAt: string | null;
    env: string; node: string; contract: number; instance: string;
  };
  observability: CommandCenterObservability;
  /** Present from migration-era servers too; optional for old payloads. */
  health?: CommandCenterHealth;
  degraded_reasons: CommandCenterDegradedReason[];
  collected_at: string;
  duration_ms: number;
  cards: Record<string, CommandCenterCard>;
  /**
   * Present only when a card grades itself healthy while its payload has lost
   * a field the console renders — the quietest failure in this system, since
   * the missing number shows as an em-dash and an em-dash also means
   * "legitimately absent".
   */
  contract_violations?: string[];
}

/** A single-use ticket for the realtime stream (Phase 3).
 *
 *  The socket cannot present the session cookie: it addresses the API host
 *  directly, because the Next.js rewrite that carries ordinary /api/* calls
 *  does not forward an Upgrade, and the cookie belongs to the app host. The
 *  ticket is minted over the authenticated HTTPS channel and spent once, within
 *  `expires_in_ms`. `path` comes from the server so the two cannot drift; the
 *  origin is the client's, from `wsBase()`. */
export interface CommandCenterStreamTicket {
  ticket: string;
  expires_in_ms: number;
  path: string;
  tick_ms: number;
}

/** One entry in the server's allow-list of operational commands.
 *
 *  The UI must not keep its own idea of which commands exist, which are
 *  destructive, or which queues are valid — all three come from here, so the
 *  gate the client renders and the gate the server enforces cannot drift. */
export interface CommandCenterCommand {
  name: string;
  label: string;
  description: string;
  /** What running it does, in plain words. Shown in the confirmation prompt. */
  blast_radius: string;
  /** Requires a typed confirmation equal to `name`. */
  destructive: boolean;
  accepts_queue: boolean;
  /** The valid queue names, or null when the command takes no queue. */
  queues: string[] | null;
  /** Non-null means the command cannot run on this deployment, and why. */
  unavailable_reason: string | null;
  cooldown_ms: number;
}

export interface CommandCenterRunResult {
  command: string;
  queue: string | null;
  outcome: 'ok' | 'error';
  duration_ms: number;
  /** Command-specific payload. Rendered as formatted JSON, not parsed. */
  output: unknown;
}

/**
 * The API restart's verdict, written by the API process that came up after it.
 * `pending` until that process has booted and read its health; `not_restarted`
 * when the old process is still the one answering past the deadline.
 */
export interface CommandCenterApiRestartStatus {
  state: 'unknown' | 'pending' | 'verified' | 'not_restarted';
  request_id: string;
  outcome?: 'recovered' | 'not_recovered' | 'unverifiable' | 'not_restarted';
  summary?: string;
  requested_at?: string;
  new_process_started_at?: string | null;
  downtime_ms?: number;
}

/** What a `dryRun` returns instead of running anything. */
export interface CommandCenterDryRun {
  dry_run: true;
  command: string;
  queue: string | null;
  would_run: string;
  blast_radius: string;
}

/** Whether a destructive command needs a second operator on this deployment. */
export interface CommandCenterApprovalMode {
  required: boolean;
  operators: number;
  ttl_ms: number;
}

/** A dual-control request for one destructive command. */
export interface CommandCenterApproval {
  id: string;
  command: string;
  queue: string | null;
  requested_by: string;
  requested_by_name: string | null;
  requested_at: string;
  status: 'pending' | 'approved' | 'denied' | 'expired' | 'consumed' | 'cancelled';
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_note: string | null;
  expires_at: string;
  consumed_at: string | null;
  result: unknown;
}

/** 202: the request is recorded and nothing ran. */
export interface CommandCenterApprovalRequired {
  approval_required: true;
  approval: CommandCenterApproval;
}

/** Operator-tunable Command Center settings: alert delivery, registration
 *  auto-approval and host thresholds. The webhook URL is a credential — the
 *  server returns it so an operator can edit it, and never copies it into the
 *  audit log. */
export interface CommandCenterSettings {
  alert_webhook_url: string | null;
  alert_sms_numbers: string[];
  alert_whatsapp_numbers: string[];
  /** When true, new Start Free signups are provisioned immediately instead of waiting in the queue. */
  auto_approve_registrations: boolean;
  host_thresholds: {
    cpu: { warning: number };
    memory: { warning: number; critical: number };
    disk: { warning: number; critical: number };
    load: { warning: number };
  };
  updated_at: string | null;
}

export type CommandCenterRunResponse =
  | CommandCenterRunResult
  | CommandCenterDryRun
  | CommandCenterApprovalRequired;

// ── Alert Center ──────────────────────────────────────────────────────────────

/** Note the absence of `unavailable`: a probe that could not run is a gap in
 *  observability, not an outage, and never opens an alert. */
export type SystemAlertSeverity = 'warning' | 'timeout' | 'critical';
export type SystemAlertStatus = 'open' | 'acknowledged' | 'resolved';

/** One PROBLEM with a lifetime — not one observation. The same condition seen a
 *  thousand times is this single row with `occurrences` climbing. */
export interface SystemAlert {
  id: string;
  /** Identity of the condition; the collector name. */
  fingerprint: string;
  source: string;
  severity: SystemAlertSeverity;
  title: string;
  /** The collector's own sentence, refreshed on each observation. */
  reason: string | null;
  status: SystemAlertStatus;
  occurrences: number;
  first_seen_at: string;
  last_seen_at: string;
  acknowledged_at: string | null;
  acknowledged_by_name: string | null;
  resolved_at: string | null;
  /** `auto` when the condition cleared itself, `manual` when a human closed it. */
  resolution: 'auto' | 'manual' | null;
  notified_at: string | null;
  /** How many times age alone re-announced this alert. Collector-driven
   *  severity changes are not attempts. */
  escalation_attempts: number;
  last_escalated_at: string | null;
  /** The card as it stood when the alert opened. Typed at the render site. */
  snapshot: unknown;
  created_at: string;
}

export interface SystemAlertStats {
  open: number;
  acknowledged: number;
  critical: number;
  resolved_24h: number;
}

export interface SystemAlertList {
  alerts: SystemAlert[];
  stats: SystemAlertStats;
}

// ── Incident timeline ─────────────────────────────────────────────────────────

/** Alert lifecycle events carry the alert's severity; a command carries the
 *  audit outcome instead, so `info` is the only non-alert severity. */
export type CommandCenterTimelineSeverity = SystemAlertSeverity | 'info';

/** What kind of thing happened, not which store it came from. `ongoing` is the
 *  alert that opened before the window and is still firing. */
export type CommandCenterTimelineEventName =
  | 'opened' | 'ongoing' | 'acknowledged' | 'resolved' | 'command';

export interface CommandCenterTimelineEvent {
  id: string;
  at: string;
  kind: 'alert' | 'command';
  event: CommandCenterTimelineEventName;
  severity: CommandCenterTimelineSeverity;
  /** Collector name for an alert; command name for an operator action. */
  source: string;
  title: string;
  detail: string | null;
  actor: string | null;
  outcome: 'ok' | 'error' | null;
}

export interface CommandCenterTimeline {
  /** Newest first, already capped by the server. */
  events: CommandCenterTimelineEvent[];
  window_hours: number;
}

// ── Persisted availability ────────────────────────────────────────────────────

/** One bucket of the status rail. `null` is a gap — the sampler did not run,
 *  or its row is outside retention. A gap must not render as healthy. */
export interface CommandCenterAvailabilityBucket {
  at: string;
  status: CommandCenterStatus | null;
}

export interface CommandCenterAvailabilityCard {
  card: string;
  /** Raw sample count behind the buckets, before rolling up to worst-of. */
  samples: number;
  /** Share of MEASURED buckets that were healthy. Null when none were. */
  healthy_pct: number | null;
  buckets: CommandCenterAvailabilityBucket[];
}

export interface CommandCenterAvailability {
  window_hours: number;
  bucket_minutes: number;
  cards: CommandCenterAvailabilityCard[];
}

// ── Alert silences ────────────────────────────────────────────────────────────

/** A window that suppresses NOTIFICATION, never detection: the alert still
 *  opens and still appears in the console. `source` null means every card. */
export interface AlertSilence {
  id: string;
  source: string | null;
  reason: string;
  starts_at: string;
  ends_at: string;
  created_by: string | null;
  cancelled_at?: string | null;
}

export interface AlertSilenceList {
  silences: AlertSilence[];
}

// ── AI Guardian ───────────────────────────────────────────────────────────────

/** One evidence line. `detail` is the readable sentence; `key` identifies the
 *  signal so the UI can be stable across wording changes. */
export interface GuardianEvidence {
  key: string;
  detail: string;
}

export interface GuardianFinding {
  id: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  /** The deterministic diagnosis. This — not any AI narration — is the product. */
  conclusion: string;
  /** 0..1, capped below certainty. A summary of `evidence`, which is shown too. */
  confidence: number;
  evidence: {
    /** Signals that had to fire for the finding to exist at all. */
    triggers: GuardianEvidence[];
    /** Corroborating signals that fired. */
    supporting: GuardianEvidence[];
    /** Checked, and not true. */
    absent: GuardianEvidence[];
    /** Could NOT be checked — a different claim from `absent`, and the reason
     *  the confidence is lower than it would otherwise be. */
    unchecked: GuardianEvidence[];
  };
  /** Command Center command names. Advisory: the Guardian never runs anything. */
  recommend: string[];
  /** Written next step when no command can help. */
  advice: string | null;
  /** True when One Click Recovery applies to this finding. */
  recovery: boolean;
  sources: string[];
}

export interface GuardianReport {
  findings: GuardianFinding[];
  checked_at: string;
  rules_evaluated: number;
  /** Set when there are no findings, so "ran and matched nothing" is
   *  distinguishable from "did not run". */
  note: string | null;
}

// ── Live Logs (D4) ────────────────────────────────────────────────────────────

export type LogLevelName = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

/** One line from the in-memory ring. `level` is pino's number: 50 error, 60 fatal. */
export interface LogLine {
  time: number;
  level: number;
  msg: string;
  /** Everything pino carried besides time/level/msg. Typed at the render site. */
  context: unknown;
}

export interface LogRingStats {
  held: number;
  capacity: number;
  total_recorded: number;
  /** Lines the capture layer had to discard — a real fault, unlike ring overwrite. */
  dropped: number;
  oldest_at: string | null;
  counts: Record<LogLevelName, number>;
}

export interface LogCaptureStats {
  /** Which process this ring belongs to. */
  source: 'api' | 'worker';
  pending: number;
  pending_capacity: number;
  dropped_pending: number;
  persist_from_level: number;
  persist_enabled: boolean;
}

export interface LogTail {
  lines: LogLine[];
  stats: LogRingStats;
  capture: LogCaptureStats;
  /** Says out loud that the ring covers one process only. */
  scope_note: string;
}

/** A persisted line. Unlike the ring, this covers the worker container too. */
export interface PersistedLogLine {
  id: number;
  level: number;
  level_label: LogLevelName;
  logged_at: string;
  msg: string;
  source: 'api' | 'worker';
  pid: number | null;
  hostname: string | null;
  context: unknown;
}

/**
 * Paging for the two platform audit feeds.
 *
 * `total` is exact up to a ceiling and then stops counting. Both feeds read
 * tables with no retention sweep — `activity_log` and `login_events` grow for
 * as long as the platform is used — and an unfiltered count over either was a
 * full scan plus joins with no upper bound. Past the ceiling the honest answer
 * is "more than this", which `total_capped` says.
 */
export interface AuditPaging {
  limit: number;
  offset: number;
  total: number;
  /** True when `total` is the ceiling rather than a count. */
  total_capped?: boolean;
}

export interface LogHistory {
  lines: PersistedLogLine[];
  /**
   * Null when the request asked to skip it (`stats=0`), which the poll tick
   * does. The lines change every few seconds; this strip does not, and
   * recomputing it per tick was most of the cost of leaving the tab open.
   */
  stats: LogHistoryStats | null;
  /** Cursor for the next (older) page; null when the last page was short. */
  next_before: string | null;
}

export interface LogHistoryStats {
  /**
   * Counts within `window_hours`, not over the whole table.
   *
   * The unwindowed COUNT(*) this replaced was a sequential scan of the largest
   * table on the box, and it ran beside every page of a list that was already
   * capped — so the endpoint looked paginated while half of it was not.
   */
  in_window: number;
  from_worker: number;
  fatal: number;
  window_hours: number;
  /** Oldest row in the whole table, which a windowed count cannot report. */
  oldest: string | null;
  /** Days of history the retention sweep keeps, so `oldest` has a context. */
  retention_days: number;
}

export interface GuardianNarration {
  finding_id: string;
  /** Null when the model was unavailable — the finding still stands without it. */
  narration: string | null;
  model?: string | null;
  used_fallback?: boolean | null;
  /** Present so the UI can label machine-written text as such. */
  generated?: boolean;
  unavailable_reason?: string;
}

export type SystemHealth = {
  checked_at: string;
  check_duration_ms: number;
  database: {
    status: 'up' | 'down';
    latency_ms: number | null;
    error: string | null;
    size_bytes: number | null;
    pool: { total: number | null; idle: number | null; waiting: number | null };
  };
  migrations: { applied: number | null; latest: string | null; applied_at: string | null };
  process: {
    uptime_seconds: number; node_version: string; app_version: string | null;
    environment: string;
    memory: { rss_bytes: number; heap_used_bytes: number; heap_total_bytes: number };
  };
  errors_24h: number | null;
};

// ── Billing Centre ────────────────────────────────────────────────────────────
/** The platform's own seller identity, printed on every subscription invoice. */
export type PlatformBillingSettings = {
  legal_name: string | null;
  address_line1: string | null; address_line2: string | null;
  city: string | null; state: string | null; state_code: string | null;
  postal_code: string | null; country: string | null;
  gstin: string | null; pan: string | null;
  email: string | null; phone: string | null;
  /** Applies to invoices issued from now on; historical ones keep their own. */
  gst_percent: number | string;
  prices_include_gst: boolean;
  invoice_prefix: string;
  invoice_notes: string | null;
  updated_at?: string | null; updated_by?: string | null;
};

/** Numeric columns arrive as strings from pg's NUMERIC — never assume number. */
export type SubscriptionInvoice = {
  id: string; invoice_number: string;
  organization_id: string; organization_name: string | null; organization_slug: string | null;
  payment_id: string | null;
  plan_code: string | null; plan_name: string | null;
  amount_inr: number;
  /** null on invoices issued before tax was itemised — render, don't invent. */
  taxable_value_inr: string | null; gst_percent: string | null;
  cgst_inr: string | null; sgst_inr: string | null; igst_inr: string | null;
  period_start: string | null; period_end: string | null;
  status: 'paid' | 'refunded' | string;
  issued_at: string;
  billing_gstin: string | null;
  buyer_snapshot: { gstin?: string | null; name?: string | null } | null;
  payment_method: string | null; payment_reference: string | null;
};

export type InvoiceTotals = {
  count: number; gross_inr: number; taxable_inr: number;
  tax_inr: number; refunded_inr: number;
  /** How many rows in this set have no tax snapshot, so tax_inr under-reports. */
  untaxed_count: number;
};

export type InvoiceQuery = {
  org_id?: string; status?: string; plan_code?: string;
  from?: string; to?: string; q?: string; limit?: number; offset?: number;
};

export type OrgBillingProfile = {
  id: string; name: string;
  billing_name: string | null; billing_email: string | null; billing_gstin: string | null;
  billing_address_line1: string | null; billing_address_line2: string | null;
  billing_city: string | null; billing_state: string | null;
  billing_state_code: string | null; billing_postal_code: string | null;
};

// ── Feature Manager ───────────────────────────────────────────────────────────
export type PlatformFeature = {
  key: string; name: string; description: string | null; category: string;
  default_enabled: boolean; is_plan_gated: boolean; is_core: boolean;
  global_enabled: boolean; sort_order: number;
  /** Studios with a live override — what a global flip is about to collide with. */
  override_count: number;
  disabled_count: number;
};

export type FeatureCatalogue = {
  features: PlatformFeature[];
  plans: { code: string; name: string; sort_order: number }[];
  /** plan code → feature key → included. A plan with no rows is still present. */
  plan_matrix: Record<string, Record<string, boolean>>;
};

/** Why a feature resolved the way it did, so an operator can explain it. */
export type FeatureSource = 'core' | 'global_off' | 'override' | 'plan' | 'default';

export type ResolvedFeature = {
  key: string; name: string; description: string | null; category: string;
  enabled: boolean; source: FeatureSource;
  is_core: boolean; is_plan_gated: boolean;
  override: {
    enabled: boolean; reason: string | null; expires_at: string | null;
    set_by: string | null; active: boolean;
  } | null;
};

export type FeatureOverrideRow = {
  organization_id: string; organization_name: string; organization_slug: string;
  plan_code: string | null; feature_key: string; enabled: boolean;
  reason: string | null; expires_at: string | null;
  set_by_name: string | null; updated_at: string;
};

// ── Platform Analytics ────────────────────────────────────────────────────────
// Product usage across every studio. Distinct from SubscriptionMetrics, which
// answers the money questions — nothing is repeated between the two.
export type AnalyticsTrendPoint = {
  label: string; month: string;
  active_studios: number; sessions: number;
  clients_added: number; check_ins: number; studios_joined: number;
};

export type AnalyticsAdoption = {
  key: string; studios: number;
  /** Share of live studios, already rounded to 1dp server-side. */
  pct: number;
};

export type AnalyticsCohort = {
  label: string; joined: string; size: number;
  /** months-since-signup → studios still doing real work that month. */
  retention: Record<string, number>;
};

export type AnalyticsAtRisk = {
  id: string; name: string; slug: string;
  plan_code: string | null; subscription_status: string;
  current_period_end: string | null;
  last_login: string | null; last_session: string | null;
  active_clients: number;
};

export type AnalyticsLeader = {
  id: string; name: string; slug: string;
  sessions_30d: number; active_clients: number; check_ins_30d: number;
};

export type PlatformAnalytics = {
  months: number;
  studios: { total: number; live: number };
  trend: AnalyticsTrendPoint[];
  adoption: AnalyticsAdoption[];
  cohorts: AnalyticsCohort[];
  at_risk: AnalyticsAtRisk[];
  leaderboard: AnalyticsLeader[];
};

// ── Notification Centre ───────────────────────────────────────────────────────
export type AnnouncementSeverity = 'info' | 'success' | 'warning' | 'critical';
export type AnnouncementStatus = 'draft' | 'scheduled' | 'sent' | 'cancelled';
export type AnnouncementAudience = 'all' | 'plan' | 'status' | 'studios';

export type Announcement = {
  id: string; title: string; body: string;
  severity: AnnouncementSeverity;
  link: string | null;
  audience: AnnouncementAudience;
  audience_plans: string[] | null;
  audience_statuses: string[] | null;
  audience_org_ids: string[] | null;
  audience_roles: string[];
  status: AnnouncementStatus;
  scheduled_for: string | null;
  sent_at: string | null;
  /** Snapshotted at send — never recomputed, so history cannot drift. */
  recipient_count: number | null;
  studio_count: number | null;
  created_by_name: string | null;
  sent_by_name: string | null;
  created_at: string;
  /** Live counts from the delivered copies; present on the list endpoint. */
  delivered?: number;
  read_count?: number;
};

/** What a send would reach, computed by the same resolver the send uses. */
export type AnnouncementPreview = {
  recipient_count: number;
  studio_count: number;
  sample: { name: string; role: string; organization_name: string }[];
};

export type AnnouncementInput = {
  title: string; body: string;
  severity?: AnnouncementSeverity;
  link?: string | null;
  audience?: AnnouncementAudience;
  audience_plans?: string[];
  audience_statuses?: string[];
  audience_org_ids?: string[];
  audience_roles?: string[];
};

// ── Security Centre ───────────────────────────────────────────────────────────
export type LoginOutcome =
  | 'success' | 'bad_password' | 'unknown_user' | 'inactive' | 'mfa_required' | 'mfa_failed'
  | 'wrong_portal';
export type LoginMethod = 'password' | 'google' | 'passkey' | 'refresh';

export type LoginEvent = {
  id: string | number;
  user_id: string | null; user_name: string | null; user_role: string | null;
  email_attempted: string | null;
  organization_id: string | null; organization_name: string | null;
  outcome: LoginOutcome; method: LoginMethod;
  ip_address: string | null; user_agent: string | null;
  created_at: string;
};

export type SecurityOverview = {
  checked_at: string;
  logins_24h: {
    success_24h: number; bad_password_24h: number; failed_24h: number; failing_ips_24h: number;
    targeted_accounts_24h: number;
    /** A wrong second factor against a correct password — the loudest signal. */
    mfa_failed_24h: number;
  };
  operators: {
    total: number; without_mfa: number;
    accounts: { id: string; name: string; email: string; last_login: string | null; mfa_enabled: boolean }[];
  };
  active_sessions: number;
  impersonations_7d: number;
};

export type SecurityThreats = {
  window_hours: number;
  min_failures: number;
  /** Many failures at ONE account — someone guessing a specific password. */
  by_account: {
    email_attempted: string; failures: number; distinct_ips: number;
    last_attempt: string;
    /** Whether the run ENDED in a success: a breach, not a repelled attempt. */
    succeeded_after: boolean;
  }[];
  /** Many failures from ONE address across MANY accounts — credential stuffing. */
  by_ip: {
    ip_address: string; failures: number; accounts_targeted: number; last_attempt: string;
  }[];
};

export type ActiveSession = {
  user_id: string; name: string; email: string; role: string; last_login: string | null;
  organization_id: string | null; organization_name: string | null;
  sessions: number; oldest_session: string; newest_session: string;
};

export type LoginEventQuery = {
  outcome?: string; method?: string; org_id?: string; user_id?: string;
  ip?: string; failed?: string; from?: string; to?: string; q?: string;
  limit?: number; offset?: number;
};

// ── AI Control Centre ─────────────────────────────────────────────────────────
export type AiOverview = {
  window_days: number;
  requests: number; tokens: number; tokens_prompt: number; tokens_completion: number;
  studios: number; users: number; avg_latency_ms: number;
  fallbacks: number; fallback_pct: number;
  cost_inr: number;
  /** Non-empty means cost_inr is a FLOOR, not a total — say so in the UI. */
  unpriced_models: string[];
  enforcement_enabled: boolean;
  default_monthly_tokens: number | null;
};

export type AiStudioUsage = {
  organization_id: string; organization_name: string; plan_code: string | null;
  requests: number; tokens: number; cost_inr: number;
  tokens_this_month: number; last_used_at: string | null;
  /** null = unlimited. `limit_source` says whether that was chosen or inherited. */
  limit: number | null;
  limit_source: 'studio' | 'default' | 'none';
  used_pct: number | null;
  over: boolean;
};

export type AiModelUsage = {
  model: string | null; provider: string | null;
  requests: number; tokens: number; cost_inr: number;
  avg_latency_ms: number; fallbacks: number;
  /** false → this model's tokens contribute no cost. */
  priced: boolean;
};

export type AiTrendPoint = { day: string; requests: number; tokens: number; cost_inr: number };

export type AiModelRate = {
  model: string; provider: string | null;
  prompt_per_1k_inr: string; completion_per_1k_inr: string;
  updated_at: string; updated_by: string | null;
};

type AiTierMap = { primary: string | null; secondary: string | null; fallback: string | null };

export type AiRouting = {
  /** What an operator explicitly set. null on a tier = following the environment. */
  override: AiTierMap;
  /** What a request would actually route to right now. */
  effective: { primary: string; secondary: string; fallback: string };
  from_env: AiTierMap;
  defaults: { primary: string; secondary: string; fallback: string };
  updated_by_name: string | null;
  updated_at: string | null;
};

export type AiSettings = {
  enforcement_enabled: boolean;
  default_monthly_tokens: number | string | null;
  /** Monthly rupee ceiling for AI spend. null = no budget, not zero. */
  monthly_cost_inr: number | string | null;
  warn_at_pct: number;
  rates: AiModelRate[];
};

export type AiEngineName = 'openrouter' | 'opencode';

/** Exclusive global switch: exactly one engine serves every new AI request. */
export type AiEngineSettings = {
  active_engine: AiEngineName;
  config_version: number;
  opencode_model: string | null;
  opencode_allowed_tools: string[];
  opencode_require_free: boolean;
  opencode_allow_paid: boolean;
  opencode_policy_ack: boolean;
  updated_by: string | null;
  updated_by_name: string | null;
  updated_at: string | null;
  engines: AiEngineName[];
  allowed_tools: { name: string; label: string; description: string }[];
};

export type AiEngineModel = {
  engine: AiEngineName;
  id: string;
  providerID?: string;
  modelID?: string;
  provider?: string;
  name: string;
  free: boolean;
  enabled: boolean;
  type?: string;
  status?: string | null;
  context_limit: number | null;
  output_limit: number | null;
  capabilities?: unknown;
  cost?: unknown;
  eligible?: boolean;
  fetched_at?: string;
};

export type AiEngineHealth = {
  engine: AiEngineName;
  ok: boolean;
  state: string;
  configured: boolean;
  checks?: Record<string, boolean>;
  problem?: string | null;
  latency_ms?: number;
  checked_at?: string;
  mode?: string;
  version?: string | null;
  sdk_loaded?: boolean;
};

export type AiEngineHealthResponse = {
  active_engine: AiEngineName;
  config_version: number;
  engines: { openrouter: AiEngineHealth; opencode: AiEngineHealth };
};

export type AiEngineAuditEntry = {
  id: number;
  action: 'engine_switched' | 'engine_config_updated';
  previous_engine: AiEngineName | null;
  new_engine: AiEngineName | null;
  config_version: number;
  old_config: Record<string, unknown> | null;
  new_config: Record<string, unknown> | null;
  actor_id: string | null;
  actor_name: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
};

// ── Storage ───────────────────────────────────────────────────────────────────

export type StorageCategory = { category: string; bytes: number; objects: number };

export type StorageOverview = {
  window_days: number;
  /** Live bytes — soft-deleted objects are excluded and reported separately. */
  bytes: number; objects: number;
  deleted_bytes: number; deleted_objects: number;
  /** Written by a path with no studio in scope. Shown, never hidden. */
  unattributed_bytes: number;
  studios: number;
  bytes_added: number; objects_added: number;
  by_category: StorageCategory[];
  /**
   * When accounting began. Everything above is measured from here, NOT from
   * the first byte ever stored — the UI must label the totals partial.
   * null means even that is unknown.
   */
  measuring_since: string | null;
};

export type DataRequestType = 'export' | 'erasure';
export type DataRequestStatus = 'pending' | 'completed' | 'rejected' | 'failed';

/** A DSAR ask and its outcome. Only a manifest is stored for an export. */
export interface DataRequest {
  id: string;
  organization_id: string;
  pt_client_id: string | null;
  type: DataRequestType;
  status: DataRequestStatus;
  reason: string;
  requested_by_name: string | null;
  requested_at: string;
  decided_by_name?: string | null;
  decided_at?: string | null;
  completed_at: string | null;
  result: unknown;
  error: string | null;
}

/** An active hold freezes erasure for a member, or for the whole studio. */
export interface LegalHold {
  id: string;
  organization_id: string;
  pt_client_id: string | null;
  reason: string;
  placed_by_name: string | null;
  placed_at: string;
  released_at: string | null;
}

export type StorageStudio = {
  organization_id: string; organization_name: string; plan_code: string | null;
  bytes: number; objects: number; deleted_bytes: number;
  categories: number; last_upload_at: string | null;
  /** NULL means unlimited; 0 means zero bytes. Never conflate the two. */
  limit_mb: number | null;
  limit_source: 'studio' | 'plan' | 'unlimited';
  at_limit: boolean;
};

export type StorageTrendPoint = { day: string; bytes: number; objects: number };

export type StorageObject = {
  key: string; category: string; bytes: number;
  content_type: string | null; created_at: string;
  /** null when the write had no studio in scope. */
  organization_name: string | null;
};

// ── Support ───────────────────────────────────────────────────────────────────
export type TicketStatus = 'open' | 'pending' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type TicketCategory = 'general' | 'billing' | 'technical' | 'feature_request' | 'bug' | 'account';

/** The studio's view. `is_internal` is absent by construction, not merely false. */
export type TicketMessage = {
  id: string; ticket_id: string;
  author_side: 'studio' | 'platform';
  author_name: string | null; body: string; created_at: string;
  /** Present only on the platform view. */
  is_internal?: boolean;
};

export type SupportTicket = {
  id: string; subject: string;
  category: TicketCategory; priority: TicketPriority; status: TicketStatus;
  created_by_name: string | null;
  created_at: string; updated_at: string; resolved_at: string | null;
  message_count?: number;
  messages?: TicketMessage[];
  /** Platform view only. */
  organization_id?: string; organization_name?: string; plan_code?: string | null;
  assigned_to?: string | null; assigned_to_name?: string | null;
  first_response_at?: string | null;
  last_studio_message_at?: string | null;
};

export type SupportOverview = {
  open: number; pending: number; resolved: number; closed: number;
  unassigned: number; urgent_live: number;
  /** Never answered at all and still waiting — the worst state to be in. */
  awaiting_first_reply: number;
  median_first_response_hours: number | null;
  median_resolution_hours: number | null;
};

export type RevenueForecast = {
  generated_at: string;
  horizon_months: number;
  currency: string;
  current: {
    mrr_inr: number;
    arr_inr: number;
    paying_studios: number;
    active_studios: number;
    trailing_3m_cash_inr: number;
    last_complete_month: { month: string; revenue_inr: number } | null;
  };
  history: { month: string; label: string; revenue_inr: number; payments: number }[];
  cash_forecast: { month: string; label: string; revenue_inr: number; low_inr: number; high_inr: number }[];
  cash_model: {
    method: string; months_fitted: number;
    partial_month_excluded?: string | null;
    slope_inr_per_month?: number; r2?: number; residual_std_inr?: number;
    reason?: string;
  };
  mrr_forecast: { month: string; label: string; mrr_inr: number }[];
  mrr_model: {
    method: string; months_observed?: number; activations?: number; losses?: number;
    monthly_growth_pct?: number; clamped?: boolean; clamp_pct?: number;
    reason?: string;
  };
};

export type ImpersonationSession = {
  token: string; readonly: boolean;
  /** The account being acted as — the studio's trainer unless another was named. */
  account: { id: string; name: string; email: string; role: string };
  organization: { id: string; name: string; slug: string; logo_url?: string | null };
  /** The revocable server-side record behind the token (migration 285). */
  session: { id: string; reason: string; mode: 'read_only' | 'full'; started_at: string; expires_at: string };
};

export type ImpersonationSessionRecord = {
  id: string;
  mode: 'read_only' | 'full';
  readonly: boolean;
  reason: string;
  started_at: string;
  expires_at: string;
  ended_at: string | null;
  end_reason: 'operator_exit' | 'revoked' | 'expired' | 'target_revoked' | null;
  revoked_at: string | null;
  active: boolean;
  operator: { id: string; name: string | null; email: string | null };
  account: { id: string; name: string | null; email: string | null };
  organization: { id: string; name: string | null; slug: string | null };
  ip: string | null;
  user_agent: string | null;
  action_count: number;
};

export type ImpersonationAction = {
  id: number;
  method: string;
  path: string;
  status_code: number | null;
  at: string;
};

// ── Subscription / billing types ──────────────────────────────────────────────
export type SubPlan = {
  code: string; name: string; price_inr: number; launch_price_inr: number | null;
  duration_months: number; client_limit: number | null; best_for: string | null;
  effective_price_inr: number; is_launch: boolean;
};
export type SubStudio = {
  id: string; name: string; slug: string; logo_url?: string | null;
  status: string; subscription_status: string; effective_state: string; allowed: boolean;
  trial_ends_at: string | null; current_period_end: string | null;
  plan_code: string | null; plan_name: string | null; client_limit: number | null; client_count: number;
  is_founder: boolean; founder_number: number | null; locked_price_inr: number | null;
  trial_days_left: number | null; period_days_left: number | null; renewal_due: boolean;
  requested_at?: string | null;
  requested_plan_code?: string | null; requested_plan_name?: string | null;
  requested_direction?: string | null;
  /** When the studio was last frozen, and why (manual, trial_expired, or operator text). */
  frozen_at?: string | null; frozen_reason?: string | null;
};
export type SubKpis = {
  studios: number; trial: number; active: number; frozen: number; founders: number;
  total_revenue: number; revenue_this_month: number; founder_slots_remaining: number;
};

/**
 * SaaS run-rate metrics for the command centre.
 *
 * MRR is a run-rate (each active subscription's recurring price normalised to
 * one month), NOT cash collected — proration credits and one-offs move cash but
 * not the run-rate. `revenue_trend` is the cash side.
 */
// ── Admin invitations ─────────────────────────────────────────────────────────
export type InvitationStatus = 'pending' | 'sent' | 'opened' | 'activated' | 'expired' | 'cancelled';

export type Invitation = {
  id: string;
  organization_id: string;
  user_id: string;
  email: string;
  owner_name: string | null;
  studio_name: string | null;
  /** Derived server-side — `expired` is a function of the clock, not a stored value. */
  status: InvitationStatus;
  expires_at: string;
  sent_at: string | null;
  opened_at: string | null;
  activated_at: string | null;
  cancelled_at: string | null;
  send_attempts: number;
  /** Why delivery failed, when it did. Null otherwise. */
  last_error: string | null;
  created_by_name: string | null;
  created_at: string;
};

export type InvitationEvent = { at: string; label: string; by: string | null; meta: string | null };

export type InvitationDetail = {
  invitation: Invitation;
  events: InvitationEvent[];
  audit: { action: string; user_name: string | null; ip_address: string | null; user_agent: string | null; created_at: string }[];
  created_user_agent: string | null;
  activated_user_agent: string | null;
};

/** What the set-password page may know before anyone has authenticated. */
export type InvitationPreview = {
  studio_name: string;
  owner_name: string | null;
  /** Masked — this endpoint must not become an email-disclosure oracle. */
  email_masked: string;
  expires_at: string;
};

/** What the public client-activation page may know before anyone logs in. */
export type ClientActivationPreview = {
  studio_name: string;
  /** First name only. Enough to confirm "this is me", nothing more. */
  client_name: string;
  /** Masked — this endpoint must not become an email-disclosure oracle. */
  email_masked: string;
  expires_at: string;
};

/** The state of one client's login, as the trainer's card renders it. */
export type ClientLoginStatus = {
  client_id: string;
  login_activated: boolean;
  login_enabled: boolean;
  login_email: string | null;
  email_verified_at: string | null;
  last_login_at: string | null;
  locked_until: string | null;
  activation_sent_at: string | null;
  /** Decided server-side. The button must not re-derive this rule. */
  can_activate: boolean;
  blocked_reason: string | null;
  blocked_message: string | null;
  invitation: {
    id: string;
    status: string;
    expires_at: string | null;
    sent_at: string | null;
    activated_at: string | null;
    send_attempts: number;
    last_error: string | null;
    invited_by_name: string | null;
    created_at: string;
  } | null;
};

/** The member's own record, as /api/me/profile returns it. */
export type MeProfile = {
  id: string;
  member_code: string | null;
  name: string;
  email: string | null;
  mobile: string | null;
  /** Where automated WhatsApp goes; falls back to mobile when empty. */
  whatsapp: string | null;
  gender: string | null;
  dob: string | null;
  photo_url: string | null;
  address: string | null;
  package_type: string | null;
  goal: string | null;
  height: number | null;
  weight: number | null;
  joining_date: string | null;
  pt_start_date: string | null;
  pt_end_date: string | null;
  duration_months: number | null;
  status: string | null;
  trainer_name: string | null;
  trainer_photo: string | null;
  trainer_specialization: string | null;
  studio_name: string | null;
  studio_logo: string | null;
  /** What the studio published for members; any of them may be null. */
  studio_phone: string | null;
  studio_address: string | null;
  studio_hours: string | null;
};

/**
 * The member's coach, as the coach wrote it on My Profile (/api/me/coach).
 * The public face only: no contact details, no credential numbers, and no
 * lapsed certificates.
 */
export type MeCoach = {
  name: string;
  photo_url: string | null;
  cover_url: string | null;
  designation: string;
  job_title: string;
  years_experience: number | null;
  location: string;
  bio: string;
  philosophy: string;
  training_style: string;
  specialisations: string[];
  languages: string[];
  coaching_modes: string[];
  certifications: { id: string; name: string; issuer: string; expires_on: string | null; status: 'valid' | 'expiring' | 'unknown' }[];
  achievements: { id: string; title: string; kind: string; issuer: string; year: number | null; detail: string }[];
  education: { id: string; institution: string; degree: string; field: string; year: number | null }[];
  previous_gyms: { id: string; name: string; role: string; from: string | null; to: string | null }[];
  working_hours: Record<string, { from: string; to: string }[]>;
  weekly_minutes: number;
  studio_name: string | null;
  studio_logo: string | null;
};

export type MeMembership = {
  id: string;
  package_type: string | null;
  base_amount: number | string;
  discount: number | string;
  final_amount: number | string;
  paid_amount: number | string;
  balance_amount: number | string;
  monthly_pt_amount: number | string;
  pt_start_date: string | null;
  pt_end_date: string | null;
  duration_months: number | null;
  status: string | null;
};

/** One PT session package the member still holds (/api/me/session-balance). */
export type MeSessionBalance = {
  package_name: string | null;
  total_sessions: number;
  used_sessions: number;
  remaining_sessions: number;
  start_date: string;
  end_date: string | null;
  status: string;
};

export type MePayment = {
  id: string;
  amount: number | string;
  date: string;
  payment_method: string | null;
  notes: string | null;
  created_at: string;
  /** Set when the payment came from an approved online (UPI) order. */
  upi_order_id?: string | null;
};

export type MeAttendance = {
  id: string;
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  method: string | null;
  status: string | null;
};

export type MeMeasurement = {
  /** Null on a studio measurement that recorded body sizes but no weight. */
  weight_kg: number | string | null;
  measured_at: string;
  /** 'assessment' (fitness test) or 'trainer' for a studio measurement, 'checkin' for the member's own weekly check-in. */
  source?: 'assessment' | 'trainer' | 'checkin';
  /** Body measurements — only ever set on a studio row. */
  body_fat_pct?: number | string | null;
  chest_cm?: number | string | null;
  waist_cm?: number | string | null;
  hip_cm?: number | string | null;
  arms_cm?: number | string | null;
  thighs_cm?: number | string | null;
  shoulders_cm?: number | string | null;
};

/** One stored fitness assessment, as the member portal may read it. */
export type MeFitnessAssessment = {
  id: string;
  assessment_number: number | null;
  assessment_date: string | null;
  assessment_type: string | null;
  /** Stored by the trainer's scoring engine; never recomputed in the portal. */
  overall_fitness_score: number | string | null;
  overall_points: number | string | null;
  overall_max: number | string | null;
  scoring_formula_version: number | null;
  /**
   * Only a complete 100-point battery earns a tier. Null on a partial row —
   * the number is still a percentage, but not a headline category.
   */
  tier: 'Optimal' | 'Fit' | 'Moderate' | 'Needs Attention' | null;
  /** Step points, stored by the same scoring engine as the overall total. */
  bp_points: number | string | null;
  anthropometric_points: number | string | null;
  body_composition_score: number | string | null;
  cardio_score_computed: number | string | null;
  strength_score_computed: number | string | null;
  endurance_score_computed: number | string | null;
  /** The stored column name predates the rename; this is the flexibility step. */
  mobility_score_computed: number | string | null;
  bp_systolic: number | string | null;
  bp_diastolic: number | string | null;
  bp_category: string | null;
  resting_heart_rate: number | string | null;
  rhr_category: string | null;
  resting_spo2: number | string | null;
  spo2_category: string | null;
  weight: number | string | null;
  height_cm: number | string | null;
  bmi: number | string | null;
  bmi_category: string | null;
  body_fat_pct: number | string | null;
  muscle_mass_pct: number | string | null;
  lean_body_mass_kg: number | string | null;
  fat_mass_kg: number | string | null;
  waist_cm: number | string | null;
  waist_iliac_cm: number | string | null;
  hips_cm: number | string | null;
  waist_hip_ratio: number | string | null;
  waist_risk: string | null;
  whr_risk: string | null;
  visceral_fat: number | string | null;
  body_water_pct: number | string | null;
  body_comp_method: string | null;
  cardio_test_type: string | null;
  vo2_max: number | string | null;
  cardio_category: string | null;
  strength_exercise: string | null;
  strength_exercise_2: string | null;
  strength_category: string | null;
  strength_category_2: string | null;
  endurance_test_type: string | null;
  endurance_test_type_2: string | null;
  endurance_category: string | null;
  endurance_category_2: string | null;
  flexibility_category: string | null;
  flexibility_category_2: string | null;
  has_asymmetry: boolean | null;
  testing_conditions: string | null;
};

/** A separate mobility screening, read-only like the assessment beside it. */
export type MeMobilityAssessment = {
  id: string;
  assessment_date: string | null;
  mobility_score: number | string | null;
  mobility_category: string | null;
};

export type MeFitnessHistory = {
  client: { name: string; gender: string | null } | null;
  /** Newest first. */
  assessments: MeFitnessAssessment[];
  latest_mobility: MeMobilityAssessment | null;
};

/** Consecutive active weeks. `current` survives a week still in progress. */
export type MeStreak = { current: number; longest: number; this_week: boolean };

/** A lift: the heaviest completed set for an exercise, or a flagged personal best. */
export type MeLift = { exercise: string; weight_kg: number | null; reps: number | null; date: string };

/** Records and streaks, counted from what was logged (GET /api/me/achievements). */
export type MeAchievements = {
  /** A week counts when the member trained or visited the studio. */
  training: MeStreak;
  checkins: MeStreak;
  totals: {
    sessions: number;
    sets: number;
    volume_kg: number;
    prs: number;
    visits: number;
    first_session: string | null;
  };
  records: MeLift[];
  recent_prs: (MeLift & { kind: 'weight' | 'reps' | 'volume' })[];
};

// ── Guided workout ─────────────────────────────────────────

/** What the member did last time for one exercise (GET /api/me/workout/last), keyed by lower-cased name. */
export type MeLastPerformance = Record<string, {
  date: string;
  sets: { weight_kg: number | null; reps: number | null; duration_seconds: number | null }[];
  /** Heaviest completed set ever, kg. */
  best_kg: number | null;
}>;

/** A finished workout the member did on their own (POST /api/me/workouts). */
export type MeWorkoutLogInput = {
  /** Idempotency key: a retry with the same id returns the same session. */
  request_id: string;
  assignment_id?: string | null;
  program_name?: string | null;
  workout_day?: string | null;
  duration_minutes?: number | null;
  exercises: {
    name: string;
    /** Library id, for a movement the prescription did not name. */
    exercise_id?: string | null;
    /** What the member was told to do, kept on the session as a snapshot. */
    notes?: string | null;
    /** Position in the prescription snapshot, when the app knows it. */
    prescribed_index?: number | null;
    sets: {
      weight_kg?: number | null;
      reps?: number | null;
      duration_seconds?: number | null;
      distance_m?: number | null;
      rpe?: number | null;
      rir?: number | null;
      tempo?: string | null;
      rest_seconds?: number | null;
      set_type?: 'warmup' | 'working' | 'dropset' | 'amrap';
      notes?: string | null;
    }[];
  }[];
};

/** What the finish screen shows. PR flags are computed by the server, never sent. */
export type MeWorkoutSummary = {
  session_id: string;
  exercises: number;
  sets: number;
  volume_kg: number;
  prs: { exercise: string; weight_kg: number | null; reps: number | null; kind: 'weight' | 'reps' | 'volume' }[];
};

// ── Goals ──────────────────────────────────────────────────

export type MeGoalKind = 'weight' | 'lift' | 'sessions';

/** Why a goal has no projected date yet. */
export type MeGoalProjection = {
  eta: string | null;
  reason: 'more_data' | 'more_time' | 'off_trend' | 'far' | null;
  /** Readings still needed, for reason 'more_data'. */
  needed?: number;
  /** Current pace: kg (weight/lift) or sessions per week. */
  per_week?: number;
};

export type MeGoal = {
  id: string;
  kind: MeGoalKind;
  exercise_name: string | null;
  start_value: number | null;
  target_value: number;
  current_value: number | null;
  target_date: string | null;
  created_at: string;
  achieved_at: string | null;
  reached: boolean;
  progress_pct: number | null;
  projection: MeGoalProjection | null;
  /** Only when both a target date and a projection exist. */
  status: 'on_track' | 'behind' | null;
  /** True on the read that first found the goal reached — celebrate once. */
  just_achieved?: boolean;
};

export type MeGoals = {
  /** The trainer's weight target, read-only; null when they have not set one. */
  studio: (MeGoal & { label: string | null }) | null;
  goals: MeGoal[];
};

export type MeGoalInput = {
  kind: MeGoalKind;
  target_value: number;
  exercise_name?: string;
  target_date?: string | null;
};

// ── Monthly recap ──────────────────────────────────────────

export type MeRecapTotals = {
  sessions: number;
  training_days: number;
  active_weeks: number;
  self_logged: number;
  visits: number;
  checkins: number;
  sets: number;
  reps: number;
  volume_kg: number;
  cardio_minutes: number;
};

export type MeRecap = {
  /** 'YYYY-MM' */
  month: string;
  /** Months with activity, newest first. */
  months: string[];
  /** The month is still running. */
  in_progress: boolean;
  first_name: string | null;
  studio_name: string | null;
  studio_logo: string | null;
  totals: MeRecapTotals;
  previous: { sessions: number; volume_kg: number; training_days: number };
  top_lift: { exercise: string; weight_kg: number; reps: number | null; date: string } | null;
  favourite: { exercise: string; sets: number } | null;
  /** Records broken this month — an earlier day's best was beaten. Heaviest first. */
  records: { exercise: string; weight_kg: number | null; reps: number | null; date: string; kind: 'weight' | 'reps' | 'volume' }[];
  /** Training days per weekday, Monday first. */
  weekdays: number[];
  weight: { readings: number; start_kg: number; end_kg: number; change_kg: number | null } | null;
};

export type MePhotoType = 'front' | 'side' | 'back' | 'flexed' | 'full_body' | 'other';

/** One progress photo — taken by the trainer at the studio, or uploaded by the member. */
export type MePhoto = {
  id: string;
  photo_type: MePhotoType;
  taken_at: string;
  notes: string | null;
  /** A /uploads/... path (member uploads) or a data: URL (trainer uploads). Either works as an img src. */
  photo_url: string;
  created_at: string;
  /** True for photos the member uploaded — the only ones they may delete. */
  by_me: boolean;
};

/** Where a message travelled: inside the app, or through the studio's WhatsApp. */
export type ChatChannel = 'in_app' | 'whatsapp';

/** What a WhatsApp message carried. Only `text` is produced by the inbox today. */
export type ChatMessageType =
  | 'text' | 'image' | 'video' | 'audio' | 'document'
  | 'sticker' | 'location' | 'contact' | 'other';

/**
 * WhatsApp's delivery ladder. `null` for in-app messages: they have no
 * provider, so they have no receipts.
 */
export type ChatDeliveryStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed';

/** One message in a member ↔ studio conversation. */
export type ChatMessage = {
  id: string;
  /** Which side wrote it. */
  sender: 'member' | 'studio';
  body: string;
  /** Set when the OTHER side opened the thread. */
  read_at: string | null;
  created_at: string;
  channel: ChatChannel;
  message_type: ChatMessageType;
  delivery_status: ChatDeliveryStatus | null;
  /** The gateway's sanitised reason, for a failed WhatsApp send. */
  failure_reason: string | null;
};

/** The member's conversation with their studio (GET /api/me/messages). */
export type MeMessageThread = {
  messages: ChatMessage[];
  with: { studio_name: string | null; trainer_name: string | null };
};

/** One turn in the member's own AI thread (GET /api/me/ai/history). */
export type MeAiMessage = {
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
};

export type MeAiHistory = {
  messages: MeAiMessage[];
  configured: boolean;
};

/** One conversation in the trainer's inbox (GET /api/messages). */
export type StudioConversation = {
  client_id: string;
  client_name: string;
  photo_url: string | null;
  member_code: string | null;
  last_sender: 'member' | 'studio';
  last_body: string;
  last_at: string;
  /** The channel of the newest message, so the inbox can label the row. */
  last_channel: ChatChannel;
  /** The member's messages the trainer has not opened. */
  unread: number;
  /** False when the client has no active app login, so a reply cannot be read. */
  has_login: boolean;
};

/** One thread, trainer side (GET /api/messages/:clientId). */
export type StudioMessageThread = {
  messages: ChatMessage[];
  /** Computed by the server: which channel the composer starts on, and whether WhatsApp can send at all. */
  channels: { default: ChatChannel; whatsapp_available: boolean };
  client: { id: string; name: string; photo_url: string | null; member_code: string | null; has_login: boolean };
};

/** A proposal-only reply from the AI (POST /api/messages/:clientId/ai-draft). */
export type InboxDraft = {
  draft: string;
  meta: { model: string | null; used_fallback: boolean };
};

/** What a member may change about themselves (PATCH /api/me/profile). */
/** whatsapp: omit it and the server moves WhatsApp with the mobile when the
 *  two were the same number; send it to set a different one. */
export type MeContactInput = { mobile?: string; whatsapp?: string; address?: string | null };
export type MeContact = { mobile: string | null; whatsapp: string | null; address: string | null };

/** The member's latest PAR-Q. The trainer's private notes are never included. */
export type MeParq = {
  id: string;
  assessment_date: string | null;
  status: 'draft' | 'submitted' | 'reviewed' | string;
  risk_level: string | null;
  risk_message: string | null;
  parq_yes_count: number | null;
  parq_answers: { question_id: number; answer: 'yes' | 'no' | '' | null; explanation?: string | null }[] | null;
  current_health: Record<string, unknown> | null;
  past_history: Record<string, unknown> | null;
  created_at: string;
};

/** The member's latest informed consent. */
export type MeConsent = {
  id: string;
  version: number | null;
  status: string;
  client_signed_at: string | null;
  trainer_signed_at: string | null;
  completed_at: string | null;
  has_pdf: boolean;
  created_at: string;
};

export type MeForms = { parq: MeParq | null; consent: MeConsent | null };

/** One in-app notification, as /api/v1/notifications returns it. */
export type MeNotification = {
  id: string;
  type: string | null;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

/** One logged set. Weight/reps for lifts; duration/distance for cardio. */
export type MeSessionSet = {
  set_number: number | null;
  weight_kg: number | null;
  reps: number | null;
  rpe: number | null;
  completed: boolean | null;
  is_pr: boolean;
  duration_seconds: number | null;
  distance: number | null;
  distance_unit: string | null;
};

/** The trainer's verdict on a submitted workout, shown in the member's history. */
export type MeWorkoutReview = {
  review_status: WorkoutReviewStatus | null;
  review_feedback: string | null;
};

/** A session the trainer logged for the member. Trainer notes are never included. */
export type MeSession = MeWorkoutReview & {
  id: string;
  session_date: string;
  program_name: string | null;
  workout_day: string | null;
  duration_minutes: number | null;
  status: 'completed' | 'in_progress' | string;
  /** Who logged it: the trainer at the studio, or the member in the guided workout. */
  source?: 'studio' | 'member';
  exercises: {
    name: string;
    sets: MeSessionSet[];
    /** How the member logged it; absent on sessions recorded before tracking modes. */
    tracking_mode?: string | null;
    /** Time/distance targets from the prescription snapshot, for a repeat. */
    target_duration_seconds?: number | null;
    target_distance?: number | null;
    target_distance_unit?: string | null;
  }[];
};

/** One exercise in the member's programme, for the week they have reached. */
export type MeWorkoutExercise = {
  name: string;
  sets: number | null;
  reps: number | null;
  rest_seconds: number | null;
  target_weight: number | null;
  tempo: string | null;
  rpe: number | null;
  /** Reps in reserve as the coach wrote it; `rpe` is the 1-10 equivalent. */
  rir?: number | null;
  /** Warm-up sets before the working sets. */
  warmup_sets?: number | null;
  /** Exercises sharing a value are performed together. */
  superset_group?: string | null;
  /** Named substitutes for a movement the client cannot do as written. */
  alternatives?: Array<string | { name: string; exercise_id?: string; reason?: string }> | null;
  /** Coaching cues for this movement, as written. */
  cues?: string[] | null;
  /** True when the resolved week is a deload. */
  is_deload?: boolean;
  notes: string | null;
  equipment: string | null;
  media_url: string | null;
  video_url: string | null;
  /** How the member logs it — see lib/training-tracking. Absent on older servers. */
  tracking_mode?: string | null;
  /** Time/distance targets for holds, carries and cardio. */
  target_duration_seconds?: number | null;
  target_distance?: number | null;
  target_distance_unit?: string | null;
};

/** An active programme: 1 = Monday … 7 = Sunday, 0 = unscheduled. */
export type MeWorkoutPlan = {
  assignment_id: string;
  name: string;
  description: string | null;
  goal: string | null;
  difficulty: string | null;
  duration_weeks: number | null;
  sessions_per_week: number | null;
  start_date: string | null;
  end_date: string | null;
  current_week: number | null;
  /** Plan-level protocols the trainer or the AI generator wrote. */
  warmup_protocol?: unknown;
  mobility_protocol?: unknown;
  cooldown_protocol?: unknown;
  days: { day_of_week: number; phase?: BlockPhase | null; exercises: MeWorkoutExercise[] }[];
};

/**
 * A member's self workout that is still open on the server.
 *
 * `draft` is whatever the app last autosaved (its own draft shape), opaque to
 * the API; `prescribed` is the plan day snapshotted when they started.
 */
export type MeWorkoutSession = {
  id: string;
  started_at: string;
  prescribed: {
    plan_name?: string | null;
    current_week?: number | null;
    day_of_week?: number | null;
    exercises?: MeWorkoutExercise[];
  } | null;
  draft: unknown | null;
  workout_assignment_id: string | null;
  program_name: string | null;
  workout_day: string | null;
};

/** GET /api/me/workout — the programme plus the trainer's permission. */
export type MeWorkoutState = {
  data: MeWorkoutPlan[];
  allow_self_workout: boolean;
  open_session: MeWorkoutSession | null;
  /** The studio's calendar day (YYYY-MM-DD); absent on older servers. */
  today?: string;
};

/**
 * One session's best set for one exercise.
 *
 * `best_weight`/`best_reps`/`est_1rm`/`volume` are present for a lift;
 * `best_duration_seconds`/`best_distance_m` for cardio. A session can carry
 * both when the member logged both shapes, which is why nothing is required.
 */
export type MeExerciseProgress = {
  session_date: string;
  best_weight?: number;
  best_reps?: number;
  est_1rm?: number;
  volume?: number;
  best_duration_seconds?: number;
  best_distance_m?: number;
};

export type MeDietFood = {
  name: string;
  quantity: number | null;
  unit: string | null;
  grams: number | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  fiber_g: number | null;
  nutrition_source: 'reference' | 'model';
};

export type MeDietMeal = {
  name: string;
  description: string | null;
  meal_type: string;
  day_of_week: number | null;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  serving_size: string | null;
  foods?: MeDietFood[];
};

export type MeDietPlan = {
  assignment_id: string;
  name: string;
  description: string | null;
  goal: string | null;
  start_date: string | null;
  end_date: string | null;
  daily: { calories: number | null; protein_g: number | null; carbs_g: number | null; fats_g: number | null };
  meals: MeDietMeal[];
};

export type MeCheckinMood = 'great' | 'good' | 'okay' | 'tired' | 'stressed';

export type MeCheckin = {
  id: string;
  week_start_date: string;
  weight: number | string | null;
  mood: MeCheckinMood | null;
  sleep_hours: number | string | null;
  water_glasses: number | null;
  stress_level: number | null;
  energy_level: number | null;
  soreness_level: number | null;
  client_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type MeCheckinInput = Partial<{
  weight: number;
  mood: MeCheckinMood;
  sleep_hours: number;
  water_glasses: number;
  stress_level: number;
  energy_level: number;
  soreness_level: number;
  client_notes: string;
}>;

export type SubscriptionMetrics = {
  mrr_inr: number;
  arr_inr: number;
  arpu_inr: number;
  paying_studios: number;
  states: {
    suspended: number; on_trial: number; trial_lapsed: number;
    active: number; lapsed: number; frozen: number;
    expired: number; cancelled: number; total: number;
  };
  plan_distribution: {
    code: string; name: string; price_inr: number; duration_months: number;
    studios: number; mrr_inr: number;
  }[];
  /** rate_pct is null when no trial has started yet — not 0%. */
  trial_conversion: { started: number; converted: number; rate_pct: number | null };
  /**
   * Cancellations, counted from activity_log where they are actually written.
   *
   * cancelled_30d/90d are FLOWS; currently_cancelled is a STOCK that only ever
   * rises. They are named apart because presenting the stock as churn is the
   * usual way this metric gets faked.
   *
   * rate_30d_pct is null, never 0, when nobody is paying — a platform with no
   * paying studios has no churn rate, and 0% would read as "nobody is leaving".
   */
  churn: {
    cancelled_30d: number; cancelled_90d: number;
    currently_cancelled: number; rate_30d_pct: number | null;
  };
  founders: {
    granted: number; limit: number; slots_remaining: number;
    locked_value_inr: number; highest_number: number | null;
  };
  revenue_trend: { label: string; month: string; revenue_inr: number; payments: number; refunded_inr: number }[];
  growth: { label: string; month: string; new_studios: number }[];
};
export type SubPayment = {
  id: string; plan_code: string | null; amount_inr: number; method: string | null;
  reference: string | null; status: string; period_start: string | null; period_end: string | null;
  recorded_by_name: string | null; refunded_at: string | null; notes: string | null; created_at: string;
};
export type SubInvoice = {
  id: string; invoice_number: string; plan_code: string | null; amount_inr: number;
  period_start: string | null; period_end: string | null; status: string; issued_at: string;
};
export type SubEvent = { id: string; event: string; data: unknown; actor_name: string | null; created_at: string };
export type SubDetail = {
  organization: {
    id: string; name: string; slug: string; status: string; subscription_status: string;
    effective_state: string; allowed: boolean; trial_ends_at: string | null;
    current_period_start: string | null; current_period_end: string | null;
    plan_code: string | null; plan_name: string | null; client_limit: number | null;
    is_founder: boolean; founder_number: number | null; locked_price_inr: number | null;
    trial_days_left: number | null; period_days_left: number | null;
  };
  payments: SubPayment[]; invoices: SubInvoice[]; events: SubEvent[];
};
export type SubscriptionStatus = {
  subscription_status: string | null; state: string; allowed: boolean; reason: string | null;
  trial_ends_at?: string | null; current_period_start?: string | null; current_period_end?: string | null;
  trial_days_left?: number | null; period_days_left?: number | null; renewal_due?: boolean;
  plan?: { code: string; name: string; duration_months: number; price_inr: number } | null;
  /** Seat usage. Counts ACTIVE clients only — archiving frees a slot. */
  client_limit?: number | null; client_count?: number;
  client_remaining?: number | null; at_client_limit?: boolean;
  /** A downgrade queued for the end of the current period; null when none. */
  pending_change?: {
    plan_code: string; plan_name: string;
    client_limit: number | null; effective_at: string;
  } | null;
  is_founder?: boolean; founder_number?: number | null; locked_price_inr?: number | null;
};

/**
 * Result of previewing a coupon. `reason` is a ready-to-display rejection
 * message when `valid` is false.
 */
export type CouponValidation = {
  valid: boolean;
  reason: string | null;
  coupon?: {
    id: string; code: string; description: string | null;
    discount_type: 'percent' | 'fixed'; discount_value: number;
  };
  discount_inr?: number;
  net_amount_inr?: number;
  gross_amount_inr: number;
};

/** A coupon as managed by the platform operator. */
export type Coupon = {
  id: string; code: string; description: string | null;
  discount_type: 'percent' | 'fixed'; discount_value: number;
  max_discount_inr: number | null; min_amount_inr: number | null;
  applies_to_plans: string[] | null;
  max_redemptions: number | null; max_per_org: number;
  valid_from: string | null; valid_until: string | null;
  is_active: boolean; created_by_name: string | null; created_at: string;
  /** Derived from the redemption ledger, never a stored counter. */
  times_redeemed: number; total_discount_inr: number;
};

/** Priced preview of a plan change, before anything is charged or scheduled. */
export type PlanChangeQuote = {
  direction: 'upgrade' | 'downgrade' | 'renewal' | 'activation';
  /** Upgrades apply now; downgrades wait for the period to end. */
  immediate: boolean;
  current_plan: { code: string; name: string; client_limit: number | null } | null;
  new_plan: { code: string; name: string; client_limit: number | null; duration_months: number };
  new_plan_price_inr: number;
  /** Unused value of the current period, credited against an upgrade. */
  proration_credit_inr: number;
  amount_due_inr: number;
  is_launch_price: boolean;
  founder_locked: boolean;
  effective_at: string | null;
  active_clients: number;
  new_client_limit: number | null;
  /** How many active clients exceed the target plan's limit (0 when fine). */
  over_limit_by: number;
  warning: string | null;
};

// ── AI types ────────────────────────────────────────────────────────────────

export type AiConversation = {
  id: string;
  title: string | null;
  client_id: string | null;
  pinned?: boolean;
  last_message?: string | null;
  message_count?: number;
  created_at: string;
  updated_at: string;
};

export type AiMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
  created_at: string;
};

export type AiUsageStats = {
  requests_this_hour: string;
  requests_today: string;
  tokens_today: string;
  requests_30d: string;
  tokens_30d: string;
  fallback_count_30d: string;
};

export type AiModelStat = {
  model: string;
  provider: string;
  intent_type: string;
  requests: string;
  tokens_total: string;
  requests_today: string;
  avg_latency_ms: number;
  fallback_count: string;
};

export type AiHealthResponse = {
  configured: boolean;
  engine?: AiEngineName;
  active_engine?: AiEngineName;
  state?: string;
  reason?: string;
  overall?: string;
  models: {
    primary:   { model: string; status: string; latency_ms?: number; error?: string };
    secondary?: { model: string; status: string; latency_ms?: number; error?: string };
    fallback?:  { model: string; status: string; latency_ms?: number; error?: string };
  };
};

export type AiProviderSettings = {
  engine?: AiEngineName;
  active_engine?: AiEngineName;
  provider: string;
  configured: boolean;
  base_url: string | null;
  key_source?: string | null;
  problem?: string | null;
  models: { primary: string; secondary: string | null; fallback: string | null };
};

export type AiKnowledgeDocument = {
  id: string;
  title: string;
  category: 'sop' | 'guide' | 'policy';
  filename: string;
  mime_type: string;
  file_size_bytes: number;
  status: 'processing' | 'ready' | 'failed';
  error_message?: string | null;
  chunk_count: number;
  uploaded_by_name?: string | null;
  created_at: string;
};

/**
 * A workout generation request.
 *
 * `client_id` is the only required field, and the only one that identifies
 * anybody: the server resolves age, gender, weight, height, goal, experience
 * and training days from that client's own record, names the column each came
 * from, and reports the ones it could not find rather than filling them in.
 *
 * Every other field here is OPTIONAL and means one specific thing: the trainer
 * is stating a value the studio does not hold, for this generation only. The
 * server consults them solely where its own lookup found nothing, never
 * overrides a recorded value with them, and marks whatever they supply as
 * `stated` in the response and in the generation ledger.
 *
 * They are not defaults and must never be sent as such. This card used to post
 * height 175, weight 75, gender male, experience beginner, age 30 and four
 * training days for every client whose record was thin, and the prompt printed
 * all six under the heading CLIENT AUTHORITATIVE DATA.
 */
export type AiWorkoutParams = {
  client_id: string;
  /**
   * Which action the trainer asked for when the client is already on a
   * programme. Not a client fact and not spoofable — the server refuses with
   * 409 ACTIVE_PROGRAM rather than choosing, because both defaults are wrong:
   * silently creating duplicates programmes, and silently adapting would stop
   * a trainer ever starting a new block.
   */
  mode?: 'new' | 'adapt';
  /**
   * The trainer's explicit override for a client with no PAR-Q on file. The
   * route answers 409 CLEARANCE_REQUIRED until this is true, and records the
   * decision — nobody may generate an unscreened programme by accident.
   */
  acknowledge_unscreened?: boolean;
  age?: number;
  gender?: string;
  weight_kg?: number;
  height_cm?: number;
  goal?: string;
  experience_level?: string;
  injuries?: string;
  equipment?: string;
  training_days?: number;
  duration_weeks?: number;
};

export type AiWorkoutExercise = {
  name: string;
  sets: number;
  reps: string;
  tempo: string;
  rest_seconds: number;
  notes?: string;
};

export type AiWorkoutDay = {
  name: string;
  focus: string;
  /** The whole session including warm-up and cool-down, when the model stated it. */
  estimated_minutes?: number;
  exercises: AiWorkoutExercise[];
};

export type AiWorkoutPlan = {
  name: string;
  description: string;
  goal: string;
  level: string;
  weeks: number;
  days_per_week: number;
  equipment: string[];
  /** Ordered steps as the prompt asks for, or one string from older prompts. */
  warm_up: string | string[];
  mobility?: string[];
  cool_down: string | string[];
  progression_notes: string;
  weekly_schedule: Record<string, AiWorkoutDay>;
  nutrition_notes: string;
};

/**
 * What the rules decided about the client this plan was written for.
 *
 * Returned alongside every generated plan so a trainer approving it can see
 * the provenance — which exercises were excluded and why, and whether the
 * client had been screened at all — rather than taking the plan on faith.
 */
export type AiGenerationScreen = {
  gate: { status: string; cleared: boolean; risk_level: string | null; assessed_on: string | null };
  screened: boolean;
  sources: string[];
  constraints: Array<{
    verdict: 'block' | 'caution'; region: string | null; label: string | null;
    source: string; evidence: string; note: string | null;
  }>;
  excluded_exercises: Array<{ name: string; reasons: string[] }>;
  /**
   * Findings the rules deliberately refuse to program around, because doing so
   * would be a medical decision. Carried separately from `constraints` for
   * that reason and rendered separately too.
   */
  referrals: Array<{ source: string; evidence: string; note: string }>;
  not_assessed: string[];
};

/** Rule breaches found in the model's own output. Facts, not opinions. */
export type AiGenerationAudit = {
  violations: Array<{ severity: string; rule: string; detail: string; exercise?: string; where?: string | string[] }>;
  unverified: Array<{ day: string; position: number; name: string }>;
  counts: { exercises: number; verified: number; critical: number; major: number; minor: number };
  revised: boolean;
};

/**
 * One client fact, and where it came from.
 *
 * `origin` is the whole point of the type. The generator used to be handed
 * height 175, weight 75, gender male, experience beginner and four training
 * days by the browser whenever a client's record was thin, and printed them
 * under a heading that read CLIENT AUTHORITATIVE DATA. Nothing downstream —
 * the plan, the trainer, the ledger — could tell those apart from a
 * measurement somebody had actually taken.
 *
 *   recorded  the studio's database holds it, and `source` names the column
 *   stated    the trainer typed it for this one generation, knowing it is
 *             not on file
 *   missing   nobody holds it; the model was told NOT RECORDED and
 *             instructed not to infer one
 */
export type AiProgramState =
  | { active: false }
  | {
    active: true;
    plan_id: string | null;
    plan_name: string | null;
    started_on: string | null;
    duration_weeks: number | null;
    current_week: number | null;
    weeks_remaining: number | null;
    planned_days_per_week: number | null;
    sessions_completed_in_window: number;
    progress_pct: number | null;
    expired: boolean;
  };

export type AiAssessmentStaleness = {
  section: string;
  /** YYYY-MM-DD the section was last assessed. */
  as_of: string;
  age_days: number;
  /** How long that section is treated as current. */
  stale_after_days: number;
};

export type AiClientFact = {
  value: string | number | null;
  /** The column it came from, e.g. 'pt_clients.sessions_per_week'. Null when missing or stated. */
  source: string | null;
  origin: 'recorded' | 'stated' | 'missing';
};

export type AiClientFactField =
  | 'age' | 'gender' | 'weight_kg' | 'height_cm'
  | 'goal' | 'experience_level' | 'training_days' | 'equipment';

/**
 * How much of this client the studio actually knows.
 *
 * `blocking` is the subset of `missing` without which a programme cannot be
 * written at all — goal, experience level and training days. The generator
 * answers 422 rather than inventing them.
 */
export type AiGenerationDataQuality = {
  recorded: Array<{ field: AiClientFactField; source: string }>;
  stated: Array<{ field: AiClientFactField }>;
  missing: Array<{ field: AiClientFactField; blocking: boolean }>;
  /**
   * Facts two of the studio's own records disagree about.
   *
   * Precedence still decides — something has to, and a deterministic rule beats
   * a model guessing — but the choice is no longer invisible. `chosen` is what
   * the programme was written to; `rejected` is what the other records say.
   */
  conflicting: Array<{
    field: AiClientFactField;
    chosen: { source: string; value: string | number };
    rejected: Array<{ source: string; value: string | number }>;
  }>;
  blocking: AiClientFactField[];
  completeness_pct: number;
};

/**
 * What the generator would be told, without generating anything.
 *
 * Read before the trainer presses the button, so the answer to "what is the AI
 * using?" arrives before the plan rather than after it.
 */
export type AiWorkoutContext = {
  client: { id: string; name: string };
  facts: Record<AiClientFactField, AiClientFact>;
  data_quality: AiGenerationDataQuality;
  safety: {
    gate: { status: string; [k: string]: unknown };
    may_program: boolean;
    screened: boolean;
    sources_present: string[];
    constraints: number;
    /** Sections nobody has ever assessed. */
    not_assessed: string[];
    /**
     * Sections on file but older than a trainer should silently trust.
     *
     * A third state, not a synonym for either of the others: real evidence
     * whose age is itself a fact. An absent finding in a stale screen means
     * "nothing was wrong then", not "nothing is wrong now".
     */
    stale: AiAssessmentStaleness[];
  } | null;
  /**
   * Where this client currently IS inside their programme.
   *
   * The week comes from the same function the session engine uses to decide
   * which week's prescription a logged session resolves against, so the number
   * here, the number the generator reads and the number Today's Session shows
   * are one answer rather than three.
   *
   * `expired` is its own state: a block that ran out last month is a client who
   * needs the NEXT one, which is a different conversation from a client who
   * never had one.
   */
  current_program: AiProgramState;
  training_history: { has_history: boolean; window_weeks: number } | null;
  /**
   * What the diet generator would still refuse for, resolved by the server
   * from the same function the generator calls. Absent on an older server,
   * which is "unknown", not "nothing missing".
   */
  diet?: { missing: string[] };
};

/**
 * How one generation related to the versioned, approved MPTS knowledge corpus.
 *
 * Sent in the terminal SSE event of every grounded generator (workout, diet,
 * progress, fitness testing) and frozen into the server-side generation
 * ledger. A grounded generation that arrives WITHOUT this block is a client
 * running against an outdated server, and unknown-grounding must not render
 * as verified — that is why `grounding` is optional in the result types.
 */
export type AiKnowledgeGrounding = {
  status: 'ok' | 'empty' | 'unavailable' | 'stale' | 'skipped';
  /** The exact approved corpus this generation can be traced to (`mpts-v…`). */
  corpus_version: string | null;
  /** What the deterministic citation validator concluded about the FINAL plan. */
  validation_status: 'ok' | 'no_citations' | 'invalid_citations';
  citations_claimed: number;
  citations_accepted: number[];
  citations_rejected: number[];
  /** Titles of the corpus documents the evidence was drawn from. */
  sources: string[];
  /**
   * Diet only: whether the save route's own normaliser accepted the streamed
   * plan. False means "Save & assign" will refuse it as-is.
   */
  structure_ok?: boolean;
};

export type AiWorkoutGenerationResult = {
  data: AiWorkoutPlan;
  model: string;
  tier: string;
  used_fallback: boolean;
  /**
   * The ledger row this generation was recorded as. Sent back when the trainer
   * saves the plan, which is what lets the engine compare what it proposed
   * against what they kept. Null when the ledger write failed — generation is
   * never blocked on its own bookkeeping.
   */
  generation_id: string | null;
  /** Which facts were recorded, which the trainer stated, and which nobody holds. */
  data_quality?: AiGenerationDataQuality;
  /** Whether this was a new block or the next weeks of one already running. */
  mode?: 'new' | 'adapt';
  program?: AiProgramState;
  audit?: AiGenerationAudit;
  quality?: { score: number; max: number; components: Record<string, number>; basis: string };
  critique?: Array<{ severity: string; point: string; because: string }>;
  critique_verdict?: string | null;
  screen?: AiGenerationScreen;
  /** How the approved MPTS corpus was used (see AiKnowledgeGrounding). */
  grounding?: AiKnowledgeGrounding;
};

/**
 * The result of saving a proposal as a real programme.
 *
 * `unresolved` is part of SUCCESS, not an error. An exercise the library does
 * not hold cannot be stored at all — workout_exercises.exercise_id is NOT NULL
 * — and roughly one generated name in eight is in that position, so the
 * trainer is told which to add in the builder rather than discovering a short
 * session later.
 */
export type SavedFromGeneration = {
  message: string;
  plan_id: string;
  client_id: string;
  name: string;
  saved: number;
  unresolved: Array<{ day: string; position: number; name: string; reason: string }>;
  unknown_days: string[];
  /**
   * Whether the plan was actually assigned to the client — i.e. whether it is
   * LIVE. Accepting a proposal used to write a plan and assign it to nobody,
   * which meant it never appeared on Today and no logged session could ever be
   * attributed back to the proposal that produced it.
   *
   * Optional because a server that predates that fix sends neither field, and
   * an absent answer must not render as a confident "yes".
   */
  assigned?: boolean;
  assignment_id?: string | null;
  /**
   * Programmes this save retired so the new one is the client's current block.
   * Zero is the first-assignment case; above zero is normal for a client who
   * was already on a programme.
   */
  retired_assignments?: number;
  /**
   * How many OTHER programmes this client is already active on. Above zero,
   * the session log can no longer link a new session to one plan by itself —
   * it does that only when there is exactly one active assignment — so the
   * trainer has to pick. Reported so they can, rather than guessed at.
   */
  other_active_assignments?: number;
  /**
   * Alternatives the proposal offered that were not stored: either the name
   * does not resolve to a library row, or the frozen audit excluded it for
   * this client. Returned so a trainer does not discover a missing option by
   * opening the plan. Absent on a server that predates it.
   */
  dropped_alternatives?: Array<{ name: string; reason: string }>;
  /**
   * Missing or stale screening paperwork. Saving assigns the plan, so the
   * server runs the same PAR-Q / consent gate as /workouts/assign: a hard
   * block is a 403 with the reason, and anything short of that comes back
   * here for the trainer to act on.
   */
  screening_warnings?: string[];
};

/**
 * A diet generation request.
 *
 * Same contract as AiWorkoutParams: `client_id` identifies the client and the
 * server resolves the rest from their record. The optional fields are values a
 * trainer is stating because the studio does not hold them — never defaults
 * for the browser to invent.
 *
 * Unlike a workout, a diet genuinely cannot be written without body metrics:
 * they set the calorie target. So where the workout generator programs around
 * a missing height, this one answers with the field list and the trainer fills
 * it in.
 */
export type AiDietScheduleSlot = {
  slot: string;
  label: string;
  time: string;
  day_offset: 0 | 1;
  calorie_share: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
};

export type AiDietCalculation = {
  version: string;
  bmr_kcal: number | null;
  tdee_kcal: number | null;
  calorie_target: number | null;
  activity_multiplier: number | null;
  calorie_adjustment_pct: number | null;
  macros: { protein_g: number; carbs_g: number; fat_g: number };
  fiber_g: number | null;
  water_ml: number | null;
  target?: {
    weight_kg: number | null;
    body_fat_pct: number | null;
    delta_kg: number | null;
    direction: 'loss' | 'gain' | null;
    weekly_rate_kg: number | null;
    timeline_weeks: number | null;
    target_date: string | null;
    aggressive: boolean;
  } | null;
  reconciled?: boolean;
  warnings: { code: string; message: string }[];
  missing?: string[];
};

export type AiDietValidation = {
  ok: boolean;
  blockers: string[];
  warnings: string[];
  checks: { id: string; status: string; detail?: string }[];
};

export type AiDietGenerationResult = {
  data: AiDietPlan;
  model: string;
  tier: string;
  used_fallback: boolean;
  grounding?: AiKnowledgeGrounding;
  generation_id: string | null;
  calculation: AiDietCalculation;
  schedule: AiDietScheduleSlot[];
  validation: AiDietValidation;
  prompt_version: string;
};

export type AiDietParams = {
  client_id: string;
  age?: number;
  gender?: string;
  weight_kg?: number;
  height_cm?: number;
  activity_level?: string;
  goal?: string;
  dietary_preferences?: string;
  allergies?: string;
  budget?: string;
  meal_frequency?: number;
  target_weight_kg?: number;
  workout_time?: string;
  workout_duration_minutes?: number;
  food_culture?: 'indian' | 'western' | 'mixed';
  regional_cuisines?: string[];
  dietary_pattern?: 'vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan';
  meal_timing_preference?: 'early' | 'standard' | 'late' | 'no_preference';
};

export type AiDietFood = {
  name: string;
  /** Number once the engine runs; older previews and legacy saves carry '60 g'. */
  quantity: number | string;
  unit?: string;
  grams?: number | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number | null;
  food_id?: string | null;
  nutrition_source?: 'reference' | 'model';
};

export type AiDietMeal = {
  name: string;
  time: string;
  slot?: string;
  day_offset?: 0 | 1;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number | null;
  foods: AiDietFood[];
};

export type AiDietPlan = {
  name: string;
  description: string;
  goal: string;
  total_calories: number;
  macros: { protein_g: number; carbs_g: number; fat_g: number };
  fiber_g?: number | null;
  meal_frequency: number;
  meals: AiDietMeal[];
  grocery_list: { category: string; items: string[] }[];
  supplements: { name: string; dose: string; timing: string; reason: string }[];
  hydration_ml: number;
  notes: string;
};

export type AiProgressRisk = {
  risk: string;
  severity: 'low' | 'medium' | 'high';
  action: string;
};

export type AiProgressRec = {
  priority: number;
  action: string;
  rationale: string;
};

export type AiProgressAnalysis = {
  summary: string;
  period_analysed: string;
  wins: string[];
  weight_trend: { direction: string; change_kg: number; insight: string };
  strength_trend: { direction: string; insight: string; highlight: string };
  attendance_trend: { rate_pct: number; insight: string };
  risks: AiProgressRisk[];
  recommendations: AiProgressRec[];
  next_month_strategy: string;
  motivation_message: string;
};

// Server-counted provenance companions to the model's prose (additive on
// the SSE done payload). The client renders counts and the weight chart
// from these, never from model-emitted numbers.
export type AiProgressDataCounts = {
  assessments: number;
  checkins: number;
  strength_logs: number;
  goals: number;
  /** Optional so a frontend deployed ahead of the backend still renders. */
  sessions?: number;
  photos?: number;
};

export type AiWeightPoint = { date: string; weight_kg: number };

export type AiFitnessTestRisk = {
  flag: string;
  severity: 'low' | 'medium' | 'high';
  action: string;
};

export type AiFitnessTestRec = {
  priority: number;
  focus_area: string;
  action: string;
  rationale: string;
};

export type AiFitnessTestAnalysis = {
  summary: string;
  overall_assessment: string;
  strengths: string[];
  areas_to_improve: string[];
  risk_flags: AiFitnessTestRisk[];
  recommendations: AiFitnessTestRec[];
  suggested_next_test_focus: string;
  motivation_message: string;
};

export type AiPostureExercise = {
  exercise: string;
  target_muscle?: string;
  region?: string;
  duration?: string;
  sets?: string;
  reps?: string;
  hold?: string;
  resistance?: string;
  tempo?: string;
  rest?: string;
  frequency?: string;
  instructions?: string;
};

export type AiPostureInsights = {
  summary: string;
  potential_patterns: {
    pattern: string;
    observations: string[];
    muscles_involved: string[];
    confidence: 'low' | 'medium' | 'high';
    rationale: string;
  }[];
  mobility: AiPostureExercise[];
  activation: AiPostureExercise[];
  strengthening: AiPostureExercise[];
  training_modifications: string[];
  follow_up: string[];
  safety_note: string;
};

export type AiBusinessInsights = {
  summary: string;
  period: string;
  kpis: { mrr: number | null; renewal_rate_pct: number | null; active_share_pct: number | null; avg_session_utilisation_pct: number | null; revenue_per_trainer: number | null };
  trends: { metric: string; direction: string; change_pct: number | null; insight: string }[];
  opportunities: { opportunity: string; estimated_impact: string; effort: string }[];
  risks: { risk: string; severity: string; recommended_action: string }[];
  recommendations: { priority: number; action: string; rationale: string; timeframe: string }[];
  executive_summary: string;
};

// Studio actuals the backend sends beside the model's prose (raw_data).
// Every number here is SQL-computed — the verified half of the page.
export type AiBusinessRawData = {
  period: { from: string; to: string };
  revenue: { total_revenue: number; total_payments: number };
  members: { active_members: number; inactive_members: number; new_members_period: number };
  sessions: { total_sessions: number; active_clients: number };
  trainers: { trainer_name: string; active_clients: number; month_revenue: number; total_revenue: number }[];
  renewals: { renewal_rate: number | null; active_share_pct: number | null; expired_cohort: number; renewed_of_cohort: number; total_renewals: number; renewal_revenue: number };
  outstanding_dues: { clients_with_dues: number; total_dues: number };
  revenue_per_trainer: number | null;
  utilisation_pct: number | null;
  monthly_revenue: { month_num: number; month_name: string; revenue: number; payment_count: number }[];
};

// ── Training brief ──────────────────────────────────────────────────
//
// Everything needed to write a client a programme, assembled from the six
// assessments that already exist. Every section carries `present` and its own
// `as_of` on purpose: a brief that hides its gaps gets designed against as
// though it were complete, and a capacity score from March is not the same
// claim as one from last week.

export interface BriefSectionBase { present: boolean; as_of?: string | null }

export interface BriefReadiness extends BriefSectionBase {
  risk_level?: string | null;
  risk_message?: string | null;
  gate_status?: string | null;
  flagged_answers?: number | null;
  current_health?: string[];
  past_history?: string[];
  blood_group?: string | null;
  notes?: string | null;
}

export interface BriefBody extends BriefSectionBase {
  height_cm?: number | null; weight_kg?: number | null; bmi?: number | null;
  bmi_category?: string | null;
  body_fat_pct?: number | null; lean_mass_kg?: number | null;
  waist_cm?: number | null; waist_iliac_cm?: number | null; waist_risk?: string | null;
  waist_hip_ratio?: number | null; whr_risk?: string | null;
  resting_hr?: number | null; rhr_category?: string | null;
  resting_spo2?: number | null; spo2_category?: string | null;
  bp?: string | null; bp_category?: string | null; vitals_safety?: string | null;
}

export interface BriefScore { score: number | null; category: string | null; vo2_max?: number | null; /** The step's measured maximum; absent on briefs from older servers. */ max?: number | null }

export interface BriefCapacity extends BriefSectionBase {
  overall?: number | null;
  bp?: BriefScore; anthropometric?: BriefScore; bodyComposition?: BriefScore;
  strength?: BriefScore; cardio?: BriefScore; endurance?: BriefScore; flexibility?: BriefScore;
}

/** One joint that came back painful or restricted — never a healthy one. */
export interface MobilityFinding {
  region: string;
  /** Different remedies: restricted means regress the movement, pain means remove it. */
  pain: boolean;
  restriction: boolean;
  score: number | null;
}

export interface BriefLimitations extends BriefSectionBase {
  posture?: { as_of: string | null; risk_level: string | null; issues: string[]; notes: string | null } | null;
  mobility?: { as_of: string | null; category: string | null; score: number | null; findings: MobilityFinding[]; notes: string | null } | null;
  injuries?: string | null;
  has_asymmetry?: boolean | null;
}

export interface BriefLifestyle extends BriefSectionBase {
  experience_level?: string | null; years_training?: number | null;
  sleep_hours?: number | null; sleep_quality?: string | null;
  stress_level?: string | null; occupation_type?: string | null;
  mental_health_perception?: number | null; stress_management_techniques?: string[];
  activity_level?: string | null; daily_steps?: string | null;
  energy_level?: string | null; recovery_quality?: string | null;
  recovery_risk?: string | null; lifestyle_score?: number | null; notes?: string | null;
}

export interface BriefGoal extends BriefSectionBase {
  goal_type?: string | null; priority?: string | null; description?: string | null;
  target_weight?: number | null; target_body_fat?: number | null; target_date?: string | null;
  commitment_level?: string | null; motivation_level?: string | null;
  challenges?: string[]; estimated_weeks?: number | null;
}

export interface BriefHistory extends BriefSectionBase {
  plan_id?: string; plan_name?: string; started_on?: string | null;
  duration_weeks?: number | null; days_per_week?: number | null; progress_pct?: number | null;
  sessions_last_4_weeks?: number; completed_last_4_weeks?: number;
}

export interface TrainingBrief {
  client: { id: string | null; name: string | null; gender: string | null; age: number | null; goal: string | null; notes: string | null };
  sections: {
    readiness: BriefReadiness; body: BriefBody; capacity: BriefCapacity;
    limitations: BriefLimitations; lifestyle: BriefLifestyle;
    goal: BriefGoal; history: BriefHistory;
  };
  /** Section keys with no data. Named, not omitted. */
  missing: string[];
  completeness_pct: number;
}

/* ── Client 360 ───────────────────────────────────────────────────────────
   One read for the trainer dashboard. It reuses the brief and snapshot shapes
   rather than restating them, so a change to what a section means reaches both
   surfaces. Every derived number is nullable: absent is not zero. */

export interface Client360Event {
  id: string;
  kind: 'attendance' | 'workout' | 'payment' | 'checkin' | 'assessment' | 'nutrition';
  at: string | null;
  title: string;
  detail: string | null;
}

export interface Client360Payment {
  id: string;
  amount: string | number;
  method: string | null;
  date: string;
  receipt_no: string | null;
  notes: string | null;
}

export interface Client360Package {
  id: string;
  name: string | null;
  total_sessions: number | null;
  used_sessions: number | null;
  remaining_sessions: number | null;
  start_date: string | null;
  end_date: string | null;
}

export interface Client360 {
  generated_at: string;
  client: {
    id: string; name: string; unique_id: string | null;
    gender: string | null; age: number | null;
    mobile: string | null; email: string | null; trainer_name: string | null;
    goal: string | null; injuries: string | null; notes: string | null;
    status: string | null; joined_on: string | null; term_end: string | null;
    days_left: number | null;
  };
  membership: {
    active: boolean;
    plan_name: string | null;
    start_date: string | null;
    end_date: string | null;
    days_left: number | null;
    due_status: string | null;
    current_term_fee: number | null;
    current_term_paid: number | null;
    current_term_balance: number | null;
  };
  kpis: {
    weight_kg: number | null;
    weight_change_kg: number | null;
    weight_change_since: string | null;
    body_fat_pct: number | null;
    bmi: number | null;
    sessions_remaining: number | null;
    attendance_30d: number;
    workout_adherence_pct: number | null;
    nutrition_adherence_pct: number | null;
    outstanding_balance: number | null;
  };
  assessment: {
    present: boolean;
    as_of: string | null;
    readiness: BriefReadiness;
    body: BriefBody;
    capacity: BriefCapacity;
    /** The framework's own denominator; null on older assessments. */
    overall_max: number | null;
    limitations: BriefLimitations;
  };
  training: {
    present: boolean;
    plan_name: string | null;
    started_on: string | null;
    progress_pct: number | null;
    sessions_28d: number;
    completed_28d: number;
    adherence_pct: number | null;
    last_session: { date: string | null; status: string } | null;
  };
  nutrition: {
    present: boolean;
    plan_name: string | null;
    start_date: string | null;
    targets: { calories: number | null; protein_g: number | null; carbs_g: number | null; fats_g: number | null } | null;
    logged_days_7d: number;
    avg_calories_7d: number | null;
    adherence_pct: number | null;
  };
  attendance: {
    last_30d: number;
    last_90d: number;
    recent: { id: string; date: string | null; status: string; method: string | null; check_in_time: string | null }[];
    packages: Client360Package[];
    sessions_remaining: number | null;
  };
  progress: {
    weight_series: { on: string; kg: number; source: string }[];
    measurements: {
      weight_kg: number | null; body_fat_pct: number | null; lean_mass_kg: number | null;
      waist_cm: number | null; as_of: string | null;
    };
  };
  goals: { primary: ClientGoalProgress; detail: BriefGoal };
  notes: { client: string | null };
  finance: {
    recent_payments: Client360Payment[];
    outstanding: number | null;
    due_status: string | null;
  };
  timeline: Client360Event[];
  insights: CoachInsight[];
  alerts: ClientAlert[];
  recovery: ClientRecovery;
  completeness: {
    pct: number;
    missing: string[];
    stale: { section: string; as_of: string; age_days: number; stale_after_days: number }[];
  };
}

/* ── Client snapshot ──────────────────────────────────────────────────────
   What the profile tells a trainer instead of making them remember it.
   Every field is derived from a reading that exists; an absent measurement
   produces an absent card, never a plausible-looking zero. */

export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface ClientAlert {
  id: string;
  severity: AlertSeverity;
  label: string;
  detail: string | null;
  href: string | null;
}

export interface ClientGoalProgress {
  present: boolean;
  goal_type?: string | null;
  target_date?: string | null;
  target_kg?: number | null;
  current_kg?: number | null;
  start_kg?: number | null;
  delta_kg?: number | null;
  remaining_kg?: number | null;
  /** Null when no starting weight was ever recorded — there is no denominator. */
  pct?: number | null;
}

export interface ClientPr {
  exercise: string;
  weight_kg: number;
  reps: number | null;
  achieved_on: string | null;
}

export interface CoachInsight {
  id: string;
  tone: 'good' | 'warn';
  text: string;
  /** The reading this came from. A prompt you cannot trace is one you cannot overrule. */
  because: string;
}

export interface ClientSnapshot {
  alerts: ClientAlert[];
  /** Readiness from weekly check-ins; absent until at least one is recorded. */
  recovery?: ClientRecovery;
  goal: ClientGoalProgress;
  prs: ClientPr[];
  coach: CoachInsight[];
  /** False only before onboarding — nothing measured and no goal set. */
  baseline_done: boolean;
}

/** What the AI coach endpoint returns. `source` says who wrote the lines. */
export interface CoachGeneration {
  insights: CoachInsight[];
  /** 'ai' when a model wrote them; 'derived' when the rule-based ones stood in. */
  source: 'ai' | 'derived';
  model: string | null;
  /** Hash of the readings the answer was written from. */
  facts_key: string;
}

/**
 * A short, advisory read of a client's recent weekly check-ins. Purely
 * informational — nothing behind this endpoint writes to any client record.
 * `available: false` (too little history, the model was unreachable, or its
 * reply didn't parse) means "there is nothing to show", not an error — there
 * is no rule-based substitute for "what changed in the notes", so the card
 * simply doesn't render rather than showing something invented.
 */
export type CheckinInsight =
  | {
      available: true;
      summary: string;
      notable_change: string | null;
      suggested_action: string | null;
      model: string | null;
    }
  | { available: false; reason: string; checkins_count?: number };

/**
 * One active client's weight journey, from their own recorded measurements.
 *
 * `start_weight`, `start_measured_at` and `weight_change` are null when there
 * is no series to compare — fewer than two measuring sessions, or two at the
 * same instant. That is deliberately distinct from a change of 0: "not
 * measured twice yet" and "held their weight" mean opposite things to a coach,
 * and the screen must be able to tell them apart.
 */
export interface TransformationRow {
  id: string;
  client_id: string | null;
  name: string | null;
  photo_url: string | null;
  trainer_name: string | null;
  created_at: string | null;
  measurement_count: number;
  start_weight: number | null;
  current_weight: number | null;
  start_measured_at: string | null;
  current_measured_at: string | null;
  weight_change: number | null;
}

/** One readiness component, 0-100, or null when that question was not answered. */
export interface RecoveryComponents {
  sleep: number | null;
  stress: number | null;
  energy: number | null;
  soreness: number | null;
}

export interface RecoveryWeek { week: string; score: number }

/**
 * Readiness from weekly check-ins.
 *
 * `inputs` of `max_inputs` is deliberately part of the payload: 3 of 4 is a
 * different claim from 4 of 4, and the UI must be able to say which.
 */
export interface ClientRecovery {
  present: boolean;
  score?: number | null;
  band?: 'good' | 'fair' | 'low' | 'poor' | null;
  inputs?: number;
  max_inputs?: number;
  components?: RecoveryComponents;
  as_of?: string | null;
  /** Null until three scored weeks exist — two points is a line through noise. */
  trend?: 'improving' | 'steady' | 'declining' | null;
  weeks: RecoveryWeek[];
}

/* ── AI executable actions ──────────────────────────────────────────────
 * The assistant proposes; the operator confirms; the server executes. These
 * three types are the three steps.
 */

export interface AiActionSummary {
  id: string;
  title: string;
  /** True when running this sends something to real clients. The confirm
   *  screen keys its warning off this, so it must not be optimistic. */
  outward: boolean;
}

export interface AiActionPlan {
  plan_id: string;
  action_id: string;
  title: string;
  description: string;
  outward: boolean;
  /** How many people will actually be messaged. */
  count: number;
  preview: Array<{ name: string; detail: string }>;
  sample_message: string | null;
  /** Shown BEFORE confirming — an unconfigured channel belongs here, not in
   *  the results afterwards. */
  warnings: string[];
  truncated: boolean;
  expires_at: string;
}

export interface AiActionResult {
  /** Counts by delivery status. `sent` is the only one that means a message
   *  left the building; `not_configured` and `failed` are reported as
   *  themselves. */
  tally: Record<string, number>;
  sent: number;
  total: number;
  warnings: string[];
  results: Array<{ id: string; name: string; status: string; error: string | null }>;
}

// ── Command Centre Phase 5 — platform KPIs, tenancy health, studio 360, search ──
// tenancy, studios, search}.js exactly. If a field name drifts in the backend,
// the compile error points here, not at a render that just shows "undefined".
//
// Critical rule from the brief: search results MUST carry `org_id` so the UI
// cannot render "Acme Fitness" without showing the org. The PlatformSearchResult
// interface enforces that structurally.

/** GET /api/platform/overview/kpis — home-screen numbers. */
export interface PlatformKpis {
  business: {
    total_studios: number;
    active_studios: number;
    pending_studios: number;
    suspended_studios: number;
    trial_studios: number;
    total_owners: number;
    total_trainers: number;
    total_clients: number;
    active_clients: number;
    new_clients_30d: number;
  };
  platform_revenue: {
    /** Cash collected in the last 30 days. Kept as mrr_inr too, for old
     *  consumers — it is NOT the run-rate; SubscriptionMetrics.mrr_inr is. */
    mrr_inr: number;
    collected_30d_inr: number;
    active_subscriptions: number;
    trial_subscriptions: number;
    expiring_in_7d: number;
  };
  operations: {
    failed_payments_30d: number;
  };
  /** Live system alerts (open or acknowledged). high = warning, medium = timeout. */
  security: {
    critical_alerts: number;
    high_alerts: number;
    medium_alerts: number;
  };
}

/** Per-section status. Each is independent — one WARNING does not cascade. */
export type TenancySectionStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';

/**
 * GET /api/platform/tenancy-health — five honest lines.
 *
 * Rewritten against what tenancy.js actually returns. The previous types
 * (policy_count/org_scoped_count/note, attempts_30d, open/high, a paged
 * orphans object) described a response that never existed; nothing rendered
 * this data, so nothing noticed until the Tenancy page was built on it.
 */
export interface TenancyHealth {
  isolation: {
    status: TenancySectionStatus;
    last_run: { id: number; ran_at: string; by_user_name: string | null; passed: boolean; total_tests: number; failed_tests: number; duration_ms: number } | null;
    reason: string;
  };
  rls: { status: TenancySectionStatus; policy_count: number; reason: string };
  orphans: { status: TenancySectionStatus; total: number; breakdown: TenancyOrphanRow[]; reason: string };
  cross_tenant: { status: TenancySectionStatus; attempts_24h: number; reason: string };
  known_gaps: { status: TenancySectionStatus; open_count: number; reason: string };
}

/** GET /api/platform/tenancy/orphans — rows with no organization, per table. */
export interface TenancyOrphanRow {
  table: string;
  count: number;
}
export type TenancyOrphans = TenancyOrphanRow[];

/** GET /api/platform/tenancy/cross-tenant-attempts — from activity_log. */
export interface TenancyAttemptRow {
  id: string;
  user_id: string | null;
  user_name: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

/** GET /api/platform/tenancy/known-gaps. */
export interface TenancyKnownGap {
  table_name: string;
  reason: string;
  severity: 'high' | 'medium' | 'low';
  added_at: string;
  verified_at: string | null;
  closed_at: string | null;
}

/** POST /api/platform/tenancy/run-isolation-tests. */
export interface TenancyIsolationTestCase {
  name: string;
  passed: boolean;
  detail: unknown;
}

export interface TenancyIsolationRunResult {
  id: number;
  ran_at: string;
  passed: boolean;
  total_tests: number;
  failed_tests: number;
  duration_ms: number;
  tests: TenancyIsolationTestCase[];
  cleanup_failed: boolean;
}

/** GET /api/platform/studios/:id/health. */
export interface StudioHealth {
  organization: { id: string; name: string; status: string };
  activity: {
    status: TenancySectionStatus;
    total_events_24h: number;
    error_events_24h: number;
  };
  logins: {
    status: TenancySectionStatus;
    success_24h: number;
    failed_24h: number;
  };
  storage: { object_count: number };
  subscription: { status: string; ends_at: string | null; plan_code: string } | null;
}

/** GET /api/platform/studios/:id/memberships. */
export interface StudioMembership {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  paid_amount: number | null;
  balance_amount: number | null;
  plan_name: string | null;
}

export interface StudioMemberships {
  data: StudioMembership[];
  total: number;
  limit: number;
  offset: number;
}

/** GET /api/platform/studios/:id/pt-revenue. */
export interface StudioPtRevenue {
  total_collected: number;
  total_outstanding: number;
  collected_30d: number;
  collected_90d: number;
  collected_365d: number;
  active_memberships: number;
  expired_memberships: number;
}

/** GET /api/platform/search — global ⌘K results.
 *  `org_id` is REQUIRED on every result. The backend never returns a row
 *  without it, and this interface makes the type system refuse one too. */
export type PlatformSearchKind =
  | 'studio' | 'owner' | 'trainer' | 'client'
  | 'subscription' | 'invoice' | 'audit';

export interface PlatformSearchResult {
  kind: PlatformSearchKind;
  id: string;
  /** Always present. Frontend cannot render this result without knowing the org. */
  org_id: string | null;
  title: string;
  subtitle: string;
  status?: string;
  url: string;
}

export interface PlatformSearchResponse {
  data: PlatformSearchResult[];
  query: string;
  kinds: PlatformSearchKind[];
  total: number;
}

// ── Roster signals ─────────────────────────────────────────────────────────
//
// GET /api/pt-os/signals. The one read in pt-os that is about the whole
// roster rather than one client: what the studio's data says without anybody
// opening a profile to ask.
//
// The shapes below are the server's, unchanged. In particular `severity` is
// three values and not a boolean, because the sweep deliberately separates a
// client who is paying and absent (chase them) from one whose term simply
// finished (a different conversation). Collapsing those two into one list is
// the failure this endpoint was built to avoid, and a type that allowed it
// would invite it back.

export type RosterSignalSeverity = 'critical' | 'warning' | 'info';

/** One finding about one client: what, on what evidence, and what to do. */
export interface RosterSignal {
  id: string;
  severity: RosterSignalSeverity;
  /** Plain-language finding, already written for a trainer to read aloud. */
  headline: string;
  /** The readings behind it. Never rephrased client-side — it is the audit trail. */
  evidence: string;
  recommendation: string;
  /** Present on the silence signals only. */
  days_quiet?: number;
}

/** Where this client stands against what they bought. */
export interface RosterSignalTerm {
  state: 'current' | 'ended' | 'unknown';
  end: string | null;
  days_left: number | null;
}

export interface RosterSignalClient {
  client_id: string | null;
  client_name: string | null;
  term: RosterSignalTerm;
  last_session: string | null;
  days_quiet: number | null;
  signals: RosterSignal[];
  /**
   * Checks that could not be run at all, and why. Carried so "nothing to
   * report" and "nothing could be computed" never render as the same answer.
   */
  unobservable: Array<{ signal: string; reason: string }>;
  worst: RosterSignalSeverity | null;
}

/**
 * The sweep. `clients_detail` holds only the clients with something to say —
 * already sorted worst-first, longest-silence-first by the server, and not to
 * be re-sorted here: two independent sorts of the same data is how two screens
 * end up disagreeing about who needs attention first.
 */
export interface RosterSignalSweep {
  clients: number;
  /** Clients whose paid term is still running. The sweep also reads finished terms. */
  active_clients: number;
  clients_with_signals: number;
  critical: number;
  warning: number;
  info: number;
  by_signal: Array<{ id: string; severity: RosterSignalSeverity; clients: number }>;
  /** Clients for whom no check could be computed at all. */
  not_assessable: number;
  clients_detail: RosterSignalClient[];
}

// ── Churn risk ───────────────────────────────────────────────
//
// Server-computed: every point traces to a reason, and the score on a logged
// follow-up is the score the list showed, never a client-supplied number.
export type ChurnBand = 'critical' | 'high' | 'medium' | 'low';
export interface ChurnReason { code: string; label: string; points: number; }
export interface ChurnRiskRow {
  client_id: string;
  client_name: string;
  score: number;
  band: ChurnBand;
  reasons: ChurnReason[];
  next_action: string;
  last_session: string | null;
  days_quiet: number | null;
  term: { state: 'current' | 'ended' | 'unknown'; end: string | null; days_left: number | null };
  balance_amount: number;
  risk_increased: boolean;
  outcome?: 'contacted' | 'snoozed';
  hide_until?: string;
}
export interface ChurnRiskResult {
  as_of: string;
  assessed: number;
  flagged: number;
  bands: Record<ChurnBand, number>;
  rows: ChurnRiskRow[];
  handled: ChurnRiskRow[];
}
export interface ChurnInsight { summary: string; themes: string[]; this_week: string[]; }

// ── Form review (async video) ────────────────────────────────
//
// A member records a lift; the trainer comments pinned to seconds in the
// clip. The member sees their own history through /api/me, the trainer sees
// the queue through /api/pt-os; both are scoped to the session, never an id
// from the request.
export interface FormCheckComment {
  id: string;
  /** Video position in whole seconds. */
  at_seconds: number;
  body: string;
  created_at: string;
}

export interface MeFormCheck {
  id: string;
  exercise: string;
  note: string | null;
  /** A /uploads/form-checks/... path, served with HTTP Range for seeking. */
  video_url: string;
  status: 'pending' | 'reviewed';
  created_at: string;
  reviewed_at: string | null;
  comments: FormCheckComment[];
}

export interface TrainerFormCheck {
  id: string;
  client_id: string;
  client_name: string;
  exercise: string;
  note: string | null;
  video_url: string;
  status: 'pending' | 'reviewed';
  created_at: string;
  reviewed_at: string | null;
  /** Present in the queue list. */
  comment_count?: number;
  /** Present in the detail read. */
  comments?: FormCheckComment[];
}

// ── Post-session feedback and trainer rating ─────────────────────────────────
//
// One request per completed PT session. `pending` has no answers; `submitted`
// has all five and the server-computed `score` (0–5, two decimals). A trainer
// never writes here — only the owning client submits.
export type SessionFeedbackStatus = 'pending' | 'submitted';
export type TrainerBehaviour = 'excellent' | 'good' | 'average' | 'poor';
export type FormTechnique = 'always' | 'mostly' | 'sometimes' | 'no';
export type WorkoutIntensity = 'perfect' | 'too_easy' | 'too_hard';
export type MotivationGuidance = 'absolutely' | 'somewhat' | 'not_really';

export interface SessionFeedback {
  id: string;
  /** The booked pt_sessions row; null when the request came from the workout log. */
  session_id: string | null;
  /** The workout_sessions row; null when the request came from a booking. */
  workout_session_id: string | null;
  client_id: string;
  trainer_id: string | null;
  completed_at: string;
  status: SessionFeedbackStatus;
  trainer_behaviour: TrainerBehaviour | null;
  form_technique: FormTechnique | null;
  workout_intensity: WorkoutIntensity | null;
  motivation_guidance: MotivationGuidance | null;
  overall_stars: number | null;
  additional_feedback: string | null;
  /** Numeric in the database; node-postgres returns NUMERIC as a string. */
  score: number | string | null;
  submitted_at: string | null;
  session_title: string | null;
  session_date: string;
  start_time: string | null;
  client_name: string;
  trainer_name: string | null;
}

export interface SessionFeedbackInput {
  trainer_behaviour: TrainerBehaviour;
  form_technique: FormTechnique;
  workout_intensity: WorkoutIntensity;
  motivation_guidance: MotivationGuidance;
  overall_stars: number;
  additional_feedback?: string;
}

export interface SessionFeedbackFilters {
  trainer_id?: string;
  client_id?: string;
  from?: string;
  to?: string;
  min_score?: number;
  max_score?: number;
  flagged?: boolean;
  status?: SessionFeedbackStatus | 'all';
  limit?: number;
  offset?: number;
}

export interface SessionFeedbackSummary {
  rated_count: number;
  /** Null when nothing has been rated yet — never a fabricated zero. */
  average_score: number | null;
  five_star_count: number;
  low_rating_count: number;
  pending_count: number;
  distribution: Array<{ stars: number; count: number }>;
  trend: Array<{ month: string; average: number; count: number }>;
}

// ── Hostinger hosting console (platform control plane) ───────────────────────
//
// Everything here is a projection of the official Hostinger API, and the
// upstream payloads are NOT ours: their fields move between revisions. The
// console renders a named subset and reads every one of them defensively
// (see hosting-shared.tsx), so these types name what the CONSOLE reads rather
// than claiming the shape of what the API returns.

/** Where the credential stands. 'unreadable' means stored but undecryptable. */
export type HostingerCredentialState = 'not_configured' | 'not_connected' | 'connected' | 'unreadable';

/**
 * A credential row. The masked value is the last four characters; never the
 * token. `status()` and `connect()` name that field `hint` while
 * `credential/history` names it `token_hint` — both are read, neither is the
 * token.
 */
export interface HostingerCredential {
  id: string;
  label: string | null;
  hint?: string | null;
  token_hint?: string | null;
  token_fingerprint?: string | null;
  status?: string | null;
  readable?: boolean;
  created_at?: string | null;
  rotated_at?: string | null;
  revoked_at?: string | null;
  last_verified_at?: string | null;
  last_verified_status?: string | null;
  last_error?: string | null;
  created_by_name?: string | null;
  revoked_by_name?: string | null;
}

export interface HostingerStatus {
  state: HostingerCredentialState;
  /** Whether HOSTINGER_TOKEN_KEY is present — the key the token is sealed with. */
  key_configured: boolean;
  key_problem?: string | null;
  credential: HostingerCredential | null;
  /** Attached by the status route: the last ten, newest first. */
  history?: HostingerCredential[];
}

/**
 * One read of the estate: the data, or the reason there is none.
 *
 * Slots fail independently by design — one unreachable API area must not blank
 * the whole screen — so every consumer checks `ok` before reading `data`.
 */
export type HostingerSlot<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export type HostingerSafety = 'read' | 'mutate' | 'destructive';

export interface HostingerCatalogueParam {
  in: 'path' | 'query' | 'body';
  name: string;
  required: boolean;
  /** Write-only: the console asks for it at execute time and never stores it. */
  secret?: boolean;
}

export interface HostingerCatalogueOperation {
  id: string;
  method: string;
  path: string;
  group: string;
  summary: string;
  safety: HostingerSafety;
  params: HostingerCatalogueParam[];
}

export interface HostingerCatalogue {
  groups: string[];
  operations: HostingerCatalogueOperation[];
  safetyLabels: Record<HostingerSafety, string>;
  /**
   * The API revision the allow-list was taken from. Present so "the API has no
   * terminal endpoint" is a statement about a named revision, not a claim about
   * today — see SPEC_VERSION in the backend's lib/hostinger/catalog.js.
   */
  spec?: { version: string; source: string };
}

export interface HostingerDashboard {
  cached: boolean;
  /** False when no credential is connected: the screen is then the connect prompt. */
  connected: boolean;
  generated_at: string;
  credential: HostingerStatus;
  websites: HostingerSlot | null;
  domains: HostingerSlot | null;
  vps: HostingerSlot | null;
  orders: HostingerSlot | null;
  subscriptions: HostingerSlot | null;
  payment_methods: HostingerSlot | null;
  firewalls: HostingerSlot | null;
  /** Keyed by website domain. */
  ssl: Record<string, HostingerSlot | undefined>;
  /** Keyed by virtual machine id. */
  resources: Record<string, HostingerSlot | undefined>;
  /**
   * What was actually read. The dashboard samples SSL and metrics rather than
   * walking every website, so "SSL looks fine" must never read as "all of it
   * was checked".
   */
  sampled: {
    ssl_checked: number;
    ssl_total: number;
    metrics_checked: number;
    metrics_total: number;
  };
}

export interface HostingerVpsDetail {
  virtual_machine_id: number;
  machine: HostingerSlot | null;
  actions: HostingerSlot | null;
  backups: HostingerSlot | null;
  snapshot: HostingerSlot | null;
  docker: HostingerSlot | null;
}

export interface HostingerDockerProject {
  virtual_machine_id: number;
  projectName: string;
  project: HostingerSlot | null;
  containers: HostingerSlot | null;
  logs: HostingerSlot | null;
}

/** What an approval will do, as the operator read it before approving. */
export interface HostingerApprovalSummary {
  operation: string;
  summary: string;
  safety: HostingerSafety;
  secret_fields: string[];
  [key: string]: unknown;
}

export interface HostingerPlan {
  approval_id: string;
  operation: string;
  safety: HostingerSafety;
  summary: HostingerApprovalSummary;
  expires_at: string;
  created_at: string;
}

export interface HostingerPendingApproval {
  id: string;
  operation: string;
  safety: HostingerSafety;
  summary: HostingerApprovalSummary;
  created_at: string;
  expires_at: string;
}

export interface HostingerOperationResult {
  operation: string;
  safety: HostingerSafety;
  approval_id?: string;
  data: unknown;
}

export interface HostingerHistoryRow {
  id: number;
  user_name: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

/** A proposal from the assistant. Rejected proposals carry no operations. */
export type HostingerProposal =
  | { rejected: true; reason: string; fields?: Record<string, string> }
  | {
      rejected?: false;
      operation: string;
      summary: string;
      safety: HostingerSafety;
      requires_approval: boolean;
      params: { path?: Record<string, unknown>; query?: Record<string, unknown>; body?: Record<string, unknown> };
      secret_fields: string[];
      note: string | null;
    };

export interface HostingerAssistantAnswer {
  answer: string;
  proposal: HostingerProposal | null;
  model?: string;
  used_fallback?: boolean;
  context_errors: number;
  rate?: { used: number; limit: number; resets_at?: string };
}

/** Parameters for one catalogue operation, in the three locations the API uses. */
export interface HostingerOperationParams {
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}

// ── Module 5: re-testing, comparison, daily habits ────────────
export type ProgressRetestState =
  | 'missing_baseline' | 'not_scheduled' | 'upcoming' | 'due'
  | 'overdue' | 'rescheduled' | 'completed';

export interface ProgressRetestSettings {
  cadence_months: 4 | 5 | 6;
  reminder_days: number[];
  is_enabled: boolean;
  updated_at: string | null;
}

export interface ProgressRetestSchedule {
  id: string;
  status: Exclude<ProgressRetestState, 'missing_baseline' | 'not_scheduled'>;
  scheduled_date: string;
  cadence_months: number;
  baseline_assessment_id: string | null;
  completed_assessment_id: string | null;
  source: 'auto' | 'manual';
  rescheduled_from: string | null;
  reschedule_reason: string | null;
  notes: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  state?: ProgressRetestState;
  state_label?: string;
  days_until?: number | null;
  next_reminder?: { stage_days: number; in_days: number; on_date: string } | null;
}

export interface ProgressRetestOverview {
  client_id: string;
  today: string;
  timezone: string;
  settings: ProgressRetestSettings;
  assessment_count: number;
  baseline: Record<string, unknown> | null;
  latest: Record<string, unknown> | null;
  schedule: ProgressRetestSchedule | null;
  state: { state: ProgressRetestState; days_until: number | null; label: string };
  history: ProgressRetestSchedule[];
  prompt?: string;
}

export interface ProgressRetestRosterRow {
  client_id: string;
  name: string;
  email: string | null;
  mobile: string | null;
  client_status: string | null;
  trainer_name: string | null;
  assessment_count: number;
  baseline_date: string | null;
  latest_date: string | null;
  latest_score: number | null;
  schedule_id: string | null;
  scheduled_date: string | null;
  cadence_months: number | null;
  schedule_status: ProgressRetestSchedule['status'] | null;
  rescheduled_from: string | null;
  state: { state: ProgressRetestState; days_until: number | null; label: string };
}

export interface ProgressRetestRoster {
  today: string;
  timezone: string;
  counts: Record<'total' | 'missing_baseline' | 'not_scheduled' | 'upcoming' | 'due' | 'overdue' | 'rescheduled', number>;
  clients: ProgressRetestRosterRow[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface ProgressComparisonMetric {
  key: string;
  label: string;
  unit: string;
  baseline_value: number | null;
  latest_value: number | null;
  previous_value?: number | null;
  absolute_change: number | null;
  percent_change: number | null;
  outcome: 'improved' | 'declined' | 'unchanged' | 'changed' | 'missing' | 'new_measurement' | 'not_remeasured' | 'incomparable';
  improved: boolean | null;
  comparable: boolean;
  incomparable_reason?: string | null;
  decimals?: number;
}

export interface ProgressComparisonDomain {
  key: string;
  label: string;
  score: { key: string; label: string; baseline_value: number | null; latest_value: number | null; absolute_change: number | null; outcome: string } | null;
  comparable: boolean;
  incomparable_reason?: string | null;
  metrics: ProgressComparisonMetric[];
}

export interface ProgressComparison {
  baseline: Record<string, unknown> | null;
  latest: Record<string, unknown> | null;
  previous: Record<string, unknown> | null;
  domains: ProgressComparisonDomain[];
  summary: Record<string, number> | null;
  conditions: { baseline: string | null; latest: string | null; changed: boolean } | null;
  trainer_observations: string[];
  previous_comparison?: ProgressComparison | null;
  generated_at: string;
  message?: string;
}

export interface ProgressHabitLog {
  id: string;
  log_date: string;
  sleep_hours: number | null;
  sleep_quality: number | null;
  water_ml: number | null;
  electrolytes: boolean | null;
  steps: number | null;
  steps_source: 'manual' | 'wearable' | 'imported' | null;
  stress_level: number | null;
  energy_level: number | null;
  fatigue_level: number | null;
  soreness_level: number | null;
  recovery_level: number | null;
  notes: string | null;
  source: 'manual' | 'wearable' | 'imported' | 'mixed';
  updated_at: string;
}

export interface ProgressHabitMetric {
  average: number | null;
  total: number | null;
  samples: number;
}

export interface ProgressHabitTrend {
  current_average: number | null;
  previous_average: number | null;
  absolute_change: number | null;
  percent_change: number | null;
  samples: number;
  previous_samples: number;
}

export interface ProgressHabitDashboard {
  today: {
    log: ProgressHabitLog | null;
    checklist: { key: string; label: string; done: boolean; detail: string | null; target: string | null; optional: boolean }[];
    completion: number;
  };
  averages: Record<string, ProgressHabitMetric>;
  trends: Record<string, Record<string, ProgressHabitTrend>>;
  streaks: Record<string, number | null>;
  last_7_days: {
    logged_days: number;
    sleep_average: number | null;
    sleep_samples: number;
    sleep_target_days: number;
    steps_average: number | null;
    step_samples: number;
    step_target_days: number | null;
  };
  data_quality: {
    logged_days: number;
    expected_days: number;
    missing_days: number;
    missing_dates?: string[];
    sources: Record<string, number>;
    warnings: { code: string; message: string }[];
  };
  reference: Record<string, string>;
}

export interface ProgressGoalSummary {
  goal_type: string;
  target_date: string | null;
  target: { metric: string; value: number; unit: string } | null;
  current: { metric: string; value: number; unit: string; date: string } | null;
  start: { metric: string; value: number; unit: string; date: string } | null;
  progress_percent: number | null;
  summary: string;
}

export interface ProgressInsight {
  insight_key: string;
  type: 'observation' | 'recommendation';
  title: string;
  detail: string;
  severity: 'info' | 'attention' | 'high';
  evidence: Record<string, unknown>;
  recommendation: string | null;
  requires_trainer_review: true;
  auto_apply: false;
}

export interface ProgressInsightReview {
  id: string;
  insight_key: string;
  insight_type: 'observation' | 'recommendation';
  title: string;
  observation: string | null;
  recommendation: string | null;
  decision: 'acknowledged' | 'approved' | 'dismissed';
  notes: string | null;
  reviewed_by_name?: string | null;
  created_at: string;
}

export interface ProgressDashboard {
  client_id: string;
  today: string;
  timezone: string;
  period: { end_date: string; days: number; start_date: string };
  schedule: ProgressRetestOverview['state'] | ProgressRetestSchedule;
  assessment: {
    count: number;
    baseline: Record<string, unknown> | null;
    latest: Record<string, unknown> | null;
    comparison: ProgressComparison | null;
  };
  habits: ProgressHabitDashboard;
  goal: ProgressGoalSummary | null;
  workouts: { completed: number; planned: number | null; sessions_per_week: number | null; adherence_percent: number | null; period_days: number };
  insights: ProgressInsight[];
  insight_reviews: ProgressInsightReview[];
  data_sources?: Record<string, string>;
}

export interface ProgressHabitPreferences {
  sleep_target_min: number;
  sleep_target_max: number;
  water_target_ml: number | null;
  step_target: number | null;
  reminder_enabled: boolean;
  reminder_time: string | null;
  wearable_provider: string | null;
}

// ── Client self-booking ─────────────────────────────────────────────────────

export interface AvailabilityWindow {
  weekday: number; // 0 = Sunday, matching Date#getUTCDay
  start_time: string; // 'HH:MM'
  end_time: string;
}

export interface TimeOff {
  id: string;
  starts_on: string; // 'YYYY-MM-DD', inclusive
  ends_on: string;
  reason: string | null;
}

export interface BookingSettings {
  slot_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  horizon_days: number;
  cancel_cutoff_hours: number;
  ics_token: string | null;
}

export interface TrainerAvailability {
  windows: AvailabilityWindow[];
  timeOff: TimeOff[];
  settings: BookingSettings;
}

export interface MeBooking {
  id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  status: string;
  can_cancel: boolean;
}

export interface MeBookingAvailability {
  days: { date: string; slots: { start: string; end: string }[] }[];
  settings: { slot_minutes: number; cancel_cutoff_hours: number; horizon_days: number };
}

// ── AI Ops Queue ───────────────────────────────────────────────────────────
// The server decides the score, band, reasons and channel. The browser renders
// them; it never recomputes priority or invents an action.

export type AiOpsBand = 'critical' | 'high' | 'medium' | 'low';
export type AiOpsItemStatus = 'open' | 'snoozed' | 'actioned' | 'dismissed' | 'resolved';
export type AiOpsAiStatus = 'ok' | 'cooldown' | 'failed' | 'not_generated';

export interface AiOpsReason {
  code: string;
  label: string;
  points: number;
  family: 'churn' | 'engagement' | 'training' | 'screening' | 'leads';
  evidence: Record<string, unknown>;
  due_at: string | null;
  days_quiet?: number | null;
}

export interface AiOpsDraft {
  body: string;
  channel: 'whatsapp';
  source: 'ai' | 'template' | 'trainer';
  model?: string | null;
  generated_at: string;
  confidence?: number | null;
}

export interface AiOpsRecommendedAction {
  kind: 'message' | 'internal';
  label: string;
  href: string | null;
  reason_code: string | null;
}

export interface AiOpsChannel {
  status: 'connected' | 'unavailable';
  reason: 'not_connected' | 'no_recipient' | 'opted_out' | null;
}

export interface AiOpsItem {
  id: string;
  subject: { type: 'client' | 'lead'; id: string; name: string; photo_url: string | null };
  status: AiOpsItemStatus;
  priority_score: number;
  priority_band: AiOpsBand;
  reasons: AiOpsReason[];
  next_due_at: string | null;
  recommended_action: AiOpsRecommendedAction | null;
  draft: AiOpsDraft | null;
  channel: AiOpsChannel;
  last_contacted_at: string | null;
  last_actioned_at: string | null;
  last_error: { code: string; message: string } | null;
  created_at: string;
}

export interface AiOpsQueue {
  as_of: string;
  brief: { text: string; source: 'ai' | 'template'; generated_at: string } | null;
  ai: { status: AiOpsAiStatus; message: string | null; last_generated_at: string | null };
  counts: {
    total: number;
    by_band: Record<AiOpsBand, number>;
    by_family: Record<AiOpsReason['family'], number>;
  };
  items: AiOpsItem[];
}

export interface AiOpsEvent {
  id: string;
  event_type: string;
  actor_role: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface AiOpsItemDetail { item: AiOpsItem; events: AiOpsEvent[] }

export interface AiOpsDelivery {
  status: 'sent' | 'failed';
  communication_log_id: string;
  provider_id: string | null;
  error: string | null;
}

/** One PT term extension — time given back for a studio closure or by hand. */
export interface PtTermExtension {
  id: string;
  days: number;
  old_end_date: string;
  new_end_date: string;
  source: 'manual' | 'gym_closure';
  reason: string | null;
  gym_closure_id: string | null;
  created_at: string;
  closure_start_date: string | null;
  closure_end_date: string | null;
}

/** A studio closure and what applying it did. */
export interface PtGymClosure {
  id: string;
  start_date: string;
  end_date: string;
  days: number;
  reason: string | null;
  created_at: string;
  clients_extended: number;
  total_days: number;
}

/** One client a closure would affect, and the term extension it implies. */
export interface PtClosurePreviewRow {
  id: string;
  name: string;
  client_id: string | null;
  unique_id: string | null;
  status: string;
  pt_start_date: string;
  pt_end_date: string;
  overlap_days: number;
  new_end_date: string;
}

/** Preview of a closure: who it affects, by how many days. */
export interface PtClosurePreview {
  start_date: string;
  end_date: string;
  days: number;
  clients: PtClosurePreviewRow[];
}

/** What applying a closure recorded, and each term it moved. */
export interface PtGymClosureApplyResult {
  closure: {
    id: string;
    start_date: string;
    end_date: string;
    days: number;
    reason: string | null;
    created_at: string;
  };
  clients: Array<{
    client_id: string;
    name: string;
    days: number;
    old_end_date: string;
    new_end_date: string;
  }>;
  reactivated: number;
}

// ── PT session ledger (migration 311) ───────────────────────────────────────
export type PtLedgerAuthority = 'ledger' | 'legacy' | 'unknown';

export interface PtLedgerPolicy {
  carry_forward_mode: 'none' | 'capped' | 'full';
  carry_forward_cap_sessions: number | null;
  grace_period_days: number;
  booking_reservations_enabled: boolean;
  no_show_consumption_enabled: boolean;
  pause_extends_validity: boolean;
}

export interface PtLedgerTerm {
  id: string;
  package_name: string | null;
  status: 'scheduled' | 'active' | 'paused' | 'expired' | 'cancelled' | string;
  session_count: number | null;
  valid_from: string;
  valid_until: string;
  source: string | null;
  catalogue_mode: boolean;
  remaining: number;
  reserved: number;
  available: number;
}

export interface PtLedgerEntry {
  id: string;
  term_id: string | null;
  entry_type: 'grant' | 'consumption' | 'manual_credit' | 'manual_use' | 'adjustment' | 'reversal' | 'carry_forward' | 'carry_out' | string;
  quantity: number;
  source_type: string | null;
  source_id: string | null;
  valid_until: string | null;
  reverses_ledger_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  package_name: string | null;
  term_status: string | null;
}

export interface PtLedgerOverview {
  authority: PtLedgerAuthority;
  manual_balance: number;
  term_balance: number;
  terms: PtLedgerTerm[];
  entries: PtLedgerEntry[];
}

export interface PtLedgerClientOverview extends PtLedgerOverview {
  policy: PtLedgerPolicy;
}

export interface PtLedgerCorrectionResult {
  term?: PtLedgerTerm;
  adjustment?: PtLedgerEntry | null;
  [key: string]: unknown;
}
