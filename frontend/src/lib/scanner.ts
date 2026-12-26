// Portfolio scanner (CTO Section 6).
//
// Examines a student's portfolio and classifies each skill as:
//   A. Demonstrated   – supported by projects, assessments or verified evidence
//   B. Self-reported  – entered by the student without sufficient supporting evidence
//   C. Missing evidence – skills that require additional proof
//
// Generates: completeness score, role readiness, missing skills/certificates,
// project recommendations, evidence improvements, resume suggestions.
// Never treats a self-reported skill as verified.

import type {
  Education,
  EduData,
  EvidenceItem,
  PortfolioScanResult,
  Skill,
  SkillEvaluation,
} from "./types";
import { ROLE_LIBRARY } from "./catalog";

export type { PortfolioScanResult };

const SKILL_LEVEL_LABELS = [
  "—",
  "New",
  "Beginner",
  "Developing",
  "Comfortable",
  "Strong",
  "Advanced",
];

// Map evidence kinds to the skills they could demonstrate. This is a heuristic,
// not a verification — a skill is only "demonstrated" when linked to project
// evidence or a verified certificate.
const EVIDENCE_SKILL_MAP: Record<string, string[]> = {
  project: ["Problem Solving", "Communication & Writing"],
  certificate: [],
  assignment: [],
  link: [],
  image: [],
  document: [],
};

export interface ScannerRoleAssessment {
  readiness: number;
  readinessExplainer: string[];
}

export function scanPortfolio(
  userId: string,
  targetRoleId: string,
  data: EduData,
): { scanResult: PortfolioScanResult; roleAssessment: ScannerRoleAssessment } {
  const targetRole = ROLE_LIBRARY.find((r) => r.id === targetRoleId);
  const requirements = targetRole?.requirements ?? [];

  // Build evidence index: which skills have supporting evidence.
  const skillsWithEvidence = new Set<string>();
  const verifiedCertSkills = new Set<string>();
  let projectCount = 0;

  for (const ev of data.evidence) {
    if (ev.kind === "project") projectCount++;
    const linked = EVIDENCE_SKILL_MAP[ev.kind] ?? [];
    for (const s of linked) skillsWithEvidence.add(s);
    if (ev.tags) {
      for (const tag of ev.tags) skillsWithEvidence.add(tag);
    }
  }

  for (const cert of data.certificates) {
    if (cert.verificationStatus === "verified" && cert.tags) {
      for (const tag of cert.tags) verifiedCertSkills.add(tag);
    }
  }

  // Evaluate each skill from the student's profile.
  const skillEvaluations: SkillEvaluation[] = [];

  for (const skill of data.skills) {
    const hasProjectEvidence = skillsWithEvidence.has(skill.name);
    const hasVerifiedCert = verifiedCertSkills.has(skill.name);
    const hasAnyEvidence = hasProjectEvidence || hasVerifiedCert || projectCount > 0;

    let evidenceClass: SkillEvaluation["evidenceClass"];
    if (hasAnyEvidence && (hasProjectEvidence || hasVerifiedCert)) {
      evidenceClass = "demonstrated";
    } else if (skill.source === "self") {
      evidenceClass = "self-reported";
    } else {
      evidenceClass = "missing-evidence";
    }

    skillEvaluations.push({
      skill: skill.name,
      category: skill.category,
      level: skill.level,
      evidenceClass,
      evidenceCount: data.evidence.filter((e) => e.tags?.includes(skill.name)).length,
      hasVerifiedEvidence: hasVerifiedCert,
      gapNote:
        evidenceClass === "missing-evidence"
          ? "Add a project or verified certificate to demonstrate this skill."
          : "",
    });
  }

  // Also evaluate required skills the student doesn't have at all.
  for (const req of requirements) {
    const already = skillEvaluations.find((s) => s.skill === req.skill);
    if (already) continue;
    skillEvaluations.push({
      skill: req.skill,
      category: req.category,
      level: 0,
      evidenceClass: "missing-evidence",
      evidenceCount: 0,
      hasVerifiedEvidence: false,
      gapNote: `Required for ${targetRole?.title}. Add evidence or training.`,
    });
  }

  // Sort: demonstrated first, then self-reported, then missing.
  skillEvaluations.sort((a, b) => {
    const order: Record<SkillEvaluation["evidenceClass"], number> = {
      demonstrated: 0,
      "self-reported": 1,
      "missing-evidence": 2,
    };
    return order[a.evidenceClass] - order[b.evidenceClass];
  });

  // Completeness score: based on demonstrated skills vs required.
  const demonstratedCount = skillEvaluations.filter(
    (s) => s.evidenceClass === "demonstrated",
  ).length;
  const requiredCount = requirements.length;
  const completenessScore = requiredCount
    ? Math.round((demonstratedCount / requiredCount) * 100)
    : data.skills.length > 0
      ? Math.round((data.skills.filter((s) => s.level >= 3).length / data.skills.length) * 100)
      : 0;

  // Role readiness: weighted against role requirements.
  let readiness = 0;
  let totalWeight = 0;
  const explainer: string[] = [];

  for (const req of requirements) {
    const evalItem = skillEvaluations.find((s) => s.skill === req.skill);
    if (!evalItem) continue;
    totalWeight += req.weight;
    if (evalItem.evidenceClass === "demonstrated") {
      readiness += req.weight * (evalItem.level / 5);
      explainer.push(`${req.skill}: demonstrated at level ${evalItem.level}.`);
    } else if (evalItem.evidenceClass === "self-reported") {
      readiness += req.weight * (evalItem.level / 5) * 0.5;
      explainer.push(`${req.skill}: self-reported only — needs evidence.`);
    } else {
      explainer.push(`${req.skill}: missing — no evidence found.`);
    }
  }

  const roleReadiness = totalWeight ? Math.round((readiness / totalWeight) * 100) : 0;

  // Missing skills (required but not demonstrated).
  const missingSkills = skillEvaluations
    .filter((s) => s.evidenceClass === "missing-evidence")
    .map((s) => s.skill);

  // Missing certificates: certs commonly required for the role that the student lacks.
  const missingCertificates: string[] = [];
  if (targetRole) {
    // Heuristic: suggest certs based on role family.
    const suggestedCerts: Record<string, string[]> = {
      Software: [
        "AWS Cloud Practitioner",
        "Microsoft Certified: Azure Fundamentals",
        "Google IT Support",
      ],
      Data: [
        "Google Data Analytics",
        "Microsoft Certified: Power BI",
        "Tableau Desktop Specialist",
      ],
      "AI & Data": ["TensorFlow Developer", "Microsoft Certified: Azure AI Engineer"],
      Professional: ["Project Management Professional (PMP)", "Certified ScrumMaster"],
      Tools: ["Docker Certified Associate", "Kubernetes Administrator"],
      "CS Fundamentals": ["CompTIA A+", "Cisco CCNA"],
    };
    const family = targetRole.family;
    const familyCerts = suggestedCerts[family] ?? [];
    const ownedCertNames = new Set(data.certificates.map((c) => c.name));
    for (const cert of familyCerts) {
      if (!ownedCertNames.has(cert)) missingCertificates.push(cert);
    }
  }

  // Project recommendations.
  const projectRecommendations: string[] = [];
  for (const skill of missingSkills.slice(0, 3)) {
    projectRecommendations.push(`Build a project demonstrating ${skill}.`);
  }
  if (projectCount === 0) {
    projectRecommendations.push("Add your first project to the Evidence vault.");
  }

  // Evidence improvements.
  const evidenceImprovements: string[] = [];
  const selfReported = skillEvaluations.filter((s) => s.evidenceClass === "self-reported");
  if (selfReported.length > 0) {
    evidenceImprovements.push(
      `Add supporting evidence for ${selfReported.length} self-reported skill(s) to upgrade them to demonstrated.`,
    );
  }
  if (data.education.length === 0) {
    evidenceImprovements.push("Add your academic qualifications to strengthen your portfolio.");
  }
  if (projectCount < 2) {
    evidenceImprovements.push("Add at least two projects with verifiable links or screenshots.");
  }

  // Resume suggestions.
  const resumeSuggestions: string[] = [];
  if (roleReadiness < 50) {
    resumeSuggestions.push("Focus on closing skill gaps before applying for this role.");
  } else {
    resumeSuggestions.push(
      "Your profile shows good readiness — tailor your resume to highlight demonstrated skills.",
    );
  }
  if (verifiedCertSkills.size === 0) {
    resumeSuggestions.push("Earn a verified certification to strengthen your resume.");
  }

  const scanResult: PortfolioScanResult = {
    completenessScore: Math.max(0, Math.min(100, completenessScore)),
    roleReadiness: Math.max(0, Math.min(100, roleReadiness)),
    skills: skillEvaluations,
    missingSkills,
    missingCertificates,
    projectRecommendations,
    evidenceImprovements,
    resumeSuggestions,
    scannedAt: new Date().toISOString(),
  };

  const roleAssessment: ScannerRoleAssessment = {
    readiness: roleReadiness,
    readinessExplainer: explainer,
  };

  return { scanResult, roleAssessment };
}
