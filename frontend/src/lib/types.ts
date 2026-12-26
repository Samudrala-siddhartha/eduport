// EduPort domain types. Persistence lives behind the store API (src/lib/store.ts);
// when the external database is connected these same types map 1:1 to tables.

export type ProficiencyLevel = 1 | 2 | 3 | 4 | 5;

export interface Profile {
  fullName: string;
  email: string;
  headline: string;
  bio: string;
  location: string;
  college: string;
  graduationYear: string;
  phone: string;
  links: { github?: string; linkedin?: string; website?: string };
  avatarSeed: string;
  avatarUrl?: string;
  lastActivityAt?: string;
  updatedAt: string;
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
  grade: string;
}

export interface Experience {
  id: string;
  role: string;
  org: string;
  type: "internship" | "job" | "freelance" | "volunteer";
  start: string; // YYYY-MM
  end: string | null; // null = present
  summary: string;
}

export interface Skill {
  id: string;
  name: string;
  category: string;
  level: ProficiencyLevel; // self-assessed or roadmap-earned
  source: "self" | "roadmap" | "verified";
  updatedAt: string;
}

export interface TargetRole {
  id: string;
  title: string;
  addedAt: string;
}

export interface RoleRequirement {
  skill: string;
  category: string;
  minLevel: ProficiencyLevel;
  weight: number; // 1..3 importance
  why: string;
}

export interface RoleDefinition {
  id: string;
  title: string;
  family: string;
  requirements: RoleRequirement[];
  note: string; // sourcing disclaimer
}

export interface SkillGapItem {
  skill: string;
  category: string;
  current: number; // 0-5, 0 = missing
  required: number;
  gap: number;
  weight: number;
  why: string;
  recommendation: string;
}

export interface SkillGapAssessment {
  id: string;
  roleId: string;
  roleTitle: string;
  createdAt: string;
  items: SkillGapItem[];
  readiness: number; // 0-100 explainable estimate
  readinessExplainer: string[];
}

export type BudgetPreference = "free-first" | "mixed" | "paid";

export interface RoadmapTopic {
  id: string;
  name: string;
  currentLevel: number; // 0-5, 0 = new
  targetLevel: number;
  weeks: number;
  effortHours: number;
}

export interface RoadmapTask {
  id: string;
  topicId: string;
  topicName: string;
  week: number;
  day: number; // 1..7 within the week
  title: string;
  type: "learn" | "practice" | "project" | "review";
  estHours: number;
  doneAt: string | null; // ISO timestamp; idempotent via taskId uniqueness
}

export interface RoadmapPhase {
  id: string;
  name: string;
  goal: string;
  weeks: number[];
}

export interface RoadmapFeasibility {
  capacityHours: number;
  effortHours: number;
  feasible: boolean;
  note: string;
}

export interface Roadmap {
  id: string;
  title: string;
  roleId: string;
  roleTitle: string;
  createdAt: string;
  startDate: string; // YYYY-MM-DD
  durationWeeks: number;
  weeklyHours: number;
  budget: BudgetPreference;
  topics: RoadmapTopic[];
  phases: RoadmapPhase[];
  tasks: RoadmapTask[];
  feasibility: RoadmapFeasibility;
  status: "active" | "archived";
}

export interface TaskCompletion {
  id: string; // `${roadmapId}:${taskId}` — one row per task, idempotent
  roadmapId: string;
  taskId: string;
  date: string; // YYYY-MM-DD local, drives streaks
  completedAt: string; // ISO
  activityMinutes: number;
}

export interface EvidenceItem {
  id: string;
  title: string;
  kind: "project" | "certificate" | "assignment" | "link" | "image" | "document";
  description: string;
  fileName?: string;
  fileSizeKb?: number;
  sizeBytes?: number;
  mimeType?: string;
  storagePath?: string;
  externalUrl?: string;
  tags: string[];
  addedAt: string;
  blockedReason?: string; // executables / macro-enabled docs rejected at upload
  visibleInPortfolio?: boolean; // explicit opt-in for public portfolio metadata
}

export interface PortfolioSection {
  id: string;
  type: "about" | "skills" | "projects" | "experience" | "evidence" | "education";
  title: string;
  enabled: boolean;
  content: string; // free text for about; structured items render for the rest
}

export interface ShareLink {
  id: string;
  createdAt: string;
  expiresAt: string; // default 7 days per spec
  revoked: boolean;
  label: string;
}

export interface Portfolio {
  title: string;
  slug: string;
  sections: PortfolioSection[];
  shareLinks: ShareLink[];
  updatedAt: string;
}

export interface ResumeSection {
  id: string;
  type: "summary" | "experience" | "education" | "skills" | "projects";
  title: string;
  body: string;
}

export interface ResumeSnapshot {
  id: string;
  label: string;
  createdAt: string;
  sections: ResumeSection[]; // immutable once stored
  targetRole: string;
}

export interface Opportunity {
  id: string;
  title: string;
  org: string;
  kind: "internship" | "job" | "scholarship" | "hackathon";
  location: string;
  deadline: string | null; // YYYY-MM-DD
  status: "saved" | "applied" | "interviewing" | "offer" | "rejected" | "closed";
  sourceNote: string; // provenance — spec forbids invented listings
  url?: string;
  notes: string;
  savedAt: string;
}

export interface CredentialRecord {
  id: string;
  name: string;
  issuer: string;
  kind: "course" | "certification" | "degree" | "badge";
  issuedOn: string | null;
  credentialId: string;
  verification: "unverified" | "pending" | "verified";
  verificationNote: string;
  evidenceId?: string;
  addedAt: string;
}

export interface CertificateRecord {
  id: string;
  name: string;
  issuer: string;
  credentialId: string;
  issueDate: string | null;
  expiryDate: string | null;
  description: string;
  fileName?: string;
  fileSizeKb?: number;
  sizeBytes?: number;
  mimeType?: string;
  storagePath?: string;
  thumbnailPath?: string;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected" | "expired";
  verificationNote: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  isDuplicate: boolean;
  duplicateOf: string | null;
  documentFingerprint: string | null;
  tags: string[];
  visibleInPortfolio: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShareWithRecipient {
  id: string;
  studentId: string;
  sharedBy: string;
  sharedWithId: string;
  sharedWithRole: "hod" | "hr" | "admin";
  accessLevel: "view" | "review";
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface StudentActivity {
  id: string;
  studentId: string;
  activityType: string;
  activityDate: string;
  createdAt: string;
}

export interface IdleStudentAlert {
  studentId: string;
  studentName: string;
  studentEmail: string;
  lastActivityDate: string | null;
  daysInactive: number;
  alertLevel: "warning" | "critical";
}

export interface Resource {
  id: string;
  title: string;
  provider: string;
  kind: "course" | "book" | "docs" | "video" | "practice";
  topics: string[];
  cost: "free" | "paid" | "varies"; // amounts are never invented in-app
  url: string;
  note: string; // availability disclaimer
}

export interface AiSuggestion {
  id: string;
  kind: "resume-bullet" | "portfolio-about" | "skill-plan" | "opportunity-note";
  draft: string;
  contextNote: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected"; // human approval required per spec
  appliedTo?: string;
  payload?: unknown; // validated structured output; applied only after approval
}

export interface AppNotification {
  id: string;
  kind: "task-reminder" | "share-expiry" | "roadmap" | "system";
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

// ---------- Document Store (CTO Section 3) ----------

export type DocumentCategory =
  "certificate" | "resume" | "academic" | "project-evidence" | "identity" | "other";

export type DocumentStatus = "active" | "archived" | "pending-deletion" | "deleted";

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  fileName: string;
  fileSizeKb: number;
  mimeType: string;
  storagePath: string;
  uploadedAt: string;
  uploadedBy: string;
  changeNote: string;
}

export interface DocumentRecord {
  id: string;
  ownerId: string;
  title: string;
  category: DocumentCategory;
  academicYear?: string; // e.g. "2024-25"
  semester?: string; // e.g. "Fall", "Spring", "Summer"
  documentType: string; // e.g. "Transcript", "Project Report", "Resume"
  description: string;
  tags: string[];
  fileName: string;
  fileSizeKb: number;
  sizeBytes: number;
  mimeType: string;
  storagePath: string;
  thumbnailPath?: string;
  status: DocumentStatus;
  currentVersion: number;
  versions: DocumentVersion[];
  visibleInPortfolio: boolean;
  deletedAt: string | null;
  restoredFrom?: string; // id of document this was restored from
  createdAt: string;
  updatedAt: string;
}

export interface DocumentAccessLog {
  id: string;
  documentId: string;
  viewerId: string;
  viewerRole: string;
  action: "view" | "download" | "preview";
  accessedAt: string;
  ipAddress?: string;
}

// ---------- Achievement Badges (CTO Section 9) ----------

export type BadgeLevel = "bronze" | "silver" | "gold" | "diamond" | "platinum";

export interface BadgeCriteria {
  id: string;
  level: BadgeLevel;
  name: string;
  description: string;
  // Configurable criteria
  minVerifiedCertifications?: number;
  minCompletedProjects?: number;
  minRoadmapsCompleted?: number;
  minDemonstratedSkills?: number;
  minAcademicPerformance?: number; // 0-100
  requireVerifiedExtracurricular?: boolean;
}

export interface BadgeRecord {
  id: string;
  userId: string;
  badgeId: string;
  level: BadgeLevel;
  name: string;
  earnedAt: string;
  criteriaSnapshot: BadgeCriteria;
  verificationStatus: "pending" | "verified" | "rejected";
  visibleInPortfolio: boolean;
}

// ---------- Support Tickets & Chat (CTO Section 12) ----------

export type TicketCategory =
  "document" | "portfolio" | "credential" | "roadmap" | "account" | "technical" | "other";

export type TicketPriority = "low" | "medium" | "high" | "urgent";

export type TicketStatus = "open" | "assigned" | "in-progress" | "resolved" | "closed";

export interface SupportTicket {
  id: string;
  studentId: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  title: string;
  description: string;
  assignedDepartment?: string;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  resolutionNote?: string;
  attachments: string[]; // storage paths
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: "student" | "support" | "bot";
  message: string;
  createdAt: string;
  read: boolean;
}

// ---------- Activity History / Audit (CTO Section 13) ----------

export type ActivityAction =
  | "document.upload"
  | "document.update"
  | "document.delete"
  | "document.restore"
  | "document.download"
  | "document.view"
  | "credential.verify"
  | "credential.reject"
  | "portfolio.update"
  | "share.create"
  | "share.revoke"
  | "share.access"
  | "roadmap.progress"
  | "badge.award"
  | "role.change"
  | "admin.operation"
  | "record.restore";

export interface ActivityHistoryEntry {
  id: string;
  actorId: string;
  actorRole: string;
  action: ActivityAction;
  targetType: string;
  targetId: string;
  targetTitle?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

// ---------- Resume Resource Hub (CTO Section 11) ----------

export type ResumeHubCategory =
  "ats-friendly" | "professional" | "academic" | "creative" | "international";

export interface ResumeResource {
  id: string;
  name: string;
  provider: string;
  description: string;
  website: string;
  logoUrl?: string;
  category: ResumeHubCategory[];
  freeFeatures: string[];
  paidLimitations: string[];
  exportFormats: string[];
  bestUseCase: string;
  cost: "free" | "paid" | "varies";
  verified: boolean; // officially checked by EduPort team
}

// ---------- Portfolio Scanner (CTO Section 6) ----------

export type SkillEvidenceClass = "demonstrated" | "self-reported" | "missing-evidence";

export interface SkillEvaluation {
  skill: string;
  category: string;
  level: number;
  evidenceClass: SkillEvidenceClass;
  evidenceCount: number;
  hasVerifiedEvidence: boolean;
  gapNote?: string;
}

export interface PortfolioScanResult {
  completenessScore: number; // 0-100
  roleReadiness: number; // 0-100
  skills: SkillEvaluation[];
  missingSkills: string[];
  missingCertificates: string[];
  projectRecommendations: string[];
  evidenceImprovements: string[];
  resumeSuggestions: string[];
  scannedAt: string;
}

// ---------- Offline / Cache (CTO Section 18) ----------

export interface OfflineAction {
  id: string;
  type:
    | "document.create"
    | "document.update"
    | "document.delete"
    | "certificate.create"
    | "evidence.create";
  payload: unknown;
  createdAt: string;
  synced: boolean;
}

export interface EduData {
  version: number;
  ready: boolean; // true once the signed-in user's rows have hydrated
  onboarded: boolean;
  profile: Profile | null;
  education: Education[];
  experience: Experience[];
  skills: Skill[];
  targetRoles: TargetRole[];
  assessments: SkillGapAssessment[];
  roadmaps: Roadmap[];
  completions: TaskCompletion[];
  evidence: EvidenceItem[];
  certificates: CertificateRecord[];
  portfolio: Portfolio | null;
  resumes: ResumeSection[]; // working copy
  snapshots: ResumeSnapshot[];
  opportunities: Opportunity[];
  credentials: CredentialRecord[];
  aiSuggestions: AiSuggestion[];
  notifications: AppNotification[];
  studentActivity: StudentActivity[];
  documents: DocumentRecord[];
  documentAccessLogs: DocumentAccessLog[];
  badges: BadgeRecord[];
  supportTickets: SupportTicket[];
  chatMessages: ChatMessage[];
  activityHistory: ActivityHistoryEntry[];
  offlineQueue: OfflineAction[];
}
