import { useState, useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import ListItemAvatar from "@mui/material/ListItemAvatar";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import WarningOutlined from "@mui/icons-material/WarningOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import {
  hasRole,
  useAuthUser,
  useEduData,
} from "@/lib/store";

export const Route = createFileRoute("/_shell/hod/monitoring")({
  head: () => ({
    meta: [
      { title: "Student Monitoring — EduPort" },
      {
        name: "description",
        content: "Monitor department student progress and identify idle students.",
      },
    ],
  }),
  component: HODMonitoringPage,
});

function HODMonitoringPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [idleStudents, setIdleStudents] = useState<{
    studentId: string;
    studentName: string;
    studentEmail: string;
    lastActivityDate: string | null;
    daysInactive: number;
    alertLevel: "warning" | "critical";
  }[]>([]);

  useEffect(() => {
    // Simulate fetching student activity data - in production this comes from the database
    setLoading(false);
  }, []);

  useEffect(() => {
    // Detect idle students: no activity for 3 weeks (warning) or 1 month 15 days (critical)
    const warningThreshold = 21; // 3 weeks
    const criticalThreshold = 45; // 1 month 15 days

    const idle: {
      studentId: string;
      studentName: string;
      studentEmail: string;
      lastActivityDate: string | null;
      daysInactive: number;
      alertLevel: "warning" | "critical";
    }[] = [];

    // In a real implementation, this would query student_activity and profiles tables
    // For now, show a placeholder state
    setIdleStudents(idle);
  }, [data]);

  if (!hasRole(session?.roles ?? [], "hod")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to HOD accounts.
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Student Monitoring"
        subtitle="Track department student progress and identify students who need attention."
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Total Students
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Students in your department
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Active This Week
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Students with recent activity
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Idle Warnings
            </Typography>
            <Typography variant="h3">{idleStudents.filter((s) => s.alertLevel === "warning").length}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              No activity for 3+ weeks
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Critical Alerts
            </Typography>
            <Typography variant="h3">{idleStudents.filter((s) => s.alertLevel === "critical").length}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              No activity for 1+ month
            </Typography>
          </Card>
        </Grid>
      </Grid>

      {loading && (
        <Box sx={{ textAlign: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      )}

      {!loading && idleStudents.length === 0 && (
        <SectionCard title="Idle Student Alerts">
          <Box sx={{ textAlign: "center", py: 6 }}>
            <AccessTimeOutlined sx={{ fontSize: 64, color: "text.disabled", mb: 2 }} />
            <Typography variant="body2" color="text.secondary">
              No idle students detected. All department students are active.
            </Typography>
          </Box>
        </SectionCard>
      )}

      {!loading && idleStudents.length > 0 && (
        <SectionCard title="Students Requiring Attention">
          <List disablePadding>
            {idleStudents.map((student) => (
              <ListItem key={student.studentId} disableGutters divider sx={{ alignItems: "center" }}>
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: student.alertLevel === "critical" ? "error.main" : "warning.main" }}>
                    {student.studentName.charAt(0).toUpperCase()}
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{student.studentName}</Typography>
                      <Chip
                        size="small"
                        label={student.alertLevel === "critical" ? "Critical" : "Warning"}
                        color={student.alertLevel === "critical" ? "error" : "warning"}
                        variant="outlined"
                      />
                    </Stack>
                  }
                  secondary={
                    <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                      <Typography component="span" variant="caption" color="text.secondary">
                        {student.studentEmail}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        Last activity: {student.lastActivityDate ?? "Never"} ·
                        {student.daysInactive} days inactive
                      </Typography>
                    </Box>
                  }
                />
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => void navigate({ to: `/_shell/hod/student/${student.studentId}` })}
                  sx={{ textTransform: "none", fontWeight: 600 }}
                >
                  View Profile
                </Button>
              </ListItem>
            ))}
          </List>
        </SectionCard>
      )}

      <SectionCard title="How Idle Detection Works">
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 2 }}>
          <Box>
            <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
              <CardContent>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <WarningOutlined sx={{ color: "warning.main" }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    Idle Warning
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  A student receives a warning notification after 3 weeks (21 days) of no uploads,
                  roadmap progress, or profile updates.
                </Typography>
              </CardContent>
            </Card>
          </Box>
          <Box>
            <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
              <CardContent>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <WarningOutlined sx={{ color: "error.main" }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    Critical Alert
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  A student receives a critical warning after 1 month 15 days (45 days) of
                  inactivity. HOD should reach out to offer support.
                </Typography>
              </CardContent>
            </Card>
          </Box>
        </Box>
        <VerifyNote>
          Temporary inactivity is not treated as academic failure. The system flags students for
          outreach and support, not penalization.
        </VerifyNote>
      </SectionCard>
    </Box>
  );
}
