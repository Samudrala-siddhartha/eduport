import { describe, expect, it } from "vitest";
import {
  buildDriveDayCard,
  calculateFreshnessStatus,
  groupSkillsForRadar,
  runConsistencyChecks,
  selectGrillQuestions,
  sliceTasksByTimeBudget,
  summarizeDriveFeedback,
  validateMiniTrackCompletion,
} from "../lib/career-intelligence";

describe("Career Intelligence Modules", () => {
  it("calculates skill freshness boundaries (0-59 Active, 60-119 Fading, 120+ Rusty)", () => {
    expect(calculateFreshnessStatus(0)).toBe("Active");
    expect(calculateFreshnessStatus(59)).toBe("Active");
    expect(calculateFreshnessStatus(60)).toBe("Fading");
    expect(calculateFreshnessStatus(119)).toBe("Fading");
    expect(calculateFreshnessStatus(120)).toBe("Rusty");
  });

  it("groups skills into Active, Fading, and Rusty sorted oldest-used first", () => {
    const now = new Date("2026-12-26T00:00:00Z");
    const radar = groupSkillsForRadar(
      [
        { id: "1", skill_name: "React", proficiency_level: "Advanced", last_active_date: "2026-12-20T00:00:00Z" },
        { id: "2", skill_name: "SQL", proficiency_level: "Intermediate", last_active_date: "2026-08-01T00:00:00Z" },
        { id: "3", skill_name: "Docker", proficiency_level: "Beginner", last_active_date: "2026-10-15T00:00:00Z" },
      ],
      now,
    );
    expect(radar.active.map((s) => s.skill_name)).toEqual(["React"]);
    expect(radar.fading.map((s) => s.skill_name)).toEqual(["Docker"]);
    expect(radar.rusty.map((s) => s.skill_name)).toEqual(["SQL"]);
  });

  it("summarizes drive feedback patterns only from actual recorded data", () => {
    const summary = summarizeDriveFeedback([
      { id: "1", company_name: "Acme", round_failed: "Technical", missed_topic: "Indexing", drive_date: "2026-12-01" },
      { id: "2", company_name: "Beta", round_failed: "Technical", missed_topic: "Indexing", drive_date: "2026-12-10" },
    ]);
    expect(summary.total).toBe(2);
    expect(summary.repeatedTopics[0]).toEqual({ topic: "Indexing", count: 2 });
    expect(summary.patterns[0]).toContain("Technical interviews");
  });

  it("prioritizes Missed and Need Practice questions in Grill Me", () => {
    const selected = selectGrillQuestions(
      [
        { id: "q1", tech_tag: "React", difficulty: "intermediate", question_text: "Q1", expected_points: [] },
        { id: "q2", tech_tag: "React", difficulty: "intermediate", question_text: "Q2", expected_points: [] },
      ],
      [{ question_id: "q2", confidence_rating: "Missed", attempted_at: "2026-12-20T00:00:00Z" }],
      ["React"],
      2,
    );
    expect(selected[0].id).toBe("q2");
  });

  it("detects unsupported skill claims, stale active claims, and timeline clusters", () => {
    const now = new Date("2026-12-26T00:00:00Z");
    const warnings = runConsistencyChecks(
      [{ id: "s1", skill_name: "Go", proficiency_level: "Advanced", last_active_date: "2026-09-01T00:00:00Z", linked_projects: [] }],
      [
        { id: "p1", title: "A", completed_at: "2026-11-01" },
        { id: "p2", title: "B", completed_at: "2026-11-01" },
        { id: "p3", title: "C", completed_at: "2026-11-01" },
      ],
      now,
    );
    expect(warnings.some((w) => w.type === "unsupported_skill_claim")).toBe(true);
    expect(warnings.some((w) => w.type === "stale_active_claim")).toBe(true);
    expect(warnings.some((w) => w.type === "timeline_cluster")).toBe(true);
  });

  it("builds Drive-Day Focus Card and slices tasks by time budget", () => {
    const now = new Date("2026-12-26T00:00:00Z");
    const radar = groupSkillsForRadar(
      [
        { id: "1", skill_name: "React", proficiency_level: "Advanced", last_active_date: "2026-12-20T00:00:00Z" },
        { id: "2", skill_name: "SQL", proficiency_level: "Intermediate", last_active_date: "2026-08-01T00:00:00Z" },
      ],
      now,
    );
    const feedbackSummary = summarizeDriveFeedback([]);
    const card = buildDriveDayCard({
      radar,
      grillQuestions: [],
      feedbackSummary,
      projects: [{ id: "p1", title: "EduPort", tags: ["React"] }],
    });
    expect(card.topActiveSkills).toHaveLength(1);
    expect(card.focusWeakness).toBe("SQL");

    const task = sliceTasksByTimeBudget(
      [
        { id: "t1", title: "SQL Drill", skill_name: "SQL", estimated_minutes: 30, completed: false, prerequisites_met: true },
        { id: "t2", title: "React Drill", skill_name: "React", estimated_minutes: 15, completed: false, prerequisites_met: true },
      ],
      { minutes: 30, radar, feedbackSummary },
    );
    expect(task?.id).toBe("t1");
  });

  it("validates Mini-Track completion requires all steps and valid URL", () => {
    expect(validateMiniTrackCompletion(["s1", "s2"], ["s1"], "https://github.com/a/b").eligible).toBe(false);
    expect(validateMiniTrackCompletion(["s1", "s2"], ["s1", "s2"], "not-a-url").eligible).toBe(false);
    expect(validateMiniTrackCompletion(["s1", "s2"], ["s1", "s2"], "https://github.com/a/b").eligible).toBe(true);
  });
});
