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
import Divider from "@mui/material/Divider";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import AssignmentOutlined from "@mui/icons-material/AssignmentOutlined";
import SecurityOutlined from "@mui/icons-material/SecurityOutlined";
import CalendarTodayOutlined from "@mui/icons-material/CalendarTodayOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/admin/dashboard")({
  head: () => ({
    meta: [
      { title: "Admin Dashboard — EduPort" },
      {
        name: "description",
        content: "Manage accounts, departments, academic years, and review system activity.",
      },
    ],
  }),
  component: AdminDashboardPage,
});

function AdminDashboardPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();

  if (!hasRole(session?.roles ?? [], "admin")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to Admin accounts.
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Admin Dashboard"
        subtitle="System administration and account management."
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              User Accounts
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Students, HODs, HR, and Admins
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Pending Approvals
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              HOD and HR accounts awaiting approval
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Departments
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Academic departments
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              System Activity
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Recent audit log entries
            </Typography>
          </Card>
        </Grid>
      </Grid>

      <SectionCard title="Quick Actions" sx={{ mb: 3 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Button
              fullWidth
              variant="contained"
              startIcon={<PeopleOutlined />}
              onClick={() => void navigate({ to: "/_shell/admin/users" as any })}
              sx={{ textTransform: "none", fontWeight: 600, justifyContent: "flex-start" }}
            >
              Manage Users
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<SchoolOutlined />}
              onClick={() => void navigate({ to: "/_shell/admin/departments" as any })}
              sx={{ textTransform: "none", fontWeight: 600, justifyContent: "flex-start" }}
            >
              Departments
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<SecurityOutlined />}
              onClick={() => void navigate({ to: "/_shell/admin/two-factor" as any })}
              sx={{ textTransform: "none", fontWeight: 600, justifyContent: "flex-start" }}
            >
              Two-Factor Auth
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<AssignmentOutlined />}
              onClick={() => void navigate({ to: "/_shell/admin/audit-logs" as any })}
              sx={{ textTransform: "none", fontWeight: 600, justifyContent: "flex-start" }}
            >
              Audit Logs
            </Button>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<CalendarTodayOutlined />}
              onClick={() => void navigate({ to: "/_shell/admin/academic-years" as any })}
              sx={{ textTransform: "none", fontWeight: 600, justifyContent: "flex-start" }}
            >
              Academic Years
            </Button>
          </Grid>
        </Grid>
      </SectionCard>

      <SectionCard title="System Information">
        <VerifyNote>
          Admin two-factor authentication is
          enforced for all admin accounts. Historical records are preserved before any account
          deletion or revocation.
        </VerifyNote>
      </SectionCard>
    </Box>
  );
}
