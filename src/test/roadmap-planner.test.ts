import { describe, expect, it } from "vitest";
import {
  analyzePortfolioForRole,
  checkPortfolioReadiness,
  DEFAULT_PORTFOLIO_SECTIONS,
  generatePortfolioAwareRoadmap,
  validateTaskSubmission,
} from "../lib/roadmap-planner";

describe("Roadmap Planner & Portfolio Configuration", () => {
  it("distinguishes verified skills from unverified self-reported skills", () => {
    const analysis = analyzePortfolioForRole(
      "Full Stack Developer",
      [
        { skill_name: "React", proficiency: "Intermediate", has_evidence: true },
        { skill_name: "TypeScript", proficiency: "Advanced", has_evidence: false },
      ],
      [{ topic: "React", proficiency: "Intermediate" }],
    );
    expect(analysis.strengths).toContain("React");
    expect(analysis.unverifiedSelfReported).toContain("TypeScript");
    expect(analysis.missingSkills).toContain("SQL");
  });

  it("flags infeasible roadmap schedules when estimated hours exceed available hours", () => {
    const plan = generatePortfolioAwareRoadmap(
      {
        targetRole: "Full Stack Developer",
        topics: [
          { topic: "React", proficiency: "Beginner" },
          { topic: "TypeScript", proficiency: "Beginner" },
          { topic: "SQL", proficiency: "Beginner" },
        ],
        durationMonths: 1,
        weeklyHours: 2,
        budget: "free_first",
      },
      [],
    );
    expect(plan.isFeasible).toBe(false);
    expect(plan.feasibilityWarning).toContain("exceeds your available");
    expect(plan.levels[0].state).toBe("Available");
    expect(plan.levels[1].state).toBe("Locked");
  });

  it("validates task submissions (text optional with image, image optional with text)", () => {
    expect(validateTaskSubmission({ requiresEvidence: true }).valid).toBe(false);
    expect(validateTaskSubmission({ requiresEvidence: true, text: "Completed lab" }).valid).toBe(true);
    expect(
      validateTaskSubmission({
        requiresEvidence: true,
        imageFile: { name: "proof.png", sizeBytes: 1024, mimeType: "image/png" },
      }).valid,
    ).toBe(true);
    expect(
      validateTaskSubmission({
        requiresEvidence: true,
        imageFile: { name: "bad.exe", sizeBytes: 1024, mimeType: "application/x-msdownload" },
      }).valid,
    ).toBe(false);
  });

  it("keeps private contact info hidden by default and runs portfolio readiness checks", () => {
    const contact = DEFAULT_PORTFOLIO_SECTIONS.find((s) => s.key === "contact");
    expect(contact?.visible).toBe(false);

    const readiness = checkPortfolioReadiness({
      hasHeadline: false,
      projects: [{ title: "App", description: "", tags: [] }],
      skillsWithoutEvidence: 2,
    });
    expect(readiness.ready).toBe(false);
    expect(readiness.warnings.length).toBe(4);
  });
});
