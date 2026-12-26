// Explainable skill-gap analysis: compares rated skills against the target role's
// requirement library and produces a readiness estimate with its reasoning.

import { ROLE_LIBRARY, ROLE_LIBRARY_NOTE } from "./catalog";
import type { ProficiencyLevel, SkillGapAssessment, SkillGapItem, Skill } from "./types";
import { uid } from "./store";

export function assessRole(roleId: string, skills: Skill[]): SkillGapAssessment | null {
  const role = ROLE_LIBRARY.find((r) => r.id === roleId);
  if (!role) return null;

  const items: SkillGapItem[] = role.requirements.map((req) => {
    const owned = skills.find((s) => s.name.toLowerCase() === req.skill.toLowerCase());
    const current = owned?.level ?? 0;
    const gap = Math.max(0, req.minLevel - current);
    return {
      skill: req.skill,
      category: req.category,
      current,
      required: req.minLevel,
      gap,
      weight: req.weight,
      why: req.why,
      recommendation:
        gap === 0
          ? current > req.minLevel
            ? "Meets the bar — keep it sharp and add evidence (project or certificate)."
            : "Exactly at the bar — strengthen with a real project to stand out."
          : gap <= 2
            ? `Closest win: focused practice for ~${gap * 10}h should lift this.`
            : "Large gap — schedule dedicated weeks in your roadmap before applying.",
    };
  });

  const maxScore = role.requirements.reduce((s, r) => s + r.weight * 5, 0);
  const score = items.reduce((s, it) => s + it.weight * Math.min(5, it.current), 0);
  const readiness = Math.round((score / maxScore) * 100);

  const strongest = [...items]
    .sort((a, b) => b.current - a.current)
    .slice(0, 2)
    .map((i) => i.skill);
  const gaps = items.filter((i) => i.gap > 0).sort((a, b) => b.weight * b.gap - a.weight * a.gap);
  const topGaps = gaps
    .slice(0, 3)
    .map((g) => `${g.skill} (needs level ${g.required}, you're at ${g.current})`);

  const explainer = [
    `Weighted average of your rated skills against ${role.title} requirements — not a prediction of hiring outcomes.`,
    gaps.length === 0
      ? "No requirement gaps detected at the levels in the role library."
      : `Biggest gaps: ${topGaps.join("; ")}.`,
    `Your strongest areas: ${strongest.join(", ") || "not yet rated"}.`,
    ROLE_LIBRARY_NOTE,
  ];

  return {
    id: uid("sga"),
    roleId,
    roleTitle: role.title,
    createdAt: new Date().toISOString(),
    items: items.sort((a, b) => b.gap * b.weight - a.gap * a.weight),
    readiness,
    readinessExplainer: explainer,
  };
}

export const levelLabel = (level: number): string =>
  (["New", "Beginner", "Developing", "Comfortable", "Strong", "Advanced"] as const)[
    Math.min(5, Math.max(0, level))
  ] ?? "New";

export const LEVELS: ProficiencyLevel[] = [1, 2, 3, 4, 5];
