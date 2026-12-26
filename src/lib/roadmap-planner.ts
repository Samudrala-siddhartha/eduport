export type ProficiencyLevel = "Beginner" | "Basic" | "Intermediate" | "Advanced";
export type BudgetPreference = "free_first" | "free_and_paid" | "paid_ok";
export type LevelState = "Locked" | "Available" | "In Progress" | "Completed" | "Needs Revision";

export interface TopicSelection {
  topic: string;
  proficiency: ProficiencyLevel;
}

export interface RoadmapConfigInput {
  targetRole: string;
  topics: TopicSelection[];
  durationMonths: number;
  weeklyHours: number;
  budget: BudgetPreference;
  preferredLanguage?: string;
  certificationGoals?: string[];
  studyDaysPerWeek?: number;
}

export interface PortfolioSkillInput {
  skill_name: string;
  proficiency: ProficiencyLevel;
  has_evidence: boolean;
}

export interface PortfolioGapAnalysis {
  role: string;
  strengths: string[];
  missingSkills: string[];
  weakSkills: string[];
  unverifiedSelfReported: string[];
  recommendedOrder: string[];
}

export interface DayLevel {
  dayNumber: number;
  title: string;
  topic: string;
  type: "theory" | "practical" | "assessment" | "project_checkpoint" | "revision";
  estimatedMinutes: number;
  state: LevelState;
  xp: number;
  resourceTitle: string;
  resourceUrl: string;
  practicalOutcome: string;
  requiresEvidence: boolean;
}

export interface GeneratedRoadmapPlan {
  version: number;
  revisionReason?: string;
  targetRole: string;
  totalWeeks: number;
  totalEstimatedHours: number;
  availableTotalHours: number;
  isFeasible: boolean;
  feasibilityWarning?: string;
  gapAnalysis: PortfolioGapAnalysis;
  levels: DayLevel[];
}

export const CAREER_ROLE_REQUIREMENTS: Record<string, string[]> = {
  "Software Developer": ["Data Structures and Algorithms", "Git", "SQL", "TypeScript", "System Design"],
  "Full Stack Developer": ["React", "TypeScript", "SQL", "Node.js", "Authentication"],
  "Data Analyst": ["SQL", "Python", "Data Visualization", "Statistics", "Excel"],
  "Data Scientist": ["Python", "Machine Learning", "Statistics", "SQL", "Data Visualization"],
  "AI/ML Engineer": ["Python", "Machine Learning", "Deep Learning", "Linear Algebra", "MLOps"],
  "Cybersecurity Analyst": ["Networking", "Linux", "Web Security", "Authentication", "Incident Response"],
  "UI/UX Designer": ["Figma", "Accessibility", "Design Systems", "User Research", "Prototyping"],
  "Cloud Engineer": ["Linux", "Docker", "Kubernetes", "Cloud Computing", "CI/CD"],
};

export function analyzePortfolioForRole(
  targetRole: string,
  existingSkills: PortfolioSkillInput[],
  selectedTopics: TopicSelection[],
): PortfolioGapAnalysis {
  const required = CAREER_ROLE_REQUIREMENTS[targetRole] ?? selectedTopics.map((t) => t.topic);
  const skillMap = new Map(existingSkills.map((s) => [s.skill_name.toLowerCase(), s]));

  const strengths: string[] = [];
  const missingSkills: string[] = [];
  const weakSkills: string[] = [];
  const unverifiedSelfReported: string[] = [];

  for (const req of required) {
    const found = skillMap.get(req.toLowerCase());
    if (!found) {
      missingSkills.push(req);
    } else if (!found.has_evidence) {
      unverifiedSelfReported.push(req);
      weakSkills.push(req);
    } else if (found.proficiency === "Beginner" || found.proficiency === "Basic") {
      weakSkills.push(req);
    } else {
      strengths.push(req);
    }
  }

  const recommendedOrder = [
    ...missingSkills,
    ...weakSkills.filter((w) => !missingSkills.includes(w)),
    ...selectedTopics.map((t) => t.topic).filter((t) => !missingSkills.includes(t) && !weakSkills.includes(t)),
  ];

  return {
    role: targetRole,
    strengths,
    missingSkills,
    weakSkills,
    unverifiedSelfReported,
    recommendedOrder,
  };
}

export function generatePortfolioAwareRoadmap(
  config: RoadmapConfigInput,
  existingSkills: PortfolioSkillInput[],
  version: number = 1,
  revisionReason?: string,
): GeneratedRoadmapPlan {
  const totalWeeks = Math.max(1, Math.round(config.durationMonths * 4));
  const availableTotalHours = Math.max(1, config.weeklyHours * totalWeeks);
  const gapAnalysis = analyzePortfolioForRole(config.targetRole, existingSkills, config.topics);

  const orderedTopics = gapAnalysis.recommendedOrder.length > 0
    ? gapAnalysis.recommendedOrder
    : config.topics.map((t) => t.topic);

  const hoursPerTopic = 12;
  const totalEstimatedHours = orderedTopics.length * hoursPerTopic;
  const isFeasible = totalEstimatedHours <= availableTotalHours;
  const feasibilityWarning = isFeasible
    ? undefined
    : `Estimated workload (${totalEstimatedHours}h) exceeds your available ${availableTotalHours}h over ${totalWeeks} weeks. Consider increasing weekly hours or extending duration.`;

  const levels: DayLevel[] = [];
  let day = 1;
  for (const topic of orderedTopics) {
    levels.push(
      {
        dayNumber: day++,
        title: `${topic}: Core Concepts`,
        topic,
        type: "theory",
        estimatedMinutes: 45,
        state: day === 2 ? "Available" : "Locked",
        xp: 50,
        resourceTitle: `${topic} Official Documentation`,
        resourceUrl: `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(topic)}`,
        practicalOutcome: `Summarize core ${topic} primitives`,
        requiresEvidence: false,
      },
      {
        dayNumber: day++,
        title: `${topic}: Hands-on Practice`,
        topic,
        type: "practical",
        estimatedMinutes: 60,
        state: "Locked",
        xp: 80,
        resourceTitle: `${topic} Practical Lab`,
        resourceUrl: `https://roadmap.sh`,
        practicalOutcome: `Build a small working ${topic} exercise with evidence`,
        requiresEvidence: true,
      },
      {
        dayNumber: day++,
        title: `${topic}: Checkpoint Assessment`,
        topic,
        type: "assessment",
        estimatedMinutes: 30,
        state: "Locked",
        xp: 100,
        resourceTitle: `${topic} Assessment`,
        resourceUrl: `https://roadmap.sh`,
        practicalOutcome: `Pass ${topic} checkpoint`,
        requiresEvidence: true,
      },
    );
  }

  return {
    version,
    revisionReason,
    targetRole: config.targetRole,
    totalWeeks,
    totalEstimatedHours,
    availableTotalHours,
    isFeasible,
    feasibilityWarning,
    gapAnalysis,
    levels,
  };
}

export function validateTaskSubmission(input: {
  requiresEvidence: boolean;
  text?: string;
  imageFile?: { name: string; sizeBytes: number; mimeType: string } | null;
}): { valid: boolean; error?: string } {
  const hasText = Boolean(input.text && input.text.trim().length > 0);
  const hasImage = Boolean(input.imageFile);

  if (input.imageFile) {
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(input.imageFile.mimeType)) {
      return { valid: false, error: "Only PNG, JPEG, or WebP images are supported." };
    }
    if (input.imageFile.sizeBytes > 5 * 1024 * 1024) {
      return { valid: false, error: "Image must be 5 MB or smaller." };
    }
  }

  if (input.requiresEvidence && !hasText && !hasImage) {
    return { valid: false, error: "Provide a text summary or upload an evidence image." };
  }

  return { valid: true };
}

// Priority 2: Portfolio Configuration & Readiness
export type PortfolioTemplate =
  | "Minimal Professional"
  | "Technical Developer"
  | "Data and Analytics"
  | "Creative Portfolio";

export interface PortfolioSectionConfig {
  key: string;
  label: string;
  visible: boolean;
  order: number;
  isPrivateByDefault?: boolean;
}

export const DEFAULT_PORTFOLIO_SECTIONS: PortfolioSectionConfig[] = [
  { key: "profile_intro", label: "Profile Introduction", visible: true, order: 1 },
  { key: "about_me", label: "About Me", visible: true, order: 2 },
  { key: "education", label: "Education", visible: true, order: 3 },
  { key: "skills", label: "Skills", visible: true, order: 4 },
  { key: "projects", label: "Projects", visible: true, order: 5 },
  { key: "internships", label: "Internships", visible: true, order: 6 },
  { key: "experience", label: "Experience", visible: true, order: 7 },
  { key: "certifications", label: "Certifications", visible: true, order: 8 },
  { key: "achievements", label: "Achievements", visible: true, order: 9 },
  { key: "awards", label: "Awards", visible: false, order: 10 },
  { key: "extracurricular", label: "Extracurricular Activities", visible: false, order: 11 },
  { key: "contact", label: "Contact Information", visible: false, order: 12, isPrivateByDefault: true },
  { key: "external_links", label: "External Professional Links", visible: true, order: 13 },
];

export function checkPortfolioReadiness(input: {
  hasHeadline: boolean;
  projects: Array<{ title: string; description?: string; tags?: string[] }>;
  skillsWithoutEvidence: number;
}): { ready: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (!input.hasHeadline) {
    warnings.push("Add a profile headline/introduction for recruiters.");
  }
  const missingDesc = input.projects.filter((p) => !p.description?.trim()).length;
  if (missingDesc > 0) {
    warnings.push(`${missingDesc} selected project(s) are missing a description.`);
  }
  const missingTags = input.projects.filter((p) => !p.tags || p.tags.length === 0).length;
  if (missingTags > 0) {
    warnings.push(`${missingTags} selected project(s) are missing technology tags.`);
  }
  if (input.skillsWithoutEvidence > 0) {
    warnings.push(`${input.skillsWithoutEvidence} skill(s) have no supporting project or evidence.`);
  }
  return {
    ready: warnings.length === 0,
    warnings,
  };
}
