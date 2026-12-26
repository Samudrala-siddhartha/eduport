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
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import BusinessOutlined from "@mui/icons-material/BusinessOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/hr/shared-profiles")({
  head: () => ({
    meta: [
      { title: "Shared Profiles — EduPort" },
      {
        name: "description",
        content: "Review student profiles explicitly shared by administrators or HODs.",
      },
    ],
  }),
  component: HRSharedProfilesPage,
});

function HRSharedProfilesPage() {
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
        title="Shared Profiles"
        subtitle="Review student portfolios and resumes shared by authorized administrators or HODs."
      />

      <SectionCard title="Profiles Shared With You">
        <List disablePadding>
          <ListItem disableGutters divider>
            <ListItemAvatar>
              <Avatar sx={{ bgcolor: "primary.main" }}>S</Avatar>
            </ListItemAvatar>
            <ListItemText
              primary="Student Name"
              secondary="Shared by HOD · Computer Science · Access expires in 6 days"
            />
          </ListItem>
        </List>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          No profiles have been shared with you yet.
        </Typography>
      </SectionCard>

      <VerifyNote>
        HR access is limited to profiles explicitly shared by authorized administrators or HODs.
        You do not have unrestricted access to student information. Each share has an expiry and
        can be revoked by the sharer at any time.
      </VerifyNote>
    </Box>
  );
}
