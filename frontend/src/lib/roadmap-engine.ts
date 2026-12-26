// Roadmap generation engine. Deterministic from the wizard's mandatory inputs:
// target role, topics, duration, weekly hours, per-topic proficiency, budget
// preference, start date. Flags infeasibility instead of silently compressing.

import { uid } from "./store";
import type { BudgetPreference, Roadmap, RoadmapPhase, RoadmapTask, RoadmapTopic } from "./types";

export interface RoadmapWizardInput {
  roleId: string;
  roleTitle: string;
  topics: string[];
  proficiency: Record<string, number>; // topic name -> current level 0-5
  durationWeeks: number;
  weeklyHours: number;
  budget: BudgetPreference;
  startDate: string; // YYYY-MM-DD
}

// Per-topic estimated effort to move from current to target level.
// ~10 focused hours per level gained; new topics carry a 4h orientation overhead.
export function estimateEffort(currentLevel: number, targetLevel: number): number {
  const gain = Math.max(1, targetLevel - currentLevel);
  const orientation = currentLevel === 0 ? 4 : 0;
  return gain * 10 + orientation;
}

export function defaultTargetLevel(topicName: string): number {
  const t = topicName.toLowerCase();
  if (t.includes("fundamental") || t.includes("communication")) return 3;
  if (t.includes("docker") || t.includes("linux") || t.includes("typescript")) return 2;
  return 4;
}

export function buildRoadmap(input: RoadmapWizardInput): Roadmap {
  const utilization = 0.75; // realistic share of weekly hours that is deep work
  const capacityHours = Math.round(input.durationWeeks * input.weeklyHours * utilization);

  const topics: RoadmapTopic[] = input.topics.map((name) => {
    const currentLevel = input.proficiency[name] ?? 0;
    const targetLevel = defaultTargetLevel(name);
    const effortHours = estimateEffort(currentLevel, targetLevel);
    return { id: uid("tpc"), name, currentLevel, targetLevel, weeks: 0, effortHours };
  });

  const totalEffort = topics.reduce((s, t) => s + t.effortHours, 0);
  const feasible = totalEffort <= capacityHours;
  const feasibleTopics = feasible
    ? topics
    : [...topics]
        .sort((a, b) => b.effortHours - a.effortHours)
        .slice(
          0,
          Math.max(1, Math.floor(capacityHours / Math.max(1, totalEffort / topics.length))),
        );

  // Distribute weeks proportionally to effort (at least 1 week per topic).
  const plannedEffort = feasibleTopics.reduce((s, t) => s + t.effortHours, 0);
  let weeksAssigned = 0;
  feasibleTopics.forEach((t, i) => {
    const w =
      i === feasibleTopics.length - 1
        ? Math.max(1, input.durationWeeks - weeksAssigned)
        : Math.max(
            1,
            Math.round((t.effortHours / Math.max(1, plannedEffort)) * input.durationWeeks),
          );
    t.weeks = Math.min(w, Math.max(1, input.durationWeeks - weeksAssigned));
    weeksAssigned += t.weeks;
  });

  // Build tasks: learn → practice rhythm, one project per 2-week topic block, weekly review.
  const tasks: RoadmapTask[] = [];
  let cursorWeek = 1;
  feasibleTopics.forEach((topic) => {
    const weeks = Math.max(1, topic.weeks);
    const sessions = Math.max(
      2,
      Math.round((topic.effortHours / Math.max(1, input.weeklyHours * utilization)) * weeks),
    );
    const perSession = Math.ceil(topic.effortHours / sessions);
    for (let s = 0; s < sessions; s++) {
      const week = cursorWeek + Math.floor((s * weeks) / sessions);
      tasks.push({
        id: uid("tsk"),
        topicId: topic.id,
        topicName: topic.name,
        week: Math.min(week, input.durationWeeks),
        day: (s % 5) + 1,
        title:
          s === 0
            ? `Start ${topic.name}: orientation + first lesson`
            : s === sessions - 1 && weeks >= 2
              ? `Mini-project: apply ${topic.name}`
              : `${topic.name}: guided practice, session ${s + 1}`,
        type: s === 0 ? "learn" : s === sessions - 1 && weeks >= 2 ? "project" : "practice",
        estHours: perSession,
        doneAt: null,
      });
    }
    tasks.push({
      id: uid("tsk"),
      topicId: topic.id,
      topicName: topic.name,
      week: Math.min(cursorWeek + weeks - 1, input.durationWeeks),
      day: 7,
      title: `Review week ${cursorWeek + weeks - 1}: ${topic.name} recap + self-check`,
      type: "review",
      estHours: 1,
      doneAt: null,
    });
    cursorWeek += weeks;
  });

  const phases: RoadmapPhase[] = [];
  if (input.durationWeeks <= 4) {
    phases.push({
      id: uid("ph"),
      name: "Sprint",
      goal: "Cover the essentials and produce one tangible artifact",
      weeks: range(1, input.durationWeeks),
    });
  } else {
    const third = Math.max(1, Math.floor(input.durationWeeks / 3));
    phases.push({
      id: uid("ph"),
      name: "Foundation",
      goal: "Core concepts and tooling for your chosen topics",
      weeks: range(1, third),
    });
    phases.push({
      id: uid("ph"),
      name: "Build",
      goal: "Guided practice and a project per major topic",
      weeks: range(third + 1, third * 2),
    });
    phases.push({
      id: uid("ph"),
      name: "Polish & prove",
      goal: "Consolidate, build portfolio evidence, and prepare to apply",
      weeks: range(third * 2 + 1, input.durationWeeks),
    });
  }

  const note = feasible
    ? `Planned effort ≈ ${totalEffort}h fits your capacity ≈ ${capacityHours}h over ${input.durationWeeks} weeks at ${input.weeklyHours}h/week.`
    : `Planned effort ≈ ${totalEffort}h exceeds your capacity ≈ ${capacityHours}h. The roadmap keeps the ${feasibleTopics.length} highest-effort topic${feasibleTopics.length > 1 ? "s" : ""}; add weeks, raise weekly hours, or drop topics to cover the rest.`;

  const title = `${input.roleTitle} — ${input.durationWeeks}-week plan`;
  return {
    id: uid("rm"),
    title,
    roleId: input.roleId,
    roleTitle: input.roleTitle,
    createdAt: new Date().toISOString(),
    startDate: input.startDate,
    durationWeeks: input.durationWeeks,
    weeklyHours: input.weeklyHours,
    budget: input.budget,
    topics: feasibleTopics,
    phases,
    tasks,
    feasibility: { capacityHours, effortHours: totalEffort, feasible, note },
    status: "active",
  };
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = from; i <= to; i++) out.push(i);
  return out;
}

export function weekDates(startDate: string, weeks: number): string[] {
  const start = new Date(`${startDate}T00:00:00`);
  return Array.from({ length: weeks }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i * 7);
    return d.toISOString().slice(0, 10);
  });
}

export function currentWeek(startDate: string): number {
  const start = new Date(`${startDate}T00:00:00`);
  const diff = Math.floor((Date.now() - start.getTime()) / (7 * 24 * 3600 * 1000));
  return Math.max(1, diff + 1);
}
