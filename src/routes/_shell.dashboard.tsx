import { useEffect, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Stack from "@mui/material/Stack";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import LocalFireDepartmentOutlined from "@mui/icons-material/LocalFireDepartmentOutlined";
import VerifiedOutlined from "@mui/icons-material/VerifiedOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import RouteOutlined from "@mui/icons-material/RouteOutlined";

import { PageHeader, SectionCard, EmptyState, StatCard } from "@/features/ui";
import {
  activeRoadmap,
  computeStreak,
  hasRole,
  profileCompletion,
  roadmapProgress,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import {
  evaluateInactivity,
  INACTIVITY_REMINDER_MESSAGE,
  INACTIVITY_WARNING_MESSAGE,
} from "@/lib/inactivity";
import { supabase } from "@/integrations/supabase/client";
import { currentWeek } from "@/lib/roadmap-engine";

export const Route = createFileRoute("/_shell/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — EduPort" },
      {
        name: "description",
        content: "Your progress, roadmap tasks, learning streak, and skill readiness.",
      },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const inactivityCheckedRef = useRef(false);

  const isStudent = hasRole(session?.roles ?? [], "student");
  const isPrivilegedOnly =
    !isStudent &&
    (hasRole(session?.roles ?? [], "hod") ||
      hasRole(session?.roles ?? [], "hr") ||
      hasRole(session?.roles ?? [], "admin"));

  const inactivity = evaluateInactivity(data, Date.now(), data.profile?.updatedAt ?? null);

  // Trigger idempotent server-side inactivity check once per session hydration (student only)
  useEffect(() => {
    if (!data.ready || !session?.id || !isStudent || inactivityCheckedRef.current) return;
    inactivityCheckedRef.current = true;
    const sb = supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>;
    };
    void sb.rpc("evaluate_student_inactivity", { _student_id: session.id }).catch(() => {
      // Safe no-op if migration 0009 is not yet applied
    });
  }, [data.ready, session?.id, isStudent]);

  if (isPrivilegedOnly) {
    return (
      <Box>
        <PageHeader title="Redirecting to your workspace" />
        <SectionCard>
          <EmptyState
            title="You are signed in with an institutional role"
            body="Use the navigation menu to open your Admin, HOD, or HR portal."
          />
        </SectionCard>
      </Box>
    );
  }

  const completion = profileCompletion(data);
  const roadmap = activeRoadmap(data);
  const streak = computeStreak(data.completions);
  const progress = roadmap ? roadmapProgress(roadmap) : null;
  const week = roadmap ? Math.min(currentWeek(roadmap.startDate), roadmap.durationWeeks) : 0;
  const weekTasks = roadmap ? roadmap.tasks.filter((t) => t.week === week) : [];
  const latestAssessment = data.assessments[0] ?? null;

  return (
    <Box>
      <PageHeader
        title={`Welcome back${data.profile?.fullName ? `, ${data.profile.fullName.split(" ")[0]}` : ""}`}
        subtitle="Track your roadmap milestones, skills, evidence vault, and career readiness."
        action={
          <Button
            component={Link}
            to={roadmap ? "/roadmap" : "/roadmap/new"}
            variant="contained"
            startIcon={<RouteOutlined />}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {roadmap ? "Open roadmap" : "Build roadmap"}
          </Button>
        }
      />

      {/* Student-only 45-day Extended Inactivity warning (never shown to HOD/HR/Admin) */}
      {isStudent && inactivity.warning45Active ? (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2.5 }}>
          <AlertTitle sx={{ fontWeight: 700 }}>Extended Inactivity Notice</AlertTitle>
          {INACTIVITY_WARNING_MESSAGE}
        </Alert>
      ) : isStudent && inactivity.reminder21Active ? (
        <Alert severity="info" sx={{ mb: 2.5 }}>
          {INACTIVITY_REMINDER_MESSAGE}
        </Alert>
      ) : null}

      {!data.onboarded ? (
        <SectionCard sx={{ mb: 2.5 }}>
          <EmptyState
            title="Set up your journey first"
            body="A short onboarding wizard collects your background, skills, and target role."
            action={
              <Button
                component={Link}
                to="/onboarding"
                variant="contained"
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                Start onboarding
              </Button>
            }
          />
        </SectionCard>
      ) : null}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Profile completeness"
            value={`${completion.pct}%`}
            hint={
              completion.missing.length > 0
                ? `${completion.missing.length} item(s) left`
                : "Complete"
            }
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Learning streak"
            value={
              <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                <LocalFireDepartmentOutlined color={streak.current > 0 ? "warning" : "disabled"} />
                <span>{streak.current}d</span>
              </Stack>
            }
            hint={`Best: ${streak.longest} day(s)`}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Role readiness"
            value={latestAssessment ? `${latestAssessment.readiness}%` : "—"}
            hint={latestAssessment ? latestAssessment.roleTitle : "Run skill-gap analyzer"}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Roadmap progress"
            value={progress ? `${progress.pct}%` : "—"}
            hint={progress ? `${progress.done}/${progress.total} tasks done` : "No active roadmap"}
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 7 }}>
          <SectionCard title={roadmap ? `Week ${week} tasks — ${roadmap.title}` : "Active roadmap"}>
            {!roadmap ? (
              <EmptyState
                title="No active roadmap yet"
                body="Generate a realistic week-by-week learning roadmap matched to your target role and weekly hours."
                action={
                  <Button
                    component={Link}
                    to="/roadmap/new"
                    variant="outlined"
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    Create roadmap
                  </Button>
                }
              />
            ) : (
              <>
                <LinearProgress
                  variant="determinate"
                  value={progress?.pct ?? 0}
                  sx={{ mb: 2, height: 8, borderRadius: 4 }}
                />
                <List disablePadding>
                  {weekTasks.slice(0, 6).map((task) => (
                    <ListItem key={task.id} disableGutters divider>
                      <ListItemText
                        primary={task.title}
                        secondary={`${task.topicName} · ${task.type} · ${task.estHours}h`}
                      />
                      <Chip
                        size="small"
                        label={task.doneAt ? "Done" : "Pending"}
                        color={task.doneAt ? "success" : "default"}
                        variant="outlined"
                      />
                    </ListItem>
                  ))}
                </List>
                <Button
                  component={Link}
                  to="/roadmap"
                  size="small"
                  sx={{ mt: 2, textTransform: "none", fontWeight: 600 }}
                >
                  View full roadmap →
                </Button>
              </>
            )}
          </SectionCard>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <SectionCard title="Quick actions" sx={{ mb: 2.5 }}>
            <Stack spacing={1.25}>
              <Button
                fullWidth
                variant="outlined"
                component={Link}
                to="/profile"
                startIcon={<PersonOutlined />}
                sx={{ justifyContent: "flex-start", textTransform: "none", fontWeight: 600 }}
              >
                Update profile & photo
              </Button>
              <Button
                fullWidth
                variant="outlined"
                component={Link}
                to="/credentials"
                startIcon={<VerifiedOutlined />}
                sx={{ justifyContent: "flex-start", textTransform: "none", fontWeight: 600 }}
              >
                Credentials & verification
              </Button>
              <Button
                fullWidth
                variant="outlined"
                component={Link}
                to="/evidence"
                sx={{ justifyContent: "flex-start", textTransform: "none", fontWeight: 600 }}
              >
                Upload project evidence
              </Button>
              <Button
                fullWidth
                variant="outlined"
                component={Link}
                to="/portfolio"
                sx={{ justifyContent: "flex-start", textTransform: "none", fontWeight: 600 }}
              >
                Configure & share portfolio
              </Button>
            </Stack>
          </SectionCard>
        </Grid>
      </Grid>
    </Box>
  );
}
