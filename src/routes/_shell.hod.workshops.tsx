import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import WorkOutlineOutlined from "@mui/icons-material/WorkOutlineOutlined";
import PendingOutlined from "@mui/icons-material/PendingOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import CancelOutlined from "@mui/icons-material/CancelOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/hod/workshops")({
  head: () => ({
    meta: [
      { title: "Workshop Requests — EduPort" },
      {
        name: "description",
        content: "Review and approve student workshop and event requests.",
      },
    ],
  }),
  component: HODWorkshopsPage,
});

function HODWorkshopsPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();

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
        title="Workshop & Event Requests"
        subtitle="Review and manage workshop and event requests from your department students."
      />

      <SectionCard title="Pending Requests">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemText
              primary="Annual Tech Symposium"
              secondary="Submitted by Student Name · 2 days ago · Pending"
            />
          </ListItem>
        </List>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          No pending workshop requests.
        </Typography>
      </SectionCard>

      <SectionCard title="Recent Activity">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemText
              primary="Career Fair 2026"
              secondary="Approved · Student Name · 5 days ago"
            />
          </ListItem>
          <ListItem disableGutters divider>
            <ListItemText
              primary="Python Workshop"
              secondary="Rejected · Student Name · 1 week ago"
            />
          </ListItem>
        </List>
      </SectionCard>

      <VerifyNote>
        Workshop and event requests are submitted by students in your department. Review each
        request and approve or reject based on departmental guidelines and academic calendar.
      </VerifyNote>
    </Box>
  );
}
