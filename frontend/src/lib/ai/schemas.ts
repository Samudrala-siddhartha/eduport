import { z } from "zod";

// Strict, bounded schemas for everything that crosses the AI boundary.
// Unknown keys are stripped, strings and arrays are capped, and numbers are
// clamped so a misbehaving model cannot return an unbounded payload.

const trimmed = (max: number) => z.string().trim().min(1).max(max);

export const roadmapAdaptResponseSchema = z.object({
  summary: trimmed(600),
  suggestedTopics: z
    .array(
      z.object({
        name: trimmed(80),
        currentLevel: z.number().int().min(0).max(5),
      }),
    )
    .min(1)
    .max(15),
  rationale: z.array(trimmed(400)).max(8),
  warnings: z.array(trimmed(300)).max(6),
});

export const resumeRefineResponseSchema = z.object({
  summary: trimmed(600),
  revisions: z
    .array(
      z.object({
        sectionId: trimmed(80),
        revised: z.string().max(4000),
        rationale: trimmed(400),
      }),
    )
    .min(1)
    .max(6),
  warnings: z.array(trimmed(300)).max(6),
});

export const adaptRoadmapInputSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const refineResumeInputSchema = z.object({
  sections: z
    .array(
      z.object({
        id: trimmed(80),
        type: z.enum(["summary", "experience", "education", "skills", "projects"]),
        title: trimmed(120),
        body: z.string().max(4000),
      }),
    )
    .min(1)
    .max(6),
  targetRole: z.string().trim().max(120).optional(),
  instruction: z.string().trim().max(400).optional(),
});

export type RoadmapAdaptResponse = z.infer<typeof roadmapAdaptResponseSchema>;
export type ResumeRefineResponse = z.infer<typeof resumeRefineResponseSchema>;
export type AdaptRoadmapInput = z.infer<typeof adaptRoadmapInputSchema>;
export type RefineResumeInput = z.infer<typeof refineResumeInputSchema>;

// Context the server is allowed to assemble for the model. Kept small and
// deliberately free of email, phone, file paths or external URLs.
export const roadmapContextSchema = z.object({
  roleTitle: trimmed(120),
  durationWeeks: z.number().int().min(1).max(104),
  weeklyHours: z.number().min(1).max(80),
  budget: z.enum(["free-first", "mixed", "paid"]),
  topics: z
    .array(z.object({ name: trimmed(80), currentLevel: z.number().int().min(0).max(5) }))
    .max(20),
  completedTasks: z.number().int().min(0).max(1000),
  totalTasks: z.number().int().min(0).max(1000),
});

export const resumeContextSchema = z.object({
  targetRole: z.string().trim().max(120).optional(),
  sections: z
    .array(
      z.object({
        id: trimmed(80),
        type: z.string().max(40),
        title: trimmed(120),
        body: z.string().max(4000),
      }),
    )
    .max(6),
  evidenceTitles: z.array(trimmed(120)).max(12),
});
