import { describe, expect, it } from "vitest";
import {
  avatarStoragePath,
  certificateStoragePath,
  isOwnerStoragePath,
  MAX_MEDIA_BYTES,
  validateMediaFile,
} from "@/lib/media";
import {
  evaluateInactivity,
  INACTIVITY_REMINDER_MESSAGE,
  INACTIVITY_WARNING_MESSAGE,
} from "@/lib/inactivity";
import { REGISTRATION_ROLES, signUpSchema } from "@/features/auth/schema";
import { isValidShareToken, generateShareToken } from "@/lib/share";
import type { EduData } from "@/lib/types";

function makeEduData(partial: Partial<EduData> = {}): EduData {
  return {
    version: 1,
    ready: true,
    onboarded: true,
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
    resumes: [],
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
    ...partial,
  };
}

describe("Private media validation (eduport-private-media)", () => {
  it("builds owner-scoped avatar and certificate storage paths", () => {
    const uid = "user-123";
    expect(avatarStoragePath(uid, "png")).toBe("user-123/avatar.png");
    expect(certificateStoragePath(uid, "cert.pdf")).toMatch(/^user-123\/certificates\/.+-cert\.pdf$/);
    expect(isOwnerStoragePath(uid, "user-123/avatar.png")).toBe(true);
    expect(isOwnerStoragePath(uid, "other-user/avatar.png")).toBe(false);
    expect(isOwnerStoragePath(uid, "user-123/../other/avatar.png")).toBe(false);
  });

  it("accepts a valid PDF with matching magic bytes", async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    const file = new File([pdfBytes], "degree.pdf", { type: "application/pdf" });
    const res = await validateMediaFile(file, "certificate");
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe("application/pdf");
  });

  it("blocks executables, scripts, HTML, and spoofed files", async () => {
    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], "setup.exe", {
      type: "application/octet-stream",
    });
    expect((await validateMediaFile(exe)).ok).toBe(false);

    const html = new File(["<script>alert(1)</script>"], "evil.html", { type: "text/html" });
    expect((await validateMediaFile(html)).ok).toBe(false);

    const spoofed = new File(["not a pdf at all"], "fake.pdf", { type: "application/pdf" });
    expect((await validateMediaFile(spoofed)).ok).toBe(false);
  });

  it("rejects files exceeding 10 MB", async () => {
    const big = new File([new Uint8Array(MAX_MEDIA_BYTES + 1)], "huge.pdf", {
      type: "application/pdf",
    });
    const res = await validateMediaFile(big);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("10 MB");
  });
});

describe("Student inactivity engine", () => {
  const now = Date.parse("2026-12-19T12:00:00.000Z");

  it("triggers 21-day reminder only after 21 days without qualifying activity", () => {
    const d20 = makeEduData({
      completions: [
        {
          id: "r1:t1",
          roadmapId: "r1",
          taskId: "t1",
          date: "2026-11-29",
          completedAt: new Date(now - 20 * 86_400_000).toISOString(),
          activityMinutes: 30,
        },
      ],
    });
    expect(evaluateInactivity(d20, now).reminder21Active).toBe(false);

    const d22 = makeEduData({
      completions: [
        {
          id: "r1:t1",
          roadmapId: "r1",
          taskId: "t1",
          date: "2026-11-27",
          completedAt: new Date(now - 22 * 86_400_000).toISOString(),
          activityMinutes: 30,
        },
      ],
    });
    const s22 = evaluateInactivity(d22, now);
    expect(s22.reminder21Active).toBe(true);
    expect(s22.warning45Active).toBe(false);
    expect(INACTIVITY_REMINDER_MESSAGE).toBe(
      "Time to get back on track! It's been 3 weeks since your last milestone.",
    );
  });

  it("triggers 45-day warning after 45 days and resolves when qualifying activity resumes", () => {
    const d50 = makeEduData({
      evidence: [
        {
          id: "ev-1",
          title: "Project",
          kind: "project",
          description: "",
          tags: [],
          addedAt: new Date(now - 50 * 86_400_000).toISOString(),
        },
      ],
    });
    const s50 = evaluateInactivity(d50, now);
    expect(s50.warning45Active).toBe(true);
    expect(INACTIVITY_WARNING_MESSAGE).toBe(
      "Notice: Extended Inactivity (45+ days). Your academic progress and roadmap momentum are currently paused.",
    );

    const recovered = makeEduData({
      ...d50,
      certificates: [
        {
          id: "cert-1",
          name: "SQL Basics",
          issuer: "Test",
          credentialId: "",
          issueDate: null,
          expiryDate: null,
          description: "",
          verificationStatus: "unverified",
          verificationNote: "",
          verifiedAt: null,
          verifiedBy: null,
          isDuplicate: false,
          duplicateOf: null,
          documentFingerprint: null,
          tags: [],
          visibleInPortfolio: false,
          createdAt: new Date(now - 2 * 86_400_000).toISOString(),
          updatedAt: new Date(now - 2 * 86_400_000).toISOString(),
        },
      ],
    });
    const sr = evaluateInactivity(recovered, now);
    expect(sr.reminder21Active).toBe(false);
    expect(sr.warning45Active).toBe(false);
  });
});

describe("Role registration security", () => {
  it("never exposes admin as a public registration option", () => {
    expect(REGISTRATION_ROLES).toEqual(["student", "hod", "hr"]);
    expect((REGISTRATION_ROLES as readonly string[]).includes("admin")).toBe(false);
  });

  it("rejects admin in signUpSchema and requires institutional fields for HOD/HR", () => {
    const adminAttempt = signUpSchema.safeParse({
      fullName: "Attacker",
      email: "siddu.dude.dev@gmail.com",
      accountType: "admin",
      password: "Password1",
      confirmPassword: "Password1",
    });
    expect(adminAttempt.success).toBe(false);

    const incompleteHod = signUpSchema.safeParse({
      fullName: "Dr. Rao",
      email: "rao@college.edu",
      accountType: "hod",
      password: "Password1",
      confirmPassword: "Password1",
    });
    expect(incompleteHod.success).toBe(false);

    const validHod = signUpSchema.safeParse({
      fullName: "Dr. Rao",
      email: "rao@college.edu",
      accountType: "hod",
      employeeId: "EMP-101",
      designation: "Professor & HOD",
      institution: "ABC Engineering College",
      department: "Computer Science",
      password: "Password1",
      confirmPassword: "Password1",
    });
    expect(validHod.success).toBe(true);
  });
});

describe("Portfolio share token contract", () => {
  it("generates valid 64-char lowercase hex tokens", () => {
    const token = generateShareToken();
    expect(isValidShareToken(token)).toBe(true);
    expect(isValidShareToken("short-token")).toBe(false);
    expect(isValidShareToken("A".repeat(64))).toBe(false);
  });
});
