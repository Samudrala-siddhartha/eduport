export type FreshnessStatus = "Active" | "Fading" | "Rusty";

export interface RadarSkillInput {
  id: string;
  skill_name: string;
  proficiency_level: "Beginner" | "Intermediate" | "Advanced" | string;
  last_active_date: string;
  linked_projects?: string[];
}

export interface RadarSkillItem extends RadarSkillInput {
  days_since_used: number;
  freshness_status: FreshnessStatus;
}

export interface SkillRadarResult {
  active: RadarSkillItem[];
  fading: RadarSkillItem[];
  rusty: RadarSkillItem[];
}

const MS_PER_DAY = 86_400_000;

export function daysBetween(fromIso: string, now: Date = new Date()): number {
  const from = new Date(fromIso);
  if (Number.isNaN(from.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - from.getTime()) / MS_PER_DAY));
}

export function calculateFreshnessStatus(daysSinceUsed: number): FreshnessStatus {
  if (daysSinceUsed <= 59) return "Active";
  if (daysSinceUsed <= 119) return "Fading";
  return "Rusty";
}

export function groupSkillsForRadar(
  skills: RadarSkillInput[],
  now: Date = new Date(),
): SkillRadarResult {
  const enriched: RadarSkillItem[] = skills
    .map((s) => {
      const days = daysBetween(s.last_active_date, now);
      return {
        ...s,
        days_since_used: days,
        freshness_status: calculateFreshnessStatus(days),
      };
    })
    .sort((a, b) => b.days_since_used - a.days_since_used);

  return {
    active: enriched.filter((s) => s.freshness_status === "Active"),
    fading: enriched.filter((s) => s.freshness_status === "Fading"),
    rusty: enriched.filter((s) => s.freshness_status === "Rusty"),
  };
}

// Module 2: Placement Rejection & Round-Failure Vault
export type EliminationRound = "Aptitude" | "Coding" | "Technical" | "HR" | "Other";

export interface DriveFeedbackEntry {
  id: string;
  company_name: string;
  round_failed: EliminationRound;
  missed_topic: string;
  drive_date: string;
  personal_note?: string | null;
}

export interface DriveFeedbackSummary {
  total: number;
  byRound: Record<EliminationRound, number>;
  repeatedTopics: Array<{ topic: string; count: number }>;
  patterns: string[];
}

export function summarizeDriveFeedback(entries: DriveFeedbackEntry[]): DriveFeedbackSummary {
  const byRound: Record<EliminationRound, number> = {
    Aptitude: 0,
    Coding: 0,
    Technical: 0,
    HR: 0,
    Other: 0,
  };
  const topicCounts = new Map<string, number>();

  for (const entry of entries) {
    byRound[entry.round_failed] = (byRound[entry.round_failed] ?? 0) + 1;
    const topic = entry.missed_topic.trim();
    if (topic) {
      topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    }
  }

  const repeatedTopics = Array.from(topicCounts.entries())
    .filter(([, count]) => count >= 2)
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count);

  const patterns: string[] = [];
  if (entries.length >= 2) {
    const sorted = [...entries].sort(
      (a, b) => new Date(b.drive_date).getTime() - new Date(a.drive_date).getTime(),
    );
    const recent = sorted.slice(0, Math.min(4, sorted.length));
    const recentCounts = new Map<EliminationRound, number>();
    for (const r of recent) {
      recentCounts.set(r.round_failed, (recentCounts.get(r.round_failed) ?? 0) + 1);
    }
    const topRecent = Array.from(recentCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topRecent && topRecent[1] >= 2) {
      patterns.push(
        `${topRecent[1]} of your last ${recent.length} recorded rejections occurred during ${topRecent[0]} interviews.`,
      );
    }
  }

  if (repeatedTopics.length > 0) {
    patterns.push(
      `Repeated missed topic: ${repeatedTopics[0].topic} (${repeatedTopics[0].count} times).`,
    );
  }

  return {
    total: entries.length,
    byRound,
    repeatedTopics,
    patterns,
  };
}

// Module 3: Grill Me Question Engine
export interface GrillQuestion {
  id: string;
  tech_tag: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  question_text: string;
  expected_points: string[];
  is_ai_generated?: boolean;
}

export interface GrillAttempt {
  question_id: string;
  confidence_rating: "Confident" | "Need Practice" | "Missed";
  attempted_at: string;
}

export function selectGrillQuestions(
  questions: GrillQuestion[],
  attempts: GrillAttempt[],
  projectTags: string[],
  limit: number = 5,
): GrillQuestion[] {
  const normalizedTags = new Set(projectTags.map((t) => t.trim().toLowerCase()));
  const latestAttempt = new Map<string, GrillAttempt>();
  for (const a of attempts) {
    const prev = latestAttempt.get(a.question_id);
    if (!prev || new Date(a.attempted_at) > new Date(prev.attempted_at)) {
      latestAttempt.set(a.question_id, a);
    }
  }

  const priorityScore = (q: GrillQuestion): number => {
    const att = latestAttempt.get(q.id);
    if (att?.confidence_rating === "Missed") return 3;
    if (att?.confidence_rating === "Need Practice") return 2;
    if (!att) return 1;
    return 0; // Confident
  };

  return questions
    .filter((q) => normalizedTags.size === 0 || normalizedTags.has(q.tech_tag.toLowerCase()))
    .sort((a, b) => priorityScore(b) - priorityScore(a))
    .slice(0, limit);
}

// Module 4: Consistency & Overclaim Detector
export interface ProjectRecord {
  id: string;
  title: string;
  completed_at?: string | null;
  tags?: string[];
  elevator_pitch?: string;
}

export interface ConsistencyWarning {
  type: "unsupported_skill_claim" | "stale_active_claim" | "timeline_cluster";
  message: string;
  suggested_fix: string;
  related_record_id: string;
  severity: "info" | "warning";
}

export function runConsistencyChecks(
  skills: RadarSkillInput[],
  projects: ProjectRecord[],
  now: Date = new Date(),
): ConsistencyWarning[] {
  const warnings: ConsistencyWarning[] = [];

  for (const skill of skills) {
    const level = skill.proficiency_level.toLowerCase();
    const linkedCount = skill.linked_projects?.length ?? 0;
    if ((level === "intermediate" || level === "advanced") && linkedCount === 0) {
      warnings.push({
        type: "unsupported_skill_claim",
        message: `"${skill.skill_name}" is marked ${skill.proficiency_level} but has no linked projects or practical evidence.`,
        suggested_fix: `Link a project demonstrating ${skill.skill_name} or adjust the proficiency level.`,
        related_record_id: skill.id,
        severity: "warning",
      });
    }

    const days = daysBetween(skill.last_active_date, now);
    if (days >= 90) {
      warnings.push({
        type: "stale_active_claim",
        message: `"${skill.skill_name}" has not been practised in ${days} days (90+ days).`,
        suggested_fix: `Complete a quick refresher task or mini-track for ${skill.skill_name}.`,
        related_record_id: skill.id,
        severity: "warning",
      });
    }
  }

  const byDate = new Map<string, ProjectRecord[]>();
  for (const p of projects) {
    if (!p.completed_at) continue;
    const day = p.completed_at.slice(0, 10);
    const list = byDate.get(day) ?? [];
    list.push(p);
    byDate.set(day, list);
  }

  for (const [day, group] of byDate.entries()) {
    if (group.length >= 3) {
      warnings.push({
        type: "timeline_cluster",
        message: `${group.length} projects share the exact completion date (${day}).`,
        suggested_fix: "Review project completion dates to ensure your portfolio timeline is accurate.",
        related_record_id: group[0].id,
        severity: "info",
      });
    }
  }

  return warnings;
}

// Module 5: Drive-Day Focus Card
export interface DriveDayCard {
  topActiveSkills: RadarSkillItem[];
  topGrillQuestions: GrillQuestion[];
  focusWeakness: string | null;
  projectPitches: Array<{ id: string; title: string; pitch: string }>;
}

export function buildDriveDayCard(params: {
  radar: SkillRadarResult;
  grillQuestions: GrillQuestion[];
  feedbackSummary: DriveFeedbackSummary;
  projects: ProjectRecord[];
}): DriveDayCard {
  const { radar, grillQuestions, feedbackSummary, projects } = params;
  const focusWeakness =
    feedbackSummary.repeatedTopics[0]?.topic ??
    radar.fading[0]?.skill_name ??
    radar.rusty[0]?.skill_name ??
    null;

  return {
    topActiveSkills: radar.active.slice(0, 3),
    topGrillQuestions: grillQuestions.slice(0, 2),
    focusWeakness,
    projectPitches: projects.slice(0, 3).map((p) => ({
      id: p.id,
      title: p.title,
      pitch: p.elevator_pitch || `Built ${p.title} using ${(p.tags ?? []).join(", ") || "core stack"}.`,
    })),
  };
}

// Module 6: Time-Budget Daily Task Slicer
export interface RoadmapTaskInput {
  id: string;
  title: string;
  skill_name: string;
  estimated_minutes: number;
  completed: boolean;
  prerequisites_met: boolean;
  due_date?: string | null;
  resource_url?: string;
}

export interface SlicedTaskResult extends RoadmapTaskInput {
  urgency_score: number;
  selection_reason: string;
}

export function sliceTasksByTimeBudget(
  tasks: RoadmapTaskInput[],
  options: {
    minutes: number;
    radar: SkillRadarResult;
    feedbackSummary: DriveFeedbackSummary;
  },
): SlicedTaskResult | null {
  const rustySet = new Set(options.radar.rusty.map((s) => s.skill_name.toLowerCase()));
  const fadingSet = new Set(options.radar.fading.map((s) => s.skill_name.toLowerCase()));
  const missedSet = new Set(
    options.feedbackSummary.repeatedTopics.map((t) => t.topic.toLowerCase()),
  );

  const candidates = tasks.filter(
    (t) => !t.completed && t.prerequisites_met && t.estimated_minutes <= options.minutes,
  );
  if (candidates.length === 0) return null;

  const scored: SlicedTaskResult[] = candidates.map((t) => {
    let score = 0;
    const reasons: string[] = [];
    const skillLower = t.skill_name.toLowerCase();

    if (rustySet.has(skillLower)) {
      score += 40;
      reasons.push(`${t.skill_name} is Rusty (120+ days)`);
    } else if (fadingSet.has(skillLower)) {
      score += 20;
      reasons.push(`${t.skill_name} is Fading`);
    }

    if (missedSet.has(skillLower)) {
      score += 35;
      reasons.push(`Repeated interview missed topic`);
    }

    if (t.due_date) {
      score += 15;
      reasons.push(`Upcoming roadmap deadline`);
    }

    score += Math.max(0, 10 - Math.floor((options.minutes - t.estimated_minutes) / 15));

    return {
      ...t,
      urgency_score: score,
      selection_reason: reasons.length > 0 ? reasons.join(" • ") : `Fits your ${options.minutes}-minute budget`,
    };
  });

  scored.sort((a, b) => b.urgency_score - a.urgency_score);
  return scored[0];
}

// Module 7: Project-First Mini-Track
export function validateMiniTrackCompletion(
  requiredStepIds: string[],
  completedStepIds: string[],
  evidenceUrl: string,
): { eligible: boolean; missingSteps: string[]; reason?: string } {
  const completed = new Set(completedStepIds);
  const missingSteps = requiredStepIds.filter((id) => !completed.has(id));
  if (missingSteps.length > 0) {
    return {
      eligible: false,
      missingSteps,
      reason: `Complete all ${requiredStepIds.length} learning steps before submitting.`,
    };
  }
  const trimmed = evidenceUrl.trim();
  if (!trimmed || !/^https?:\/\/.+/i.test(trimmed)) {
    return {
      eligible: false,
      missingSteps: [],
      reason: "Provide a valid http(s) project or repository URL as evidence.",
    };
  }
  return { eligible: true, missingSteps: [] };
}
