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
import Divider from "@mui/material/Divider";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import PendingOutlined from "@mui/icons-material/PendingOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import BusinessOutlined from "@mui/icons-material/BusinessOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/hr/dashboard")({
  head: () => ({
    meta: [
      { title: "HR Dashboard — EduPort" },
      {
        name: "description",
        content: "Review shared student profiles, portfolios, and application history.",
      },
    ],
  }),
  component: HRDashboardPage,
});

function HRDashboardPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();

  if (!hasRole(session?.roles ?? [], "hr")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to HR accounts.
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="HR Dashboard"
        subtitle="Review student profiles shared by authorized administrators or HODs."
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Shared Profiles
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Profiles shared with you for review
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Pending Reviews
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Applications awaiting your evaluation
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Completed Reviews
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Applications you have reviewed
            </Typography>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="overline" color="text.secondary">
              Access History
            </Typography>
            <Typography variant="h3">—</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
              Profile access records
            </Typography>
          </Card>
        </Grid>
      </Grid>

      <SectionCard title="Shared Profiles Available for Review" sx={{ mb: 3 }}>
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemAvatar>
              <Avatar sx={{ bgcolor: "primary.main" }}>S</Avatar>
            </ListItemAvatar>
            <ListItemText
              primary="Student Name"
              secondary="Portfolio shared by HOD · Computer Science"
            />
          </ListItem>
        </List>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          No profiles have been shared with you yet. Ask an admin or HOD to share a student profile.
        </Typography>
        <VerifyNote>
          HR access is limited to profiles explicitly shared by authorized administrators or HODs.
          You do not have unrestricted access to student information.
        </VerifyNote>
      </SectionCard>

      <SectionCard title="Application Review History">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemText primary="No review history" secondary="Start by reviewing a shared profile" />
          </ListItem>
        </List>
      </SectionCard>
    </Box>
  );
}
