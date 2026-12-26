// Student inactivity evaluation engine (idempotent, timezone-aware UTC).
// Qualifying activities ONLY:
//   1. Roadmap task completion (task_completions.completedAt)
//   2. Evidence upload (evidence.addedAt)
//   3. Certificate upload (certificates.createdAt / credentials.addedAt)
// Page visits, logins, and profile edits NEVER count as qualifying activity.

import type { EduData } from "./types";

export const INACTIVITY_REMINDER_DAYS = 21;
export const INACTIVITY_WARNING_DAYS = 45;

export const INACTIVITY_REMINDER_MESSAGE =
  "Time to get back on track! It's been 3 weeks since your last milestone.";
export const INACTIVITY_WARNING_MESSAGE =
  "Notice: Extended Inactivity (45+ days). Your academic progress and roadmap momentum are currently paused.";

export interface InactivityStatus {
  lastQualifyingActivityAt: string | null;
  daysInactive: number;
  reminder21Active: boolean;
  warning45Active: boolean;
  periodKey: string;
}

export function getLatestQualifyingActivity(data: EduData): string | null {
  const timestamps: number[] = [];

  for (const c of data.completions) {
    const t = Date.parse(c.completedAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }
  for (const e of data.evidence) {
    const t = Date.parse(e.addedAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }
  for (const cert of data.certificates) {
    const t = Date.parse(cert.createdAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }
  for (const cred of data.credentials) {
    const t = Date.parse(cred.addedAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }

  if (timestamps.length === 0) {
    // Fall back to profile creation/update only if no qualifying activity has ever occurred
    return null;
  }
  return new Date(Math.max(...timestamps)).toISOString();
}

export function evaluateInactivity(
  data: EduData,
  nowMs: number = Date.now(),
  accountCreatedAt?: string | null,
): InactivityStatus {
  const lastQual = getLatestQualifyingActivity(data);
  const referenceIso = lastQual ?? accountCreatedAt ?? null;
  if (!referenceIso) {
    return {
      lastQualifyingActivityAt: null,
      daysInactive: 0,
      reminder21Active: false,
      warning45Active: false,
      periodKey: "none",
    };
  }

  const refMs = Date.parse(referenceIso);
  if (!Number.isFinite(refMs)) {
    return {
      lastQualifyingActivityAt: null,
      daysInactive: 0,
      reminder21Active: false,
      warning45Active: false,
      periodKey: "none",
    };
  }

  const daysInactive = Math.max(0, Math.floor((nowMs - refMs) / 86_400_000));
  const periodKey = new Date(refMs).toISOString().slice(0, 10);

  return {
    lastQualifyingActivityAt: lastQual,
    daysInactive,
    reminder21Active: daysInactive >= INACTIVITY_REMINDER_DAYS,
    warning45Active: daysInactive >= INACTIVITY_WARNING_DAYS,
    periodKey,
  };
}

export function inactivityNotificationId(periodKey: string, thresholdDays: 21 | 45): string {
  return `inactivity-${periodKey}-${thresholdDays}`;
}
