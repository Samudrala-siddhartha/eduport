import { describe, expect, it } from "vitest";
import { computeStreak } from "@/lib/store";

const at = (date: string) => ({ date });

describe("computeStreak", () => {
  it("returns zero for no activity", () => {
    expect(computeStreak([])).toEqual({ current: 0, longest: 0, activeDays: 0 });
  });

  it("counts a streak across a month boundary", () => {
    const streak = computeStreak([at("2026-11-29"), at("2026-11-30"), at("2026-12-01")]);
    expect(streak.longest).toBe(3);
    expect(streak.activeDays).toBe(3);
  });

  it("counts a streak across a year boundary", () => {
    const streak = computeStreak([at("2026-12-31"), at("2027-01-01")]);
    expect(streak.longest).toBe(2);
    expect(streak.activeDays).toBe(2);
  });

  it("deduplicates multiple completions on the same day", () => {
    const streak = computeStreak([at("2026-11-24"), at("2026-11-24"), at("2026-11-23")]);
    expect(streak.activeDays).toBe(2);
    expect(streak.longest).toBe(2);
  });

  it("ignores malformed dates", () => {
    const streak = computeStreak([at("not-a-date"), at("2026-11-24")]);
    expect(streak.activeDays).toBe(1);
  });
});
