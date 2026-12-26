import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Alert from "@mui/material/Alert";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";

import {
  buildDriveDayCard,
  groupSkillsForRadar,
  runConsistencyChecks,
  selectGrillQuestions,
  sliceTasksByTimeBudget,
  summarizeDriveFeedback,
  validateMiniTrackCompletion,
  type DriveFeedbackEntry,
  type EliminationRound,
  type GrillAttempt,
  type GrillQuestion,
  type ProjectRecord,
  type RadarSkillInput,
  type RoadmapTaskInput,
} from "@/lib/career-intelligence";

export const Route = createFileRoute("/_shell/career-intelligence")({
  head: () => ({
    meta: [{ title: "Career Intelligence — EduPort" }],
  }),
  component: CareerIntelligencePage,
});

const INITIAL_SKILLS: RadarSkillInput[] = [
  { id: "s1", skill_name: "React", proficiency_level: "Advanced", last_active_date: new Date(Date.now() - 12 * 86400000).toISOString(), linked_projects: ["p1"] },
  { id: "s2", skill_name: "TypeScript", proficiency_level: "Intermediate", last_active_date: new Date(Date.now() - 75 * 86400000).toISOString(), linked_projects: ["p1"] },
  { id: "s3", skill_name: "PostgreSQL", proficiency_level: "Intermediate", last_active_date: new Date(Date.now() - 135 * 86400000).toISOString(), linked_projects: [] },
];

const INITIAL_PROJECTS: ProjectRecord[] = [
  { id: "p1", title: "EduPort Portfolio", tags: ["React", "TypeScript", "Supabase"], completed_at: "2026-10-15", elevator_pitch: "Role-based student career portfolio built with React, TypeScript, and Supabase RLS." },
];

const INITIAL_QUESTIONS: GrillQuestion[] = [
  { id: "q1", tech_tag: "React", difficulty: "intermediate", question_text: "How did you manage state and avoid unnecessary re-renders?", expected_points: ["Local vs lifted state", "Memoization", "Data fetching lifecycle"] },
  { id: "q2", tech_tag: "TypeScript", difficulty: "intermediate", question_text: "How do you validate API responses at runtime?", expected_points: ["Zod schemas", "Type narrowing"] },
  { id: "q3", tech_tag: "Supabase", difficulty: "intermediate", question_text: "How does Row-Level Security protect user data?", expected_points: ["auth.uid() policies", "IDOR prevention"] },
];

const INITIAL_TASKS: RoadmapTaskInput[] = [
  { id: "t1", title: "PostgreSQL Indexing & RLS Refresher", skill_name: "PostgreSQL", estimated_minutes: 30, completed: false, prerequisites_met: true, due_date: "2026-12-30", resource_url: "https://supabase.com/docs/guides/database/postgres/row-level-security" },
  { id: "t2", title: "TypeScript Narrowing Mini-Drill", skill_name: "TypeScript", estimated_minutes: 15, completed: false, prerequisites_met: true, resource_url: "https://www.typescriptlang.org/docs/handbook/2/narrowing.html" },
];

function CareerIntelligencePage() {
  const [tab, setTab] = useState(0);
  const [skills, setSkills] = useState<RadarSkillInput[]>(INITIAL_SKILLS);
  const [feedback, setFeedback] = useState<DriveFeedbackEntry[]>([]);
  const [company, setCompany] = useState("");
  const [roundFailed, setRoundFailed] = useState<EliminationRound>("Technical");
  const [missedTopic, setMissedTopic] = useState("");
  const [note, setNote] = useState("");
  const [attempts, setAttempts] = useState<GrillAttempt[]>([]);
  const [budgetMinutes, setBudgetMinutes] = useState(30);
  const [completedTaskIds, setCompletedTaskIds] = useState<string[]>([]);
  const [trackStepsDone, setTrackStepsDone] = useState<string[]>([]);
  const [trackEvidenceUrl, setTrackEvidenceUrl] = useState("");
  const [trackMessage, setTrackMessage] = useState<string | null>(null);

  const radar = useMemo(() => groupSkillsForRadar(skills), [skills]);
  const feedbackSummary = useMemo(() => summarizeDriveFeedback(feedback), [feedback]);
  const grillQuestions = useMemo(
    () => selectGrillQuestions(INITIAL_QUESTIONS, attempts, ["React", "TypeScript", "Supabase"], 3),
    [attempts],
  );
  const consistencyWarnings = useMemo(
    () => runConsistencyChecks(skills, INITIAL_PROJECTS),
    [skills],
  );
  const driveDayCard = useMemo(
    () => buildDriveDayCard({ radar, grillQuestions, feedbackSummary, projects: INITIAL_PROJECTS }),
    [radar, grillQuestions, feedbackSummary],
  );
  const slicedTask = useMemo(
    () =>
      sliceTasksByTimeBudget(
        INITIAL_TASKS.map((t) => ({ ...t, completed: completedTaskIds.includes(t.id) })),
        { minutes: budgetMinutes, radar, feedbackSummary },
      ),
    [budgetMinutes, completedTaskIds, radar, feedbackSummary],
  );

  const handleAddFeedback = () => {
    if (!company.trim() || !missedTopic.trim()) return;
    setFeedback((prev) => [
      {
        id: `fb-${Date.now()}`,
        company_name: company.trim(),
        round_failed: roundFailed,
        missed_topic: missedTopic.trim(),
        drive_date: new Date().toISOString().slice(0, 10),
        personal_note: note.trim() || null,
      },
      ...prev,
    ]);
    setCompany("");
    setMissedTopic("");
    setNote("");
  };

  const handleCompleteSlicedTask = (taskId: string, skillName: string) => {
    if (completedTaskIds.includes(taskId)) return;
    setCompletedTaskIds((prev) => [...prev, taskId]);
    setSkills((prev) =>
      prev.map((s) =>
        s.skill_name.toLowerCase() === skillName.toLowerCase()
          ? { ...s, last_active_date: new Date().toISOString() }
          : s,
      ),
    );
  };

  const handleCompleteMiniTrack = () => {
    const check = validateMiniTrackCompletion(
      ["et-1", "et-2", "et-3"],
      trackStepsDone,
      trackEvidenceUrl,
    );
    if (!check.eligible) {
      setTrackMessage(check.reason ?? "Complete all steps and provide a valid URL.");
      return;
    }
    setTrackMessage("Mini-track completed and verified! Linked skills updated.");
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" fontWeight={700} gutterBottom>
        Career Intelligence Hub
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Seven connected modules: Skill Freshness Radar, Rejection Vault, Grill Me Viva, Consistency Check, Drive-Day Mode, Task Slicer, and Project Mini-Tracks.
      </Typography>

      <Tabs
        value={tab}
        onChange={(_, v: number) => setTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 3, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Skill Radar" />
        <Tab label="Rejection Vault" />
        <Tab label="Grill Me" />
        <Tab label="Consistency" />
        <Tab label="Drive-Day Card" />
        <Tab label="Task Slicer" />
        <Tab label="Mini-Tracks" />
      </Tabs>

      {tab === 0 && (
        <Stack spacing={2}>
          {(["rusty", "fading", "active"] as const).map((bucket) => (
            <Card key={bucket} variant="outlined">
              <CardContent>
                <Typography variant="h6" sx={{ textTransform: "capitalize", mb: 1 }}>
                  {bucket} ({radar[bucket].length})
                </Typography>
                <Stack spacing={1}>
                  {radar[bucket].map((s) => (
                    <Box key={s.id} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Typography variant="body2">
                        {s.skill_name} ({s.proficiency_level}) — {s.days_since_used} days ago
                      </Typography>
                      <Chip
                        size="small"
                        label={s.freshness_status}
                        color={s.freshness_status === "Active" ? "success" : s.freshness_status === "Fading" ? "warning" : "error"}
                      />
                    </Box>
                  ))}
                  {radar[bucket].length === 0 && (
                    <Typography variant="body2" color="text.secondary">No skills in this category.</Typography>
                  )}
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}

      {tab === 1 && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Placement Rejection & Round-Failure Vault</Typography>
            <Stack spacing={2} sx={{ maxWidth: 520, mb: 3 }}>
              <TextField label="Company Name" size="small" value={company} onChange={(e) => setCompany(e.target.value)} />
              <TextField select label="Elimination Round" size="small" value={roundFailed} onChange={(e) => setRoundFailed(e.target.value as EliminationRound)}>
                {(["Aptitude", "Coding", "Technical", "HR", "Other"] as const).map((r) => (
                  <MenuItem key={r} value={r}>{r}</MenuItem>
                ))}
              </TextField>
              <TextField label="Missed Topic" size="small" value={missedTopic} onChange={(e) => setMissedTopic(e.target.value)} />
              <TextField label="Personal Note (Private)" size="small" multiline rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              <Button variant="contained" onClick={handleAddFeedback}>Save Rejection Experience</Button>
            </Stack>
            {feedbackSummary.patterns.map((p, i) => (
              <Alert key={i} severity="info" sx={{ mb: 1 }}>{p}</Alert>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 2 && (
        <Stack spacing={2}>
          {grillQuestions.map((q) => (
            <Card key={q.id} variant="outlined">
              <CardContent>
                <Chip size="small" label={`${q.tech_tag} • ${q.difficulty}`} sx={{ mb: 1 }} />
                <Typography variant="subtitle1" fontWeight={600}>{q.question_text}</Typography>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ my: 1 }}>
                  Expected points: {q.expected_points.join(" • ")}
                </Typography>
                <Stack direction="row" spacing={1}>
                  {(["Confident", "Need Practice", "Missed"] as const).map((rating) => (
                    <Button
                      key={rating}
                      size="small"
                      variant="outlined"
                      onClick={() =>
                        setAttempts((prev) => [
                          ...prev,
                          { question_id: q.id, confidence_rating: rating, attempted_at: new Date().toISOString() },
                        ])
                      }
                    >
                      {rating}
                    </Button>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}

      {tab === 3 && (
        <Stack spacing={2}>
          {consistencyWarnings.map((w, idx) => (
            <Alert key={idx} severity={w.severity}>
              <strong>{w.message}</strong> — {w.suggested_fix}
            </Alert>
          ))}
          {consistencyWarnings.length === 0 && (
            <Alert severity="success">No consistency issues detected across your skills and projects.</Alert>
          )}
        </Stack>
      )}

      {tab === 4 && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Drive-Day Focus Card</Typography>
            <Typography variant="subtitle2" sx={{ mt: 1 }}>Top Active Skills</Typography>
            <Stack direction="row" spacing={1} sx={{ my: 1 }}>
              {driveDayCard.topActiveSkills.map((s) => (
                <Chip key={s.id} label={s.skill_name} color="success" size="small" />
              ))}
            </Stack>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2">Focus Weakness</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {driveDayCard.focusWeakness ?? "No urgent weakness flagged."}
            </Typography>
            <Typography variant="subtitle2">Project Elevator Pitches</Typography>
            {driveDayCard.projectPitches.map((p) => (
              <Typography key={p.id} variant="body2" sx={{ mt: 0.5 }}>
                <strong>{p.title}:</strong> {p.pitch}
              </Typography>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 5 && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Time-Budget Daily Task Slicer</Typography>
            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
              {[15, 30, 60, 120].map((m) => (
                <Button key={m} variant={budgetMinutes === m ? "contained" : "outlined"} size="small" onClick={() => setBudgetMinutes(m)}>
                  {m} min
                </Button>
              ))}
            </Stack>
            {slicedTask ? (
              <Box>
                <Typography variant="subtitle1" fontWeight={600}>{slicedTask.title}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {slicedTask.skill_name} • {slicedTask.estimated_minutes} min • {slicedTask.selection_reason}
                </Typography>
                <Button sx={{ mt: 2 }} variant="contained" onClick={() => handleCompleteSlicedTask(slicedTask.id, slicedTask.skill_name)}>
                  Mark Completed
                </Button>
              </Box>
            ) : (
              <Alert severity="info">No incomplete tasks fit within {budgetMinutes} minutes.</Alert>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 6 && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6" gutterBottom>Project-First Mini-Track: Student Expense Tracker</Typography>
            <LinearProgress variant="determinate" value={(trackStepsDone.length / 3) * 100} sx={{ mb: 2 }} />
            <Stack spacing={1} sx={{ mb: 2 }}>
              {[
                { id: "et-1", label: "1. State & Controlled Forms (React)" },
                { id: "et-2", label: "2. Array Reduce & Category Grouping (JavaScript)" },
                { id: "et-3", label: "3. Persistent Storage & Validation (TypeScript)" },
              ].map((step) => {
                const done = trackStepsDone.includes(step.id);
                return (
                  <Button
                    key={step.id}
                    variant={done ? "contained" : "outlined"}
                    size="small"
                    onClick={() =>
                      setTrackStepsDone((prev) =>
                        prev.includes(step.id) ? prev.filter((x) => x !== step.id) : [...prev, step.id],
                      )
                    }
                  >
                    {done ? `✓ ${step.label}` : step.label}
                  </Button>
                );
              })}
            </Stack>
            <TextField
              fullWidth
              size="small"
              label="Project Evidence URL (https://...)"
              value={trackEvidenceUrl}
              onChange={(e) => setTrackEvidenceUrl(e.target.value)}
              sx={{ mb: 2 }}
            />
            <Button variant="contained" onClick={handleCompleteMiniTrack}>Submit Mini-Track</Button>
            {trackMessage && <Alert severity="info" sx={{ mt: 2 }}>{trackMessage}</Alert>}
          </CardContent>
        </Card>
      )}
    </Container>
  );
}
