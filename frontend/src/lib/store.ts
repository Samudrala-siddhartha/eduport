// EduPort data layer. The in-memory store keeps the exact same API screens
// already use; reads hydrate from the signed-in user's own rows and every
// action writes through to the database (row-level security scopes all writes
// to the signed-in user).
//
// Layout in the database:
// - profiles, education, experience, skills, target_roles,
//   skill_gap_assessments, roadmaps, task_completions, portfolio: structured
//   tables (one row set per user)
// - user_data: single jsonb document for evidence, resumes, snapshots,
//   opportunities, credentials, AI suggestions and notifications.

import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import type { User } from "@supabase/supabase-js";
import { generateShareToken, isValidShareToken, shareExpiry, shareUrl } from "./share";
import {
  EVIDENCE_BUCKET,
  blockedEvidenceReason,
  evidenceStoragePath,
  validateEvidenceFile,
} from "./evidence";
import { RESOURCE_CATALOG } from "./catalog";
import {
  clearUserOfflineData,
  enqueueOfflineOperation,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
  synchronizePendingQueue,
  type OfflineSyncOperation,
} from "@/lib/offline-db";
import type {
  ActivityHistoryEntry,
  AppNotification,
  BadgeRecord,
  BadgeCriteria,
  CertificateRecord,
  ChatMessage,
  CredentialRecord,
  DocumentAccessLog,
  DocumentRecord,
  DocumentVersion,
  Education,
  EvidenceItem,
  Experience,
  OfflineAction,
  Opportunity,
  Profile,
  Roadmap,
  Skill,
  SkillGapAssessment,
  StudentActivity,
  SupportTicket,
  TargetRole,
  EduData,
  AiSuggestion,
  ResumeSection,
  Portfolio,
  TaskCompletion,
  SkillGapItem,
  RoadmapTopic,
  RoadmapPhase,
  RoadmapFeasibility,
} from "./types";

type Db = Database["public"]["Tables"];

const BLANK_PROFILE: Omit<Profile, "updatedAt"> = {
  fullName: "",
  email: "",
  headline: "",
  bio: "",
  location: "",
  college: "",
  graduationYear: "",
  phone: "",
  links: {},
  avatarSeed: "edu",
};

const emptyData = (): EduData => ({
  version: 1,
  ready: false,
  onboarded: false,
  profile: null,
  education: [],
  experience: [],
  skills: [],
  targetRoles: [],
  assessments: [],
  roadmaps: [],
  completions: [],
  evidence: [],
  certificates: [],
  portfolio: null,
  resumes: defaultResumeSections(),
  snapshots: [],
  opportunities: [],
  credentials: [],
  aiSuggestions: [],
  notifications: [],
  studentActivity: [],
  documents: [],
  documentAccessLogs: [],
  badges: [],
  supportTickets: [],
  chatMessages: [],
  activityHistory: [],
  offlineQueue: [],
});

function defaultResumeSections(): ResumeSection[] {
  return [
    { id: "rs-summary", type: "summary", title: "Summary", body: "" },
    { id: "rs-experience", type: "experience", title: "Experience", body: "" },
    { id: "rs-education", type: "education", title: "Education", body: "" },
    { id: "rs-skills", type: "skills", title: "Skills", body: "" },
    { id: "rs-projects", type: "projects", title: "Projects", body: "" },
  ];
}

// Extra (non-structured) data stored as one jsonb document per user.
type UserBlob = Pick<
  EduData,
  | "evidence"
  | "resumes"
  | "snapshots"
  | "opportunities"
  | "credentials"
  | "aiSuggestions"
  | "notifications"
  | "documents"
  | "documentAccessLogs"
  | "badges"
  | "supportTickets"
  | "chatMessages"
  | "activityHistory"
>;

function blobOf(d: EduData): UserBlob {
  return {
    evidence: d.evidence,
    resumes: d.resumes,
    snapshots: d.snapshots,
    opportunities: d.opportunities,
    credentials: d.credentials,
    aiSuggestions: d.aiSuggestions,
    notifications: d.notifications,
    documents: d.documents,
    documentAccessLogs: d.documentAccessLogs,
    badges: d.badges,
    supportTickets: d.supportTickets,
    chatMessages: d.chatMessages,
    activityHistory: d.activityHistory,
  };
}

let data: EduData = emptyData();
const listeners = new Set<() => void>();

function set(updater: (d: EduData) => EduData) {
  data = updater(data);
  listeners.forEach((l) => l());
}

export function subscribeEduData(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getEduData = () => data;

export function useEduData(): EduData {
  return useSyncExternalStore(subscribeEduData, getEduData, getEduData);
}

export function resetEduData() {
  set(() => emptyData());
}

// Save failures are surfaced once through a small MUI snackbar in the shell.
let saveError: string | null = null;
const errorListeners = new Set<() => void>();

function publishError(next: string | null) {
  if (saveError === next) return;
  saveError = next;
  errorListeners.forEach((listener) => listener());
}

function subscribeEduError(listener: () => void) {
  errorListeners.add(listener);
  return () => errorListeners.delete(listener);
}

export function useEduError(): string | null {
  return useSyncExternalStore(
    subscribeEduError,
    () => saveError,
    () => saveError,
  );
}

export function clearEduError() {
  publishError(null);
}

export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function fail(op: string, err: unknown) {
  console.error(`[EduPort] ${op} failed:`, err);
  publishError(`${op} failed. Please try again.`);
}

// ---------- auth session ----------

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roles: string[];
}

interface AuthSnapshot {
  ready: boolean; // false until the first session check completes
  user: AuthUser | null;
}

let authState: AuthSnapshot = { ready: false, user: null };
const authListeners = new Set<() => void>();
let authSyncStarted = false;

function userFromSession(u: User | null): AuthUser | null {
  if (!u) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const name = String(meta["full_name"] || meta["name"] || u.email?.split("@")[0] || "Student");
  return { id: u.id, email: u.email ?? "", name, roles: [] };
}

async function fetchUserRoles(userId: string): Promise<string[]> {
  const { data } = await (supabase as any)
    .from("user_roles")
    .select("role, status")
    .eq("user_id", userId)
    .eq("status", "active");
  return (data ?? []).map((r: any) => r.role);
}

function publishAuth(next: AuthSnapshot) {
  const same =
    authState.ready === next.ready &&
    (authState.user?.id ?? null) === (next.user?.id ?? null) &&
    (authState.user?.email ?? null) === (next.user?.email ?? null) &&
    (authState.user?.name ?? null) === (next.user?.name ?? null) &&
    JSON.stringify(authState.user?.roles ?? []) === JSON.stringify(next.user?.roles ?? []);
  if (same) return;
  authState = next;
  authListeners.forEach((l) => l());
}

// Registers the session listener once (from a client-side effect/hook call).
export function startAuthSync() {
  if (authSyncStarted || typeof window === "undefined") return;
  authSyncStarted = true;
  supabase.auth.onAuthStateChange(async (event, session) => {
    const user = userFromSession(session?.user ?? null);
    if (event === "SIGNED_OUT") {
      loadedUserId = null;
      set(() => emptyData());
      publishAuth({ ready: true, user: null });
      return;
    }
    if (user) {
      // Fetch active roles for the user.
      const roles = await fetchUserRoles(user.id);
      publishAuth({ ready: true, user: { ...user, roles } });
    } else {
      publishAuth({ ready: true, user: null });
    }
    if (user && loadedUserId !== user.id) void hydrateFromRemote(user.id);
  });
}

const getAuthSnapshot = () => authState;

export function useAuthUser(): AuthSnapshot {
  startAuthSync();
  return useSyncExternalStore(subscribeAuth, getAuthSnapshot, getAuthSnapshot);
}

function subscribeAuth(listener: () => void) {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function hasRole(roles: string[], role: string): boolean {
  return roles.includes(role);
}

export async function signOutRemote() {
  const uidToClear = currentUserId();
  await clearUserOfflineData(uidToClear);
  await supabase.auth.signOut();
  // SIGNED_OUT clears data and the session snapshot.
}

const currentUserId = () => authState.user?.id ?? null;

// ---------- remote hydration ----------

let loadedUserId: string | null = null;

function mapProfile(r: Db["profiles"]["Row"]): Profile {
  const row = r as unknown as Record<string, unknown>;
  const base: Profile = {
    fullName: r.full_name,
    email: r.email,
    headline: r.headline,
    bio: r.bio,
    location: r.location,
    college: r.college,
    graduationYear: r.graduation_year,
    phone: r.phone,
    links: (r.links ?? {}) as unknown as Profile["links"],
    avatarSeed: r.avatar_seed,
    updatedAt: r.updated_at,
  };
  const avatarUrl = row["avatar_url"] as string | undefined;
  if (avatarUrl !== undefined) base.avatarUrl = avatarUrl;
  const lastActivityAt = row["last_activity_at"] as string | undefined;
  if (lastActivityAt !== undefined) base.lastActivityAt = lastActivityAt;
  return base;
}

function mapEducation(r: Db["education"]["Row"]): Education {
  return {
    id: r.id,
    institution: r.institution,
    degree: r.degree,
    field: r.field,
    startYear: r.start_year,
    endYear: r.end_year,
    grade: r.grade,
  };
}

function mapExperience(r: Db["experience"]["Row"]): Experience {
  return {
    id: r.id,
    role: r.role,
    org: r.org,
    type: r.type as Experience["type"],
    start: r.start_month,
    end: r.end_month,
    summary: r.summary,
  };
}

function mapSkill(r: Db["skills"]["Row"]): Skill {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    level: r.level as Skill["level"],
    source: r.source as Skill["source"],
    updatedAt: r.updated_at,
  };
}

function mapTargetRole(r: Db["target_roles"]["Row"]): TargetRole {
  return { id: r.role_id, title: r.title, addedAt: r.added_at };
}

function mapAssessment(r: Db["skill_gap_assessments"]["Row"]): SkillGapAssessment {
  return {
    id: r.id,
    roleId: r.role_id,
    roleTitle: r.role_title,
    createdAt: r.created_at,
    items: (r.items ?? []) as unknown as SkillGapItem[],
    readiness: r.readiness,
    readinessExplainer: (r.readiness_explainer ?? []) as unknown as string[],
  };
}

function mapRoadmap(r: Db["roadmaps"]["Row"]): Roadmap {
  return {
    id: r.id,
    title: r.title,
    roleId: r.role_id,
    roleTitle: r.role_title,
    createdAt: r.created_at,
    startDate: r.start_date ?? todayISO(),
    durationWeeks: r.duration_weeks,
    weeklyHours: r.weekly_hours,
    budget: r.budget as Roadmap["budget"],
    topics: (r.topics ?? []) as unknown as RoadmapTopic[],
    phases: (r.phases ?? []) as unknown as RoadmapPhase[],
    tasks: (r.tasks ?? []) as unknown as Roadmap["tasks"],
    feasibility: (r.feasibility ?? {}) as unknown as RoadmapFeasibility,
    status: r.status as Roadmap["status"],
  };
}

function mapCompletion(r: Db["task_completions"]["Row"]): TaskCompletion {
  return {
    id: r.id,
    roadmapId: r.roadmap_id,
    taskId: r.task_id,
    date: r.activity_date,
    completedAt: r.completed_at,
    activityMinutes: r.activity_minutes,
  };
}

function mapPortfolio(r: Db["portfolio"]["Row"]): Portfolio {
  return {
    title: r.title,
    slug: r.slug,
    sections: (r.sections ?? []) as unknown as Portfolio["sections"],
    shareLinks: (r.share_links ?? []) as unknown as Portfolio["shareLinks"],
    updatedAt: r.updated_at,
  };
}

function mapCertificate(r: any): CertificateRecord {
  return {
    id: r.id,
    name: r.name,
    issuer: r.issuer,
    credentialId: r.credential_id,
    issueDate: r.issue_date ?? null,
    expiryDate: r.expiry_date ?? null,
    description: r.description,
    fileName: r.file_name ?? undefined,
    fileSizeKb: r.file_size_kb ?? undefined,
    mimeType: r.mime_type ?? undefined,
    storagePath: r.storage_path ?? undefined,
    thumbnailPath: r.thumbnail_path ?? undefined,
    verificationStatus: r.verification_status as CertificateRecord["verificationStatus"],
    verificationNote: r.verification_note,
    verifiedAt: r.verified_at ?? null,
    verifiedBy: r.verified_by ?? null,
    isDuplicate: r.is_duplicate,
    duplicateOf: r.duplicate_of ?? null,
    documentFingerprint: r.document_fingerprint ?? null,
    tags: r.tags ?? [],
    visibleInPortfolio: r.visible_in_portfolio,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function hydrateFromRemote(userId: string) {
  if (loadedUserId === userId) return;
  loadedUserId = userId;
  try {
    const [
      profileRes,
      educationRes,
      experienceRes,
      skillsRes,
      rolesRes,
      assessmentsRes,
      roadmapsRes,
      completionsRes,
      certificatesRes,
      activityRes,
      portfolioRes,
      userDataRes,
    ] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("education").select("*").eq("user_id", userId),
      supabase.from("experience").select("*").eq("user_id", userId),
      supabase.from("skills").select("*").eq("user_id", userId),
      supabase.from("target_roles").select("*").eq("user_id", userId),
      supabase.from("skill_gap_assessments").select("*").eq("user_id", userId),
      supabase.from("roadmaps").select("*").eq("user_id", userId),
      supabase.from("task_completions").select("*").eq("user_id", userId),
      supabase
        .from("certificates" as any)
        .select("*")
        .eq("user_id", userId)
        .is("deleted_at", null),
      (supabase as any).from("student_activity").select("*").eq("student_id", userId),
      supabase.from("portfolio").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("user_data").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    const error = [
      profileRes,
      educationRes,
      experienceRes,
      skillsRes,
      rolesRes,
      assessmentsRes,
      roadmapsRes,
      completionsRes,
      certificatesRes,
      activityRes,
      portfolioRes,
      userDataRes,
    ].find((r) => r.error)?.error;
    if (error) throw error;

    const blob = ((userDataRes.data?.data as Json) ?? {}) as Partial<UserBlob>;

    set(() => ({
      version: 1,
      ready: true,
      onboarded: profileRes.data?.onboarded ?? false,
      profile: profileRes.data ? mapProfile(profileRes.data) : null,
      education: (educationRes.data ?? []).map(mapEducation),
      experience: (experienceRes.data ?? []).map(mapExperience),
      skills: (skillsRes.data ?? []).map(mapSkill),
      targetRoles: (rolesRes.data ?? []).map(mapTargetRole),
      assessments: (assessmentsRes.data ?? []).map(mapAssessment),
      roadmaps: (roadmapsRes.data ?? []).map(mapRoadmap),
      completions: (completionsRes.data ?? []).map(mapCompletion),
      evidence: blob.evidence ?? [],
      certificates: (certificatesRes.data ?? []).map(mapCertificate),
      portfolio: portfolioRes.data ? mapPortfolio(portfolioRes.data) : null,
      resumes: blob.resumes?.length ? blob.resumes : defaultResumeSections(),
      snapshots: blob.snapshots ?? [],
      opportunities: blob.opportunities ?? [],
      credentials: blob.credentials ?? [],
      aiSuggestions: blob.aiSuggestions ?? [],
      notifications: blob.notifications ?? [],
      studentActivity: (activityRes?.data ?? []).map((r: any) => ({
        id: r.id,
        studentId: r.student_id,
        activityType: r.activity_type,
        activityDate: r.activity_date,
        createdAt: r.created_at,
      })),
      documents: blob.documents ?? [],
      documentAccessLogs: blob.documentAccessLogs ?? [],
      badges: blob.badges ?? [],
      supportTickets: blob.supportTickets ?? [],
      chatMessages: blob.chatMessages ?? [],
      activityHistory: blob.activityHistory ?? [],
      offlineQueue: [],
    }));

    // The profile row is created by the signup trigger; self-heal if missing so
    // child tables (FK to profiles) accept writes.
    if (!profileRes.data) await ensureProfileRow(userId);

    // Mirror roadmaps, completions, portfolio, certificates, and catalog to IndexedDB for offline access.
    void saveOfflineSnapshot(
      userId,
      {
        roadmaps: data.roadmaps,
        completions: data.completions,
        portfolio: data.portfolio,
        certificates: data.certificates,
      },
      RESOURCE_CATALOG,
    );
    void syncUserOfflineOperations();
  } catch (err) {
    // When offline, hydrate roadmaps/completions/portfolio/certificates from IndexedDB cache
    const cached = await loadOfflineSnapshot(userId);
    if (cached) {
      set((current) => ({
        ...current,
        ready: true,
        onboarded: cached.roadmaps.length > 0 || current.onboarded,
        roadmaps: cached.roadmaps,
        completions: cached.completions,
        portfolio: cached.portfolio,
        certificates: cached.certificates,
      }));
      return;
    }
    fail("Loading your saved data", err);
    loadedUserId = null;
    // Leave the app usable rather than stuck on a loading screen.
    set((current) => ({ ...current, ready: true }));
  }
}

async function ensureProfileRow(userId: string) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const res = await supabase.from("profiles").upsert({
      id: userId,
      email: user?.email ?? "",
      full_name: String(user?.user_metadata?.["full_name"] ?? user?.email?.split("@")[0] ?? ""),
      avatar_seed: "edu",
    });
    if (res.error) fail("Creating your profile record", res.error);
  } catch (err) {
    fail("Creating your profile record", err);
  }
}

// ---------- user_data (jsonb) persistence ----------

let blobTimer: ReturnType<typeof setTimeout> | null = null;

// Batched: several mutations in one interaction result in a single write.
function queueBlobPersist() {
  if (typeof window === "undefined") return;
  if (blobTimer) clearTimeout(blobTimer);
  blobTimer = setTimeout(() => {
    blobTimer = null;
    persistBlob();
  }, 400);
}

function persistBlob() {
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("user_data")
    .upsert({
      user_id: userId,
      data: blobOf(data) as unknown as Json,
      updated_at: new Date().toISOString(),
    })
    .then((r) => r.error && fail("Saving your data", r.error));
}

async function persistBlobNow(): Promise<boolean> {
  const userId = currentUserId();
  if (!userId) return false;
  const res = await supabase.from("user_data").upsert({
    user_id: userId,
    data: blobOf(data) as unknown as Json,
    updated_at: new Date().toISOString(),
  });
  if (res.error) {
    fail("Saving your data", res.error);
    return false;
  }
  return true;
}

// ---------- profile / onboarding ----------

export function saveProfile(p: Partial<Profile>) {
  const next: Profile = {
    ...BLANK_PROFILE,
    ...(data.profile ?? {}),
    ...p,
    updatedAt: new Date().toISOString(),
  };
  set((d) => ({ ...d, profile: next }));
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("profiles")
    .upsert({
      id: userId,
      email: next.email,
      full_name: next.fullName,
      headline: next.headline,
      bio: next.bio,
      location: next.location,
      college: next.college,
      graduation_year: next.graduationYear,
      phone: next.phone,
      links: next.links as unknown as Json,
      avatar_seed: next.avatarSeed,
      updated_at: next.updatedAt,
    })
    .then((r) => r.error && fail("Saving your profile", r.error));
}

export function completeOnboarding(
  profile: Partial<Profile>,
  skills: Array<Omit<Skill, "id" | "updatedAt">>,
  roleId: string,
  roleTitle: string,
  education?: Omit<Education, "id">,
) {
  const nextProfile: Profile = {
    ...BLANK_PROFILE,
    ...(data.profile ?? {}),
    ...profile,
    updatedAt: new Date().toISOString(),
  };
  const newSkills = skills
    .filter((s) => !data.skills.some((x) => x.name === s.name))
    .map((s) => ({ ...s, id: uid("skl"), updatedAt: new Date().toISOString() }));
  const newEducation = education ? { ...education, id: uid("edu") } : null;
  set((d) => ({
    ...d,
    onboarded: true,
    profile: nextProfile,
    skills: [...d.skills, ...newSkills],
    education: newEducation ? [...d.education, newEducation] : d.education,
    targetRoles: d.targetRoles.some((r) => r.id === roleId)
      ? d.targetRoles
      : [...d.targetRoles, { id: roleId, title: roleTitle, addedAt: new Date().toISOString() }],
  }));
  const userId = currentUserId();
  if (!userId) return;
  void (async () => {
    // Profile first — child rows have a foreign key to it.
    const { data: authData } = await supabase.auth.getUser();
    const profRes = await supabase.from("profiles").upsert({
      id: userId,
      email: nextProfile.email || authData.user?.email || "",
      full_name: nextProfile.fullName,
      headline: nextProfile.headline,
      bio: nextProfile.bio,
      location: nextProfile.location,
      college: nextProfile.college,
      graduation_year: nextProfile.graduationYear,
      phone: nextProfile.phone,
      links: nextProfile.links as unknown as Json,
      avatar_seed: nextProfile.avatarSeed,
      onboarded: true,
      updated_at: nextProfile.updatedAt,
    });
    if (profRes.error) return fail("Saving your profile", profRes.error);
    if (newEducation) {
      const eduRes = await supabase.from("education").insert({
        id: newEducation.id,
        user_id: userId,
        institution: newEducation.institution,
        degree: newEducation.degree,
        field: newEducation.field,
        start_year: newEducation.startYear,
        end_year: newEducation.endYear,
        grade: newEducation.grade,
      });
      if (eduRes.error) fail("Saving education", eduRes.error);
    }
    if (newSkills.length) {
      const res = await supabase.from("skills").insert(
        newSkills.map((s) => ({
          id: s.id,
          user_id: userId,
          name: s.name,
          category: s.category,
          level: s.level,
          source: s.source,
          updated_at: s.updatedAt,
        })),
      );
      if (res.error) fail("Saving your skills", res.error);
    }
    const roleRes = await supabase
      .from("target_roles")
      .upsert(
        { user_id: userId, role_id: roleId, title: roleTitle },
        { onConflict: "user_id,role_id" },
      );
    if (roleRes.error) fail("Saving your target role", roleRes.error);
  })();
}

// ---------- education / experience / skills ----------

export function addEducation(e: Omit<Education, "id">) {
  const id = uid("edu");
  set((d) => ({ ...d, education: [...d.education, { ...e, id }] }));
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("education")
    .insert({
      id,
      user_id: userId,
      institution: e.institution,
      degree: e.degree,
      field: e.field,
      start_year: e.startYear,
      end_year: e.endYear,
      grade: e.grade,
    })
    .then((r) => r.error && fail("Saving education", r.error));
}
export function removeEducation(id: string) {
  set((d) => ({ ...d, education: d.education.filter((e) => e.id !== id) }));
  void supabase
    .from("education")
    .delete()
    .eq("id", id)
    .then((r) => r.error && fail("Removing education", r.error));
}
export function addExperience(e: Omit<Experience, "id">) {
  const id = uid("exp");
  set((d) => ({ ...d, experience: [...d.experience, { ...e, id }] }));
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("experience")
    .insert({
      id,
      user_id: userId,
      role: e.role,
      org: e.org,
      type: e.type,
      start_month: e.start,
      end_month: e.end,
      summary: e.summary,
    })
    .then((r) => r.error && fail("Saving experience", r.error));
}
export function removeExperience(id: string) {
  set((d) => ({ ...d, experience: d.experience.filter((e) => e.id !== id) }));
  void supabase
    .from("experience")
    .delete()
    .eq("id", id)
    .then((r) => r.error && fail("Removing experience", r.error));
}
export function addSkill(s: Omit<Skill, "id" | "updatedAt">) {
  const id = uid("skl");
  const updatedAt = new Date().toISOString();
  set((d) => ({ ...d, skills: [...d.skills, { ...s, id, updatedAt }] }));
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("skills")
    .insert({
      id,
      user_id: userId,
      name: s.name,
      category: s.category,
      level: s.level,
      source: s.source,
      updated_at: updatedAt,
    })
    .then((r) => r.error && fail("Saving skill", r.error));
}
export function updateSkillLevel(id: string, level: Skill["level"]) {
  const updatedAt = new Date().toISOString();
  set((d) => ({
    ...d,
    skills: d.skills.map((s) => (s.id === id ? { ...s, level, updatedAt } : s)),
  }));
  void supabase
    .from("skills")
    .update({ level, updated_at: updatedAt })
    .eq("id", id)
    .then((r) => r.error && fail("Updating skill", r.error));
}
export function removeSkill(id: string) {
  set((d) => ({ ...d, skills: d.skills.filter((s) => s.id !== id) }));
  void supabase
    .from("skills")
    .delete()
    .eq("id", id)
    .then((r) => r.error && fail("Removing skill", r.error));
}
export function addTargetRole(roleId: string, roleTitle: string) {
  set((d) =>
    d.targetRoles.some((r) => r.id === roleId)
      ? d
      : {
          ...d,
          targetRoles: [
            ...d.targetRoles,
            { id: roleId, title: roleTitle, addedAt: new Date().toISOString() },
          ],
        },
  );
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("target_roles")
    .upsert(
      { user_id: userId, role_id: roleId, title: roleTitle },
      { onConflict: "user_id,role_id" },
    )
    .then((r) => r.error && fail("Saving target role", r.error));
}
export function removeTargetRole(id: string) {
  set((d) => ({ ...d, targetRoles: d.targetRoles.filter((r) => r.id !== id) }));
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("target_roles")
    .delete()
    .eq("user_id", userId)
    .eq("role_id", id)
    .then((r) => r.error && fail("Removing target role", r.error));
}

// ---------- assessments / roadmaps ----------

export function addAssessment(a: SkillGapAssessment) {
  set((d) => ({ ...d, assessments: [a, ...d.assessments] }));
  const userId = currentUserId();
  if (!userId) return;
  void supabase
    .from("skill_gap_assessments")
    .insert({
      id: a.id,
      user_id: userId,
      role_id: a.roleId,
      role_title: a.roleTitle,
      created_at: a.createdAt,
      items: a.items as unknown as Json,
      readiness: a.readiness,
      readiness_explainer: a.readinessExplainer as unknown as Json,
    })
    .then((r) => r.error && fail("Saving assessment", r.error));
}

export function addRoadmap(r: Roadmap) {
  set((d) => ({
    ...d,
    roadmaps: [
      r,
      ...d.roadmaps.map((existing) =>
        existing.id !== r.id && existing.status === "active"
          ? { ...existing, status: "archived" as const }
          : existing,
      ),
    ],
  }));
  const userId = currentUserId();
  if (!userId) return;
  void (async () => {
    // Only one active roadmap per user.
    const res = await supabase
      .from("roadmaps")
      .update({ status: "archived" })
      .eq("user_id", userId)
      .eq("status", "active")
      .neq("id", r.id);
    if (res.error) fail("Archiving previous roadmap", res.error);
    const ins = await supabase.from("roadmaps").insert({
      id: r.id,
      user_id: userId,
      title: r.title,
      role_id: r.roleId,
      role_title: r.roleTitle,
      created_at: r.createdAt,
      start_date: r.startDate,
      duration_weeks: r.durationWeeks,
      weekly_hours: r.weeklyHours,
      budget: r.budget,
      topics: r.topics as unknown as Json,
      phases: r.phases as unknown as Json,
      tasks: r.tasks as unknown as Json,
      feasibility: r.feasibility as unknown as Json,
      status: r.status,
    });
    if (ins.error) fail("Saving roadmap", ins.error);
  })();
}

export function archiveRoadmap(id: string) {
  set((d) => ({
    ...d,
    roadmaps: d.roadmaps.map((r) => (r.id === id ? { ...r, status: "archived" } : r)),
  }));
  void supabase
    .from("roadmaps")
    .update({ status: "archived" })
    .eq("id", id)
    .then((r) => r.error && fail("Archiving roadmap", r.error));
}

// Idempotent by construction: one completion row per (roadmapId, taskId) —
// the row id IS `${roadmapId}:${taskId}`, so re-completing or un-completing
// never double-counts streak activity.
export function toggleTaskCompletion(roadmapId: string, taskId: string, activityMinutes: number) {
  const id = `${roadmapId}:${taskId}`;
  const existing = data.completions.find((c) => c.id === id);
  const roadmap = data.roadmaps.find((r) => r.id === roadmapId);
  const now = new Date().toISOString();
  const newTasks = roadmap?.tasks.map((t) =>
    t.id === taskId ? { ...t, doneAt: existing ? null : now } : t,
  );

  const userId = currentUserId();
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;

  if (existing) {
    set((d) => ({
      ...d,
      completions: d.completions.filter((c) => c.id !== id),
      roadmaps: d.roadmaps.map((r) =>
        r.id === roadmapId && newTasks ? { ...r, tasks: newTasks } : r,
      ),
    }));
    if (userId) {
      void saveOfflineSnapshot(userId, data, RESOURCE_CATALOG);
      if (isOffline) {
        void enqueueOfflineOperation({
          id: `toggle-off-${id}-${Date.now()}`,
          userId,
          type: "roadmap.task_toggle",
          payload: {
            completionId: id,
            roadmapId,
            taskId,
            done: false,
            tasks: newTasks ?? [],
          },
          baseUpdatedAt: roadmap?.createdAt ?? null,
          version: 1,
        });
        return;
      }
    }
    void supabase
      .from("task_completions")
      .delete()
      .eq("id", id)
      .then((r) => r.error && fail("Undoing task completion", r.error));
  } else {
    set((d) => ({
      ...d,
      completions: [
        ...d.completions,
        { id, roadmapId, taskId, date: todayISO(), completedAt: now, activityMinutes },
      ],
      roadmaps: d.roadmaps.map((r) =>
        r.id === roadmapId && newTasks ? { ...r, tasks: newTasks } : r,
      ),
      notifications: [
        {
          id: uid("ntf"),
          kind: "task-reminder" as const,
          title: "Task completed",
          body: `“${roadmap?.tasks.find((t) => t.id === taskId)?.title ?? "Task"}” marked done. Streak updated if this is qualifying activity.`,
          createdAt: now,
          read: false,
        },
        ...d.notifications,
      ].slice(0, 40) as AppNotification[],
    }));
    if (userId) {
      void saveOfflineSnapshot(userId, data, RESOURCE_CATALOG);
      if (isOffline) {
        void enqueueOfflineOperation({
          id: `toggle-on-${id}-${Date.now()}`,
          userId,
          type: "roadmap.task_toggle",
          payload: {
            completionId: id,
            roadmapId,
            taskId,
            done: true,
            activityDate: todayISO(),
            completedAt: now,
            activityMinutes,
            tasks: newTasks ?? [],
          },
          baseUpdatedAt: roadmap?.createdAt ?? null,
          version: 1,
        });
        return;
      }
      void supabase
        .from("task_completions")
        .insert({
          id,
          user_id: userId,
          roadmap_id: roadmapId,
          task_id: taskId,
          activity_date: todayISO(),
          completed_at: now,
          activity_minutes: activityMinutes,
        })
        .then((r) => r.error && fail("Saving task completion", r.error));
    }
  }
  if (roadmap && newTasks) {
    void supabase
      .from("roadmaps")
      .update({ tasks: newTasks as unknown as Json })
      .eq("id", roadmapId)
      .then((r) => r.error && fail("Updating roadmap", r.error));
  }
  queueBlobPersist();
}

export async function syncUserOfflineOperations(): Promise<void> {
  const userId = currentUserId();
  if (!userId) return;
  await synchronizePendingQueue(userId, async (op: OfflineSyncOperation) => {
    try {
      if (op.type === "roadmap.task_toggle") {
        const p = op.payload as {
          completionId: string;
          roadmapId: string;
          taskId: string;
          done: boolean;
          activityDate?: string;
          completedAt?: string;
          activityMinutes?: number;
          tasks?: unknown;
        };
        if (p.done) {
          const { error: insErr } = await supabase.from("task_completions").upsert({
            id: p.completionId,
            user_id: userId,
            roadmap_id: p.roadmapId,
            task_id: p.taskId,
            activity_date: p.activityDate ?? todayISO(),
            completed_at: p.completedAt ?? op.createdAt,
            activity_minutes: p.activityMinutes ?? 30,
          });
          if (insErr) return { ok: false, error: insErr.message };
        } else {
          const { error: delErr } = await supabase
            .from("task_completions")
            .delete()
            .eq("id", p.completionId);
          if (delErr) return { ok: false, error: delErr.message };
        }
        if (p.tasks) {
          const { error: rmErr } = await supabase
            .from("roadmaps")
            .update({ tasks: p.tasks as Json })
            .eq("id", p.roadmapId);
          if (rmErr) return { ok: false, error: rmErr.message };
        }
        return { ok: true };
      }

      if (op.type === "roadmap.note") {
        await persistBlobNow();
        return { ok: true };
      }

      await persistBlobNow();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Sync failed" };
    }
  });
}

// ---------- streaks (qualifying learning activity only — completions, not logins) ----------

export function computeStreak(completions: { date: string }[]): {
  current: number;
  longest: number;
  activeDays: number;
} {
  if (!completions.length) return { current: 0, longest: 0, activeDays: 0 };
  const days = [...new Set(completions.map((c) => c.date))].sort();
  const toDay = (s: string) => {
    const [year, month, day] = s.split("-").map(Number);
    if (!year || !month || !day) return Number.NaN;
    return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  };
  const nums = days.map(toDay).filter((n) => Number.isFinite(n));
  if (!nums.length) return { current: 0, longest: 0, activeDays: 0 };
  let longest = 1,
    run = 1;
  for (let i = 1; i < nums.length; i++) {
    run = nums[i]! === nums[i - 1]! + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const today = toDay(todayISO());
  let current = 0;
  const last = nums[nums.length - 1];
  if (last === today || last === today - 1) {
    current = 1;
    for (let i = nums.length - 1; i > 0; i--) {
      if (nums[i - 1]! === nums[i]! - 1) current++;
      else break;
    }
  }
  return { current, longest, activeDays: nums.length };
}

// ---------- evidence / portfolio ----------

export function checkUploadAllowed(fileName: string): string | null {
  return blockedEvidenceReason(fileName);
}

export function addEvidence(item: Omit<EvidenceItem, "id" | "addedAt">) {
  set((d) => ({
    ...d,
    evidence: [{ ...item, id: uid("ev"), addedAt: new Date().toISOString() }, ...d.evidence],
  }));
  queueBlobPersist();
}

export function updateEvidence(id: string, patch: Partial<EvidenceItem>) {
  set((d) => ({
    ...d,
    evidence: d.evidence.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  }));
  queueBlobPersist();
}

export interface EvidenceUploadMeta {
  title: string;
  kind: EvidenceItem["kind"];
  description: string;
  tags: string[];
  externalUrl?: string;
  visibleInPortfolio?: boolean;
}

export type EvidenceUploadResult = { ok: true; item: EvidenceItem } | { ok: false; error: string };

export async function uploadEvidenceFile(
  file: File,
  meta: EvidenceUploadMeta,
): Promise<EvidenceUploadResult> {
  const userId = currentUserId();
  if (!userId) return { ok: false, error: "Sign in to upload evidence." };

  const validation = await validateEvidenceFile(file);
  if (!validation.ok) {
    return { ok: false, error: validation.reason ?? "That file cannot be uploaded." };
  }

  const safeName = validation.safeName ?? "evidence";
  const path = evidenceStoragePath(userId, safeName);
  const upload = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .upload(path, file, { contentType: validation.mimeType, upsert: false });

  if (upload.error) {
    fail("Uploading your file", upload.error);
    return { ok: false, error: "We couldn't upload that file. Please try again." };
  }

  const item: EvidenceItem = {
    ...meta,
    id: uid("ev"),
    addedAt: new Date().toISOString(),
    fileName: safeName,
    fileSizeKb: Math.ceil(file.size / 1024),
    sizeBytes: file.size,
    ...(validation.mimeType ? { mimeType: validation.mimeType } : {}),
    storagePath: path,
    visibleInPortfolio: meta.visibleInPortfolio ?? false,
  };

  set((d) => ({ ...d, evidence: [item, ...d.evidence] }));
  const saved = await persistBlobNow();
  if (!saved) {
    await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
    set((d) => ({ ...d, evidence: d.evidence.filter((entry) => entry.id !== item.id) }));
    return { ok: false, error: "We couldn't save the evidence record. The upload was removed." };
  }
  return { ok: true, item };
}

export async function getEvidenceSignedUrl(
  path: string,
  expiresInSeconds = 300,
): Promise<string | null> {
  const userId = currentUserId();
  if (!userId || !path.startsWith(`${userId}/`)) return null;
  const { data, error } = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error) {
    fail("Opening your file", error);
    return null;
  }
  return data.signedUrl;
}

export async function removeEvidence(id: string) {
  const item = data.evidence.find((entry) => entry.id === id);
  if (item?.storagePath) {
    const removed = await supabase.storage.from(EVIDENCE_BUCKET).remove([item.storagePath]);
    if (removed.error) fail("Removing the stored file", removed.error);
  }
  set((d) => ({ ...d, evidence: d.evidence.filter((e) => e.id !== id) }));
  await persistBlobNow();
}

export function ensurePortfolio(title: string, slug: string) {
  if (data.portfolio || !data.ready || !currentUserId()) return;
  set((d) => ({
    ...d,
    portfolio: {
      title,
      slug,
      sections: [
        { id: "ps-about", type: "about", title: "About me", enabled: true, content: "" },
        { id: "ps-skills", type: "skills", title: "Skills", enabled: true, content: "" },
        { id: "ps-projects", type: "projects", title: "Projects", enabled: true, content: "" },
        {
          id: "ps-experience",
          type: "experience",
          title: "Experience",
          enabled: true,
          content: "",
        },
        { id: "ps-education", type: "education", title: "Education", enabled: true, content: "" },
        { id: "ps-evidence", type: "evidence", title: "Evidence", enabled: true, content: "" },
      ],
      shareLinks: [],
      updatedAt: new Date().toISOString(),
    },
  }));
  persistPortfolio();
}

function persistPortfolio() {
  const userId = currentUserId();
  const p = data.portfolio;
  if (!userId || !p) return;
  void supabase
    .from("portfolio")
    .upsert({
      user_id: userId,
      title: p.title,
      slug: p.slug,
      sections: p.sections as unknown as Json,
      share_links: p.shareLinks as unknown as Json,
      updated_at: p.updatedAt,
    })
    .then((r) => r.error && fail("Saving portfolio", r.error));
}

export function updatePortfolio(patch: Partial<NonNullable<EduData["portfolio"]>>) {
  set((d) =>
    d.portfolio
      ? { ...d, portfolio: { ...d.portfolio, ...patch, updatedAt: new Date().toISOString() } }
      : d,
  );
  persistPortfolio();
}

// Spec: portfolio shares default to 7 days. Expired links simply stop resolving.
// The record id is the bearer token itself: 32 CSPRNG bytes as lowercase hex,
// which is exactly what get_shared_portfolio() accepts.
export function createShareLink(label: string): { id: string; expiresAt: string } {
  if (!data.portfolio || !data.ready || !currentUserId()) {
    return { id: "", expiresAt: "" };
  }
  const id = generateShareToken();
  const expiresAt = shareExpiry();
  set((d) =>
    d.portfolio
      ? {
          ...d,
          portfolio: {
            ...d.portfolio,
            shareLinks: [
              ...d.portfolio.shareLinks,
              { id, createdAt: new Date().toISOString(), expiresAt, revoked: false, label },
            ],
            updatedAt: new Date().toISOString(),
          },
        }
      : d,
  );
  persistPortfolio();
  return { id, expiresAt };
}

export function revokeShareLink(id: string) {
  set((d) =>
    d.portfolio
      ? {
          ...d,
          portfolio: {
            ...d.portfolio,
            shareLinks: d.portfolio.shareLinks.map((s) =>
              s.id === id ? { ...s, revoked: true } : s,
            ),
            updatedAt: new Date().toISOString(),
          },
        }
      : d,
  );
  persistPortfolio();
}

export function isShareValid(link: { id?: string; expiresAt: string; revoked: boolean }) {
  if (link.id && !isValidShareToken(link.id)) return false;
  return !link.revoked && new Date(link.expiresAt).getTime() > Date.now();
}

export { shareUrl };

// ---------- certificates ----------

export interface CertificateUploadMeta {
  name: string;
  issuer: string;
  credentialId: string;
  issueDate: string | null;
  expiryDate: string | null;
  description: string;
  tags: string[];
  visibleInPortfolio?: boolean;
}

export type CertificateUploadResult =
  { ok: true; item: CertificateRecord } | { ok: false; error: string };

export async function uploadCertificateFile(
  file: File,
  meta: CertificateUploadMeta,
): Promise<CertificateUploadResult> {
  const userId = currentUserId();
  if (!userId) return { ok: false, error: "Sign in to upload certificates." };

  const validation = await validateEvidenceFile(file);
  if (!validation.ok) {
    return { ok: false, error: validation.reason ?? "That file cannot be uploaded." };
  }

  const safeName = validation.safeName ?? "certificate";
  const path = evidenceStoragePath(userId, safeName);
  const upload = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .upload(path, file, { contentType: validation.mimeType, upsert: false });

  if (upload.error) {
    fail("Uploading your certificate", upload.error);
    return { ok: false, error: "We couldn't upload that file. Please try again." };
  }

  // Check for duplicate credential_id
  const existing = data.certificates.find(
    (c) => c.credentialId === meta.credentialId && !c.isDuplicate,
  );
  let isDuplicate = false;
  let duplicateOf: string | null = null;
  if (existing) {
    isDuplicate = true;
    duplicateOf = existing.id;
  }

  const item: CertificateRecord = {
    ...meta,
    id: uid("cert"),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    fileName: safeName,
    fileSizeKb: Math.ceil(file.size / 1024),
    sizeBytes: Math.ceil(file.size / 1024),
    storagePath: path,
    visibleInPortfolio: meta.visibleInPortfolio ?? false,
    verificationStatus: "unverified",
    verificationNote: "",
    verifiedAt: null,
    verifiedBy: null,
    isDuplicate,
    duplicateOf,
    documentFingerprint: null,
    ...(validation.mimeType ? { mimeType: validation.mimeType } : {}),
  };

  const userId2 = currentUserId();
  if (!userId2) return { ok: false, error: "Session expired." };
  const res = await (supabase as any).from("certificates").insert({
    id: item.id,
    user_id: userId2,
    name: item.name,
    issuer: item.issuer,
    credential_id: item.credentialId,
    issue_date: item.issueDate,
    expiry_date: item.expiryDate,
    description: item.description,
    file_name: item.fileName,
    file_size_kb: item.fileSizeKb,
    mime_type: item.mimeType,
    storage_path: item.storagePath,
    thumbnail_path: item.thumbnailPath,
    verification_status: item.verificationStatus,
    verification_note: item.verificationNote,
    is_duplicate: item.isDuplicate,
    duplicate_of: item.duplicateOf,
    document_fingerprint: item.documentFingerprint,
    tags: item.tags,
    visible_in_portfolio: item.visibleInPortfolio,
  });

  if (res.error) {
    await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
    fail("Saving certificate record", res.error);
    return { ok: false, error: "We couldn't save the certificate record." };
  }

  set((d) => ({ ...d, certificates: [item, ...d.certificates] }));
  queueBlobPersist();
  return { ok: true, item };
}

export function updateCertificate(id: string, patch: Partial<CertificateRecord>) {
  set((d) => ({
    ...d,
    certificates: d.certificates.map((c) =>
      c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c,
    ),
  }));
  const userId = currentUserId();
  if (!userId) return;
  const updateData: Record<string, unknown> = {};
  if (patch.name !== undefined) updateData["name"] = patch.name;
  if (patch.issuer !== undefined) updateData["issuer"] = patch.issuer;
  if (patch.credentialId !== undefined) updateData["credential_id"] = patch.credentialId;
  if (patch.issueDate !== undefined) updateData["issue_date"] = patch.issueDate;
  if (patch.expiryDate !== undefined) updateData["expiry_date"] = patch.expiryDate;
  if (patch.description !== undefined) updateData["description"] = patch.description;
  if (patch.tags !== undefined) updateData["tags"] = patch.tags;
  if (patch.visibleInPortfolio !== undefined)
    updateData["visible_in_portfolio"] = patch.visibleInPortfolio;
  if (patch.verificationStatus !== undefined)
    updateData["verification_status"] = patch.verificationStatus;
  if (patch.verificationNote !== undefined)
    updateData["verification_note"] = patch.verificationNote;
  updateData["updated_at"] = new Date().toISOString();
  const sb = supabase as any;
  void sb
    .from("certificates")
    .update(updateData)
    .eq("id", id)
    .then((r: any) => r.error && fail("Updating certificate", r.error));
}

export function removeCertificate(id: string) {
  const item = data.certificates.find((entry) => entry.id === id);
  if (item?.storagePath) {
    void supabase.storage.from(EVIDENCE_BUCKET).remove([item.storagePath]);
  }
  set((d) => ({ ...d, certificates: d.certificates.filter((c) => c.id !== id) }));
  const userId = currentUserId();
  if (!userId) return;
  const sb = supabase as any;
  void sb
    .from("certificates")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .then((r: any) => r.error && fail("Removing certificate", r.error));
}

export function getCertificateSignedUrl(
  path: string,
  expiresInSeconds = 300,
): Promise<string | null> {
  const userId = currentUserId();
  if (!userId || !path.startsWith(`${userId}/`)) return Promise.resolve(null);
  return supabase.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrl(path, expiresInSeconds)
    .then((r) => {
      if (r.error) {
        fail("Opening your certificate", r.error);
        return null;
      }
      return r.data.signedUrl;
    });
}

// Record student activity for HOD idle detection
export function recordStudentActivity(activityType: StudentActivity["activityType"]) {
  const userId = currentUserId();
  if (!userId) return;
  const activity: StudentActivity = {
    id: uid("act"),
    studentId: userId,
    activityType,
    activityDate: todayISO(),
    createdAt: new Date().toISOString(),
  };
  set((d) => ({ ...d, studentActivity: [activity, ...d.studentActivity] }));
  const userId2 = currentUserId();
  if (!userId2) return;
  const sb = supabase as any;
  void sb
    .from("student_activity")
    .insert({
      id: activity.id,
      student_id: userId2,
      activity_type: activityType,
      activity_date: activity.activityDate,
    })
    .then((r: any) => r.error && fail("Recording activity", r.error));
}

// Update last activity timestamp on profile
export function updateLastActivity() {
  const userId = currentUserId();
  if (!userId) return;
  void ((supabase as any).from("profiles") as any)
    .update({ last_activity_at: new Date().toISOString() } as any)
    .eq("id", userId)
    .then((r: any) => r.error && fail("Updating last activity", r.error));
}

// ---------- resume (snapshots are immutable) ----------

export function saveWorkingResume(sections: ResumeSection[]) {
  set((d) => ({ ...d, resumes: sections }));
  queueBlobPersist();
}

// Snapshots never mutate after creation — spec rule.
export function createSnapshot(label: string, sections: ResumeSection[], targetRole: string) {
  const snap = {
    id: uid("snap"),
    label,
    createdAt: new Date().toISOString(),
    sections: JSON.parse(JSON.stringify(sections)) as ResumeSection[],
    targetRole,
  };
  set((d) => ({ ...d, snapshots: [snap, ...d.snapshots] }));
  queueBlobPersist();
  return snap.id;
}

export function restoreSnapshot(id: string) {
  const snap = data.snapshots.find((s) => s.id === id);
  if (snap) saveWorkingResume(JSON.parse(JSON.stringify(snap.sections)) as ResumeSection[]);
}

// ---------- opportunities / credentials ----------

export function addOpportunity(o: Omit<Opportunity, "id" | "savedAt">) {
  set((d) => ({
    ...d,
    opportunities: [
      { ...o, id: uid("opp"), savedAt: new Date().toISOString() },
      ...d.opportunities,
    ],
  }));
  queueBlobPersist();
}
export function updateOpportunity(id: string, patch: Partial<Opportunity>) {
  set((d) => ({
    ...d,
    opportunities: d.opportunities.map((o) => (o.id === id ? { ...o, ...patch } : o)),
  }));
  queueBlobPersist();
}
export function removeOpportunity(id: string) {
  set((d) => ({ ...d, opportunities: d.opportunities.filter((o) => o.id !== id) }));
  queueBlobPersist();
}
export function addCredential(c: Omit<CredentialRecord, "id" | "addedAt">) {
  set((d) => ({
    ...d,
    credentials: [{ ...c, id: uid("cred"), addedAt: new Date().toISOString() }, ...d.credentials],
  }));
  queueBlobPersist();
}
export function updateCredential(id: string, patch: Partial<CredentialRecord>) {
  set((d) => ({
    ...d,
    credentials: d.credentials.map((c) => (c.id === id ? { ...c, ...patch } : c)),
  }));
  queueBlobPersist();
}
export function removeCredential(id: string) {
  set((d) => ({ ...d, credentials: d.credentials.filter((c) => c.id !== id) }));
  queueBlobPersist();
}

// ---------- AI suggestions (human approval required before anything is applied) ----------

export function addAiSuggestion(s: Omit<AiSuggestion, "id" | "createdAt" | "status">) {
  const item: AiSuggestion = {
    ...s,
    id: uid("ai"),
    createdAt: new Date().toISOString(),
    status: "pending",
  };
  set((d) => ({ ...d, aiSuggestions: [item, ...d.aiSuggestions] }));
  queueBlobPersist();
  return item.id;
}
export function resolveAiSuggestion(id: string, status: "approved" | "rejected") {
  set((d) => ({
    ...d,
    aiSuggestions: d.aiSuggestions.map((s) => (s.id === id ? { ...s, status } : s)),
  }));
  queueBlobPersist();
}

export function markNotificationRead(id: string) {
  set((d) => ({
    ...d,
    notifications: d.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
  }));
  queueBlobPersist();
}
export function clearNotifications() {
  set((d) => ({ ...d, notifications: [] }));
  queueBlobPersist();
}

// ---------- account data erasure (Settings) ----------

// Deletes every row the signed-in user owns (row-level security enforces the
// scope); the profile row itself can't be deleted (no DELETE policy), so it's
// reset to blank instead.
export async function eraseAllRemoteData() {
  const userId = currentUserId();
  if (!userId) return;
  // Remove stored evidence objects first (owner-scoped folder).
  try {
    const listed = await supabase.storage.from(EVIDENCE_BUCKET).list(userId, { limit: 1000 });
    if (!listed.error && listed.data?.length) {
      const paths: string[] = [];
      for (const entry of listed.data) {
        if (entry.name) {
          const nested = await supabase.storage
            .from(EVIDENCE_BUCKET)
            .list(`${userId}/${entry.name}`, { limit: 1000 });
          if (!nested.error && nested.data?.length) {
            nested.data.forEach(
              (file) => file.name && paths.push(`${userId}/${entry.name}/${file.name}`),
            );
          } else {
            paths.push(`${userId}/${entry.name}`);
          }
        }
      }
      if (paths.length) {
        const removed = await supabase.storage.from(EVIDENCE_BUCKET).remove(paths);
        if (removed.error) fail("Removing stored files", removed.error);
      }
    }
  } catch (err) {
    fail("Removing stored files", err);
  }
  const results = await Promise.all([
    supabase.from("education").delete().eq("user_id", userId),
    supabase.from("experience").delete().eq("user_id", userId),
    supabase.from("skills").delete().eq("user_id", userId),
    supabase.from("target_roles").delete().eq("user_id", userId),
    supabase.from("skill_gap_assessments").delete().eq("user_id", userId),
    supabase.from("roadmaps").delete().eq("user_id", userId),
    supabase.from("task_completions").delete().eq("user_id", userId),
    supabase.from("portfolio").delete().eq("user_id", userId),
    supabase.from("user_data").delete().eq("user_id", userId),
  ]);
  results.forEach((r, i) => r.error && fail(`Erasing data (${i})`, r.error));
  const profRes = await supabase
    .from("profiles")
    .update({
      full_name: "",
      headline: "",
      bio: "",
      location: "",
      college: "",
      graduation_year: "",
      phone: "",
      links: {},
      onboarded: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);
  if (profRes.error) fail("Resetting profile", profRes.error);
  set(() => emptyData());
}

// ---------- Offline queue (CTO Section 18) ----------

let offlineTimer: ReturnType<typeof setTimeout> | null = null;

export function enqueueOffline(action: Omit<OfflineAction, "id" | "createdAt" | "synced">) {
  const item: OfflineAction = {
    ...action,
    id: uid("off"),
    createdAt: new Date().toISOString(),
    synced: false,
  };
  set((d) => ({ ...d, offlineQueue: [...d.offlineQueue, item] }));
  queueBlobPersist();
  // Attempt sync when back online.
  if (typeof window !== "undefined" && navigator.onLine) {
    if (offlineTimer) clearTimeout(offlineTimer);
    offlineTimer = setTimeout(syncOfflineQueue, 2000);
  }
}

export async function syncOfflineQueue(): Promise<void> {
  const userId = currentUserId();
  if (!userId) return;
  const pending = data.offlineQueue.filter((a) => !a.synced);
  for (const action of pending) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await applyOfflineAction(userId, action);
      set((d) => ({
        ...d,
        offlineQueue: d.offlineQueue.map((a) => (a.id === action.id ? { ...a, synced: true } : a)),
      }));
      queueBlobPersist();
    } catch (err) {
      // Leave unsynced; will retry on next online tick.
      console.warn("[EduPort] offline sync failed for", action.id, err);
    }
  }
}

async function applyOfflineAction(userId: string, action: OfflineAction): Promise<void> {
  // Offline actions are persisted through the user_data blob, so syncing just
  // re-writes the blob to the server.
  await persistBlobNow();
}

// ---------- Activity history / audit (CTO Section 13) ----------

export function recordActivity(entry: Omit<ActivityHistoryEntry, "id" | "createdAt">) {
  const item: ActivityHistoryEntry = {
    ...entry,
    id: uid("act"),
    createdAt: new Date().toISOString(),
  };
  set((d) => ({ ...d, activityHistory: [item, ...d.activityHistory].slice(0, 500) }));
  queueBlobPersist();
  const userId = currentUserId();
  if (!userId) return;
  void (supabase as any)
    .from("audit_logs")
    .insert({
      id: item.id,
      actor_id: item.actorId,
      actor_role: item.actorRole,
      action: item.action,
      target_type: item.targetType,
      target_id: item.targetId,
      metadata: item.metadata,
      created_at: item.createdAt,
    })
    .then((r: any) => r.error && fail("Recording activity", r.error));
}

// ---------- Document Store (CTO Section 3) ----------

const DOCUMENT_BUCKET = "documents";

export function addDocument(
  doc: Omit<DocumentRecord, "id" | "createdAt" | "updatedAt" | "versions">,
) {
  const id = uid("doc");
  const now = new Date().toISOString();
  const version: DocumentVersion = {
    id: uid("ver"),
    documentId: id,
    version: 1,
    fileName: doc.fileName,
    fileSizeKb: doc.fileSizeKb,
    mimeType: doc.mimeType,
    storagePath: doc.storagePath,
    uploadedAt: now,
    uploadedBy: doc.ownerId,
    changeNote: "Initial upload",
  };
  const item: DocumentRecord = {
    ...doc,
    id,
    status: "active",
    currentVersion: 1,
    versions: [version],
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  set((d) => ({ ...d, documents: [item, ...d.documents] }));
  recordActivity({
    actorId: doc.ownerId,
    actorRole: "student",
    action: "document.upload",
    targetType: "document",
    targetId: id,
    targetTitle: doc.title,
    metadata: { category: doc.category, fileSizeKb: doc.fileSizeKb },
  });
  const userId = currentUserId();
  if (!userId) return;
  if (typeof window !== "undefined" && !navigator.onLine) {
    enqueueOffline({ type: "document.create", payload: item });
    return;
  }
  // Persist through the user_data blob (same pattern as evidence/resumes).
  void persistBlobNow().catch((r) => r.error && fail("Saving document", r.error));
}

export function updateDocument(id: string, patch: Partial<DocumentRecord>) {
  const userId = currentUserId();
  if (!userId) return;
  const existing = data.documents.find((d) => d.id === id);
  set((d) => ({
    ...d,
    documents: d.documents.map((doc) =>
      doc.id === id ? { ...doc, ...patch, updatedAt: new Date().toISOString() } : doc,
    ),
  }));
  recordActivity({
    actorId: userId,
    actorRole: "student",
    action: "document.update",
    targetType: "document",
    targetId: id,
    targetTitle: existing?.title ?? "",
    metadata: patch,
  });
  if (typeof window !== "undefined" && !navigator.onLine) {
    enqueueOffline({ type: "document.update", payload: { id, patch } });
    return;
  }
  void persistBlobNow().catch((r) => r.error && fail("Updating document", r.error));
}

export function addDocumentVersion(
  documentId: string,
  file: File,
  changeNote: string,
  mimeType: string,
): Promise<{ ok: true; version: DocumentVersion } | { ok: false; error: string }> {
  const userId = currentUserId();
  if (!userId) return Promise.resolve({ ok: false, error: "Sign in to upload a new version." });
  const doc = data.documents.find((d) => d.id === documentId);
  if (!doc) return Promise.resolve({ ok: false, error: "Document not found." });

  const safeName = `v${doc.currentVersion + 1}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const path = `documents/${userId}/${documentId}/${safeName}`;
  return (supabase as any).storage
    .from(DOCUMENT_BUCKET)
    .upload(path, file, { contentType: mimeType, upsert: false })
    .then((r: any) => {
      if (r.error) return { ok: false, error: r.error?.message || "Upload failed." };
      const nextVersion = doc.currentVersion + 1;
      const version: DocumentVersion = {
        id: uid("ver"),
        documentId,
        version: nextVersion,
        fileName: file.name,
        fileSizeKb: Math.ceil(file.size / 1024),
        mimeType,
        storagePath: path,
        uploadedAt: new Date().toISOString(),
        uploadedBy: userId,
        changeNote,
      };
      set((d) => ({
        ...d,
        documents: d.documents.map((d2) =>
          d2.id === documentId
            ? {
                ...d2,
                currentVersion: nextVersion,
                versions: [...d2.versions, version],
                updatedAt: new Date().toISOString(),
              }
            : d2,
        ),
      }));
      queueBlobPersist();
      recordActivity({
        actorId: userId,
        actorRole: "student",
        action: "document.update",
        targetType: "document",
        targetId: documentId,
        targetTitle: doc.title,
        metadata: { newVersion: nextVersion, changeNote },
      });
      return { ok: true, version };
    });
}

export function softDeleteDocument(id: string) {
  const userId = currentUserId();
  if (!userId) return;
  const doc = data.documents.find((d) => d.id === id);
  if (!doc) return;
  set((d) => ({
    ...d,
    documents: d.documents.map((d2) =>
      d2.id === id ? { ...d2, status: "deleted", deletedAt: new Date().toISOString() } : d2,
    ),
  }));
  recordActivity({
    actorId: userId,
    actorRole: "student",
    action: "document.delete",
    targetType: "document",
    targetId: id,
    targetTitle: doc.title,
    metadata: {},
  });
  if (typeof window !== "undefined" && !navigator.onLine) {
    enqueueOffline({ type: "document.delete", payload: { id } });
    return;
  }
  void persistBlobNow().catch((r) => r.error && fail("Deleting document", r.error));
}

export function restoreDocument(id: string) {
  const userId = currentUserId();
  if (!userId) return;
  const doc = data.documents.find((d) => d.id === id);
  if (!doc) return;
  set((d) => ({
    ...d,
    documents: d.documents.map((d2) =>
      d2.id === id ? { ...d2, status: "active", deletedAt: null } : d2,
    ),
  }));
  recordActivity({
    actorId: userId,
    actorRole: "student",
    action: "document.restore",
    targetType: "document",
    targetId: id,
    targetTitle: doc.title,
    metadata: {},
  });
  void persistBlobNow().catch((r) => r.error && fail("Restoring document", r.error));
}

export function getDocumentSignedUrl(path: string, expiresInSeconds = 300): Promise<string | null> {
  const userId = currentUserId();
  if (!userId || (!path.startsWith(`${userId}/`) && !path.startsWith(`documents/${userId}/`)))
    return Promise.resolve(null);
  return supabase.storage
    .from(DOCUMENT_BUCKET)
    .createSignedUrl(path, expiresInSeconds)
    .then((r) => {
      if (r.error) {
        fail("Opening your document", r.error);
        return null;
      }
      return r.data.signedUrl;
    });
}

export function logDocumentAccess(
  documentId: string,
  viewerId: string,
  viewerRole: string,
  action: DocumentAccessLog["action"],
) {
  const entry: DocumentAccessLog = {
    id: uid("dal"),
    documentId,
    viewerId,
    viewerRole,
    action,
    accessedAt: new Date().toISOString(),
  };
  set((d) => ({
    ...d,
    documentAccessLogs: [entry, ...d.documentAccessLogs].slice(0, 500),
  }));
  queueBlobPersist();
  recordActivity({
    actorId: viewerId,
    actorRole: viewerRole,
    action: action === "download" ? "document.download" : "document.view",
    targetType: "document",
    targetId: documentId,
    metadata: { accessAction: action },
  });
}

// ---------- Badge engine (CTO Section 9) ----------

const BADGE_CRITERIA: BadgeCriteria[] = [
  {
    id: "badge-bronze",
    level: "bronze",
    name: "Bronze Achiever",
    description: "First verified certification or completed project.",
    minVerifiedCertifications: 1,
  },
  {
    id: "badge-silver",
    level: "silver",
    name: "Silver Achiever",
    description: "Two verified certifications and two completed projects.",
    minVerifiedCertifications: 2,
    minCompletedProjects: 2,
  },
  {
    id: "badge-gold",
    level: "gold",
    name: "Gold Achiever",
    description: "Four verified certifications, four projects, and one completed roadmap.",
    minVerifiedCertifications: 4,
    minCompletedProjects: 4,
    minRoadmapsCompleted: 1,
  },
  {
    id: "badge-diamond",
    level: "diamond",
    name: "Diamond Achiever",
    description: "Six verified certifications, six projects, two roadmaps, strong academics.",
    minVerifiedCertifications: 6,
    minCompletedProjects: 6,
    minRoadmapsCompleted: 2,
    minAcademicPerformance: 75,
  },
  {
    id: "badge-platinum",
    level: "platinum",
    name: "Platinum Achiever",
    description: "Ten verified certifications, ten projects, three roadmaps, excellent academics.",
    minVerifiedCertifications: 10,
    minCompletedProjects: 10,
    minRoadmapsCompleted: 3,
    minAcademicPerformance: 85,
  },
];

export function evaluateBadges(d: EduData): { earned: BadgeRecord[]; eligible: BadgeCriteria[] } {
  const verifiedCerts = d.certificates.filter((c) => c.verificationStatus === "verified").length;
  const completedProjects = d.evidence.filter((e) => e.kind === "project").length;
  const completedRoadmaps = d.roadmaps.filter((r) => r.status === "archived").length;
  // Academic performance proxy: from profile or assessments
  const latestAssessment = d.assessments[0];
  const academicPerf = latestAssessment ? latestAssessment.readiness : 0;

  const earnedLevels = new Set(d.badges.map((b) => b.level));
  const eligible: BadgeCriteria[] = [];

  for (const criteria of BADGE_CRITERIA) {
    if (earnedLevels.has(criteria.level)) continue;
    let ok = true;
    if (
      criteria.minVerifiedCertifications !== undefined &&
      verifiedCerts < criteria.minVerifiedCertifications
    )
      ok = false;
    if (
      criteria.minCompletedProjects !== undefined &&
      completedProjects < criteria.minCompletedProjects
    )
      ok = false;
    if (
      criteria.minRoadmapsCompleted !== undefined &&
      completedRoadmaps < criteria.minRoadmapsCompleted
    )
      ok = false;
    if (
      criteria.minAcademicPerformance !== undefined &&
      academicPerf < criteria.minAcademicPerformance
    )
      ok = false;
    if (ok) eligible.push(criteria);
  }

  const earned = d.badges.filter((b) => b.verificationStatus === "verified");
  return { earned, eligible };
}

export function awardBadge(userId: string, criteria: BadgeCriteria) {
  const already = data.badges.find(
    (b) => b.badgeId === criteria.id && b.verificationStatus === "verified",
  );
  if (already) return;
  const badge: BadgeRecord = {
    id: uid("badge"),
    userId,
    badgeId: criteria.id,
    level: criteria.level,
    name: criteria.name,
    earnedAt: new Date().toISOString(),
    criteriaSnapshot: criteria,
    verificationStatus: "pending",
    visibleInPortfolio: true,
  };
  set((d) => ({ ...d, badges: [badge, ...d.badges] }));
  recordActivity({
    actorId: userId,
    actorRole: "student",
    action: "badge.award",
    targetType: "badge",
    targetId: badge.id,
    targetTitle: criteria.name,
    metadata: { level: criteria.level },
  });
  queueBlobPersist();
}

// ---------- Support tickets (CTO Section 12) ----------

export function addSupportTicket(ticket: Omit<SupportTicket, "id" | "createdAt" | "updatedAt">) {
  const id = uid("ticket");
  const now = new Date().toISOString();
  const item: SupportTicket = { ...ticket, id, createdAt: now, updatedAt: now };
  set((d) => ({ ...d, supportTickets: [item, ...d.supportTickets] }));
  queueBlobPersist();
  const userId = currentUserId();
  if (!userId) return;
  void (supabase as any)
    .from("support_tickets")
    .insert({
      id: item.id,
      student_id: item.studentId,
      category: item.category,
      priority: item.priority,
      status: item.status,
      title: item.title,
      description: item.description,
      assigned_department: item.assignedDepartment ?? null,
      assigned_to: item.assignedTo ?? null,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
      attachments: item.attachments,
    })
    .then((r: any) => r.error && fail("Creating support ticket", r.error));
}

export function updateSupportTicket(id: string, patch: Partial<SupportTicket>) {
  const userId = currentUserId();
  if (!userId) return;
  set((d) => ({
    ...d,
    supportTickets: d.supportTickets.map((t) =>
      t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t,
    ),
  }));
  queueBlobPersist();
  void (supabase as any)
    .from("support_tickets")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .then((r: any) => r.error && fail("Updating ticket", r.error));
}

export function addChatMessage(msg: Omit<ChatMessage, "id" | "createdAt">) {
  const item: ChatMessage = {
    ...msg,
    id: uid("chat"),
    createdAt: new Date().toISOString(),
    read: false,
  };
  set((d) => ({ ...d, chatMessages: [...d.chatMessages, item].slice(0, 500) }));
  queueBlobPersist();
}

// ---------- derived helpers ----------

export function profileCompletion(d: EduData): { pct: number; missing: string[] } {
  const p = d.profile;
  const checks: [string, boolean][] = [
    ["Full name", Boolean(p?.fullName)],
    ["Headline", Boolean(p?.headline)],
    ["About", Boolean(p?.bio)],
    ["Location", Boolean(p?.location)],
    ["College / program", Boolean(p?.college)],
    ["Education added", d.education.length > 0],
    ["Skills rated (3+)", d.skills.length >= 3],
    ["Target role picked", d.targetRoles.length > 0],
    [
      "Experience or projects",
      d.experience.length > 0 || d.evidence.some((e) => e.kind === "project"),
    ],
    ["Resume started", d.resumes.some((r) => r.body.trim().length > 0)],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  return {
    pct: Math.round((passed / checks.length) * 100),
    missing: checks.filter(([, ok]) => !ok).map(([label]) => label),
  };
}

export function activeRoadmap(d: EduData): Roadmap | null {
  return d.roadmaps.find((r) => r.status === "active") ?? null;
}

export function roadmapProgress(r: Roadmap): { done: number; total: number; pct: number } {
  const done = r.tasks.filter((t) => t.doneAt).length;
  const total = r.tasks.length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}
