import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Checkbox from "@mui/material/Checkbox";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Alert from "@mui/material/Alert";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import CircularProgress from "@mui/material/CircularProgress";
import AutoAwesome from "@mui/icons-material/AutoAwesome";
import LocalFireDepartmentOutlined from "@mui/icons-material/LocalFireDepartmentOutlined";

import { PageHeader, SectionCard, EmptyState, StatCard } from "@/features/ui";
import {
  activeRoadmap,
  addAiSuggestion,
  addRoadmap,
  archiveRoadmap,
  computeStreak,
  hasRole,
  resolveAiSuggestion,
  roadmapProgress,
  toggleTaskCompletion,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import { buildRoadmap, currentWeek, weekDates } from "@/lib/roadmap-engine";
import { adaptRoadmap } from "@/lib/ai/actions";
import type { RoadmapAdaptResponse } from "@/lib/ai/schemas";
import type { Roadmap } from "@/lib/types";
import {
  loadOfflineSnapshot,
  saveLearningNoteOffline,
  useOfflineSyncState,
} from "@/lib/offline-db";

export const Route = createFileRoute("/_shell/roadmap")({
  head: () => ({
    meta: [
      { title: "Roadmap — EduPort" },
      { name: "description", content: "Your week-by-week learning plan with check-off tasks." },
      { property: "og:title", content: "Roadmap — EduPort" },
      {
        property: "og:description",
        content: "Your week-by-week learning plan with check-off tasks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RoadmapPage,
});

function RoadmapPage() {
  const { user: session } = useAuthUser();
  if (!hasRole(session?.roles ?? [], "student")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to Student accounts.
        </Typography>
      </Box>
    );
  }
  return <RoadmapPageContent />;
}

function RoadmapPageContent() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const offlineState = useOfflineSyncState();

  const roadmap = activeRoadmap(data);
  const [openWeek, setOpenWeek] = useState<number | null>(null);
  const [adaptOpen, setAdaptOpen] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    if (!session?.id) return;
    void loadOfflineSnapshot(session.id).then((snap) => {
      if (snap?.learningNotes) setNotes(snap.learningNotes);
    });
  }, [session?.id]);

  if (!roadmap) {
    return (
      <Box>
        <PageHeader title="Roadmap" />
        <SectionCard>
          <EmptyState
            title="No active roadmap"
            body="Tell the planner your role, topics, weekly hours, and start date — it schedules everything week by week."
            action={
              <Button
                component={Link}
                to="/roadmap/new"
                variant="contained"
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                Build a roadmap
              </Button>
            }
          />
        </SectionCard>
      </Box>
    );
  }

  const progress = roadmapProgress(roadmap);
  const streak = computeStreak(data.completions);
  const week = Math.min(currentWeek(roadmap.startDate), roadmap.durationWeeks);
  const weeks = [...new Set(roadmap.tasks.map((t) => t.week))].sort((a, b) => a - b);
  const shownWeek = openWeek ?? week;
  const weekTasks = roadmap.tasks.filter((t) => t.week === shownWeek);

  return (
    <Box>
      <PageHeader
        title={roadmap.title}
        subtitle={`Started ${roadmap.startDate} · ${roadmap.weeklyHours}h/week · ${roadmap.budget === "free-first" ? "Free-first" : roadmap.budget === "mixed" ? "Mixed budget" : "Paid OK"}`}
        action={
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
            <Button
              variant="contained"
              startIcon={<AutoAwesome />}
              disabled={!offlineState.isOnline}
              onClick={() => setAdaptOpen(true)}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              {offlineState.isOnline ? "Adapt with AI" : "AI offline"}
            </Button>
            <Button
              color="inherit"
              variant="outlined"
              onClick={() => archiveRoadmap(roadmap.id)}
              sx={{ textTransform: "none" }}
            >
              Archive plan
            </Button>
          </Stack>
        }
      />

      {!offlineState.isOnline ? (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
          Offline mode active: you are viewing your locally cached roadmap. Task completions and
          learning notes are saved locally and will synchronize automatically when you reconnect. AI
          adaptation is disabled offline.
        </Alert>
      ) : null}

      <Stack sx={{ mb: 3 }}>
        <Alert severity={roadmap.feasibility.feasible ? "success" : "warning"} variant="outlined">
          {roadmap.feasibility.note}
        </Alert>
      </Stack>

      <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap", gap: 2, mb: 3 }}>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard
            label="Progress"
            value={`${progress.pct}%`}
            hint={`${progress.done}/${progress.total} tasks`}
          />
        </Box>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard
            label="Streak"
            value={
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <LocalFireDepartmentOutlined
                  fontSize="inherit"
                  sx={{
                    color: streak.current > 0 ? "secondary.main" : "text.disabled",
                    fontSize: 22,
                    verticalAlign: "middle",
                  }}
                />
                {streak.current}d
              </span>
            }
            hint={`Longest ${streak.longest}d · counts completed tasks, not logins`}
          />
        </Box>
        <Box sx={{ flex: "1 1 180px" }}>
          <StatCard label="Current week" value={`${week}`} hint={`of ${roadmap.durationWeeks}`} />
        </Box>
      </Stack>

      <SectionCard title="Phases">
        <Stack spacing={1.5}>
          {roadmap.phases.map((phase) => (
            <Box key={phase.id}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{phase.name}</Typography>
                <Chip
                  size="small"
                  label={`Weeks ${phase.weeks[0]}–${phase.weeks[phase.weeks.length - 1]}`}
                  variant="outlined"
                />
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {phase.goal}
              </Typography>
            </Box>
          ))}
        </Stack>
      </SectionCard>

      <SectionCard
        title={`Week ${shownWeek} · ${weekDates(roadmap.startDate, roadmap.durationWeeks)[shownWeek - 1] ?? ""}`}
        sx={{ mt: 2.5 }}
        action={
          <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5 }}>
            {weeks.map((w) => (
              <Chip
                key={w}
                size="small"
                label={`W${w}`}
                onClick={() => setOpenWeek(w)}
                color={w === shownWeek ? "primary" : "default"}
                variant={w === shownWeek ? "filled" : "outlined"}
              />
            ))}
          </Stack>
        }
      >
        {weekTasks.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No tasks scheduled this week.
          </Typography>
        ) : (
          <List dense disablePadding>
            {weekTasks.map((task) => {
              const noteKey = `${roadmap.id}:${task.id}`;
              const existingNote = notes[noteKey] ?? "";
              const isEditing = editingNoteId === task.id;
              return (
                <ListItem
                  key={task.id}
                  disableGutters
                  sx={{ flexDirection: "column", alignItems: "stretch", py: 1, borderBottom: "1px solid", borderColor: "divider" }}
                >
                  <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                    <ListItemText
                      primary={
                        <Typography
                          sx={{
                            fontSize: 14,
                            fontWeight: 600,
                            textDecoration: task.doneAt ? "line-through" : "none",
                          }}
                        >
                          {task.title}
                        </Typography>
                      }
                      secondary={`Day ${task.day} · ${task.type} · ~${task.estHours}h`}
                    />
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => {
                          if (isEditing) {
                            setEditingNoteId(null);
                          } else {
                            setEditingNoteId(task.id);
                            setNoteDraft(existingNote);
                          }
                        }}
                        sx={{ textTransform: "none", fontSize: 12 }}
                      >
                        {existingNote ? "Edit note" : "Add note"}
                      </Button>
                      <Checkbox
                        edge="end"
                        checked={Boolean(task.doneAt)}
                        onChange={() => toggleTaskCompletion(roadmap.id, task.id, task.estHours * 60)}
                      />
                    </Stack>
                  </Stack>
                  {existingNote && !isEditing ? (
                    <Typography variant="caption" color="text.secondary" sx={{ pl: 0.5, mt: 0.25 }}>
                      Note: {existingNote}
                    </Typography>
                  ) : null}
                  {isEditing ? (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="Add daily progress note (saved locally offline too)…"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                      />
                      <Button
                        size="small"
                        variant="contained"
                        onClick={() => {
                          if (!session?.id) return;
                          const trimmed = noteDraft.trim();
                          setNotes((prev) => ({ ...prev, [noteKey]: trimmed }));
                          void saveLearningNoteOffline(session.id, roadmap.id, task.id, trimmed);
                          setEditingNoteId(null);
                        }}
                        sx={{ textTransform: "none" }}
                      >
                        Save
                      </Button>
                    </Stack>
                  ) : null}
                </ListItem>
              );
            })}
          </List>
        )}
        <Box sx={{ mt: 2 }}>
          <LinearProgress variant="determinate" value={progress.pct} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
            Completing a task counts it once — checking and unchecking never inflates your streak.
          </Typography>
        </Box>
      </SectionCard>

      <SectionCard title="Topics in this plan" sx={{ mt: 2.5 }}>
        <Stack spacing={1.5}>
          {roadmap.topics.map((t) => (
            <Box key={t.id}>
              <Stack
                direction="row"
                sx={{ justifyContent: "space-between", alignItems: "baseline" }}
              >
                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{t.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  Level {t.currentLevel} → {t.targetLevel} · ~{t.effortHours}h · {t.weeks} week
                  {t.weeks > 1 ? "s" : ""}
                </Typography>
              </Stack>
            </Box>
          ))}
        </Stack>
      </SectionCard>

      <AdaptRoadmapDialog open={adaptOpen} onClose={() => setAdaptOpen(false)} roadmap={roadmap} />
    </Box>
  );
}

function AdaptRoadmapDialog({
  open,
  onClose,
  roadmap,
}: {
  open: boolean;
  onClose: () => void;
  roadmap: Roadmap;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<RoadmapAdaptResponse | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await adaptRoadmap({ data: note.trim() ? { note: note.trim() } : {} });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI request failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const apply = () => {
    if (!result) return;
    const proficiency = Object.fromEntries(
      result.suggestedTopics.map((topic) => [
        topic.name,
        Math.max(0, Math.min(5, topic.currentLevel)),
      ]),
    );
    const next = buildRoadmap({
      roleId: roadmap.roleId,
      roleTitle: roadmap.roleTitle,
      topics: result.suggestedTopics.map((topic) => topic.name),
      proficiency,
      durationWeeks: roadmap.durationWeeks,
      weeklyHours: roadmap.weeklyHours,
      budget: roadmap.budget,
      startDate: roadmap.startDate,
    });
    const suggestionId = addAiSuggestion({
      kind: "skill-plan",
      draft: result.summary,
      contextNote: result.rationale.join(" "),
      payload: result,
    });
    addRoadmap({
      ...next,
      title: `${roadmap.roleTitle} — AI-adapted ${next.durationWeeks}-week plan`,
    });
    resolveAiSuggestion(suggestionId, "approved");
    setResult(null);
    setNote("");
    onClose();
  };

  const close = () => {
    if (loading) return;
    setResult(null);
    setError(null);
    setNote("");
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>Adapt this roadmap with AI</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity="info" variant="outlined">
            AI proposes a new topic mix. Your current plan is archived only when you choose to
            apply; nothing changes automatically.
          </Alert>
          <TextField
            label="Optional focus (e.g. interview prep in 6 weeks)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            disabled={loading}
          />
          {loading && (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">
                Thinking about your plan…
              </Typography>
            </Stack>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {result && (
            <Box>
              <Typography variant="body2" sx={{ mb: 1.5 }}>
                {result.summary}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
              >
                Suggested topics
              </Typography>
              <Stack spacing={0.75} sx={{ mt: 1 }}>
                {result.suggestedTopics.map((topic) => (
                  <Stack
                    key={topic.name}
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: "center", justifyContent: "space-between" }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {topic.name}
                    </Typography>
                    <Chip size="small" variant="outlined" label={`Level ${topic.currentLevel}/5`} />
                  </Stack>
                ))}
              </Stack>
              {result.rationale.length > 0 && (
                <>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      display: "block",
                      mt: 2,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                    }}
                  >
                    Why
                  </Typography>
                  <Box component="ul" sx={{ pl: 2.5, my: 0.5 }}>
                    {result.rationale.map((line, index) => (
                      <Typography component="li" variant="body2" key={index} sx={{ mb: 0.5 }}>
                        {line}
                      </Typography>
                    ))}
                  </Box>
                </>
              )}
              {result.warnings.length > 0 && (
                <Alert severity="warning" sx={{ mt: 1.5 }}>
                  {result.warnings.map((warning, index) => (
                    <Box key={index}>{warning}</Box>
                  ))}
                </Alert>
              )}
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
                Applying creates a new active plan with the same duration, hours and start date as
                this one. AI output can be wrong — review before applying.
              </Typography>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} sx={{ textTransform: "none" }} disabled={loading}>
          Cancel
        </Button>
        {!result ? (
          <Button
            onClick={() => void run()}
            variant="contained"
            disabled={loading}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {loading ? "Working…" : "Ask AI"}
          </Button>
        ) : (
          <Button
            onClick={apply}
            variant="contained"
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Apply as new plan
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
