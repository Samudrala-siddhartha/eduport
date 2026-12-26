import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import PendingOutlined from "@mui/icons-material/PendingOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import CancelOutlined from "@mui/icons-material/CancelOutlined";
import Chip from "@mui/material/Chip";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/admin/users")({
  head: () => ({
    meta: [
      { title: "User Management — EduPort" },
      {
        name: "description",
        content: "Manage student, HOD, HR, and admin accounts.",
      },
    ],
  }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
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
        title="User Management"
        action={
          <Button
            component={Link}
            to="/auth"
            variant="outlined"
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Invite New User
          </Button>
        }
        subtitle="Manage student, HOD, HR, and admin accounts. Approve pending accounts and revoke access when needed."
      />

      <SectionCard title="Pending Account Approvals">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemText
              primary="HOD Application"
              secondary="pending@eduport.edu · HOD · Computer Science Dept · Awaiting approval"
            />
          </ListItem>
        </List>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          No pending approvals.
        </Typography>
      </SectionCard>

      <SectionCard title="All Accounts">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemText
              primary="Admin User"
              secondary="siddu.dude.dev@gmail.com · Admin · Active"
            />
          </ListItem>
          <ListItem disableGutters divider>
            <ListItemText
              primary="Student User"
              secondary="student@eduport.edu · Student · Active"
            />
          </ListItem>
        </List>
      </SectionCard>

      <VerifyNote>
        Admin can approve or revoke HOD and HR accounts. Student accounts are auto-activated on
        signup. Historical records are preserved
        before any account deletion or revocation.
      </VerifyNote>
    </Box>
  );
}
