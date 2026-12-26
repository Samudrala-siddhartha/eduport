import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import ListItemAvatar from "@mui/material/ListItemAvatar";
import Avatar from "@mui/material/Avatar";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/hod/students")({
  head: () => ({
    meta: [
      { title: "Department Students — EduPort" },
      {
        name: "description",
        content: "View and manage students assigned to your department.",
      },
    ],
  }),
  component: HODStudentsPage,
});

function HODStudentsPage() {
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
        title="Department Students"
        subtitle="View and manage students assigned to your department."
      />

      <SectionCard title="Students in Your Department">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemAvatar>
              <Avatar sx={{ bgcolor: "primary.main" }}>S</Avatar>
            </ListItemAvatar>
            <ListItemText
              primary="Student Name"
              secondary="Computer Science · Year 3 · No progress this week"
            />
          </ListItem>
        </List>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          No students currently assigned to your department. Contact admin to assign students.
        </Typography>
      </SectionCard>

      <SectionCard title="Quick Actions">
        <Button
          variant="outlined"
          startIcon={<PersonOutlined />}
          sx={{ textTransform: "none", fontWeight: 600, mr: 2 }}
        >
          View Student Profile
        </Button>
        <Button
          variant="outlined"
          startIcon={<SchoolOutlined />}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          Review Progress
        </Button>
      </SectionCard>

      <VerifyNote>
        As a HOD, you can view and edit information for students assigned to your department only.
        You cannot access students from other departments.
      </VerifyNote>
    </Box>
  );
}
