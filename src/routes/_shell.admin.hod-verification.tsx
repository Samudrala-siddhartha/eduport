import { useState } from "react";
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
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import PendingOutlined from "@mui/icons-material/PendingOutlined";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { hasRole, useAuthUser, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/admin/hod-verification")({
  head: () => ({
    meta: [
      { title: "Verify HOD Accounts — EduPort" },
      {
        name: "description",
        content: "Approve or reject HOD account applications.",
      },
    ],
  }),
  component: AdminHODVerificationPage,
});

function AdminHODVerificationPage() {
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

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const pendingHODs = [
    {
      id: "hod-1",
      name: "Dr. Sarah Johnson",
      email: "sarah.johnson@university.edu",
      department: "Computer Science",
      appliedAt: "2026-11-15",
    },
  ];

  const verifiedHODs = [
    {
      id: "hod-2",
      name: "Prof. Michael Chen",
      email: "michael.chen@university.edu",
      department: "Electrical Engineering",
      verifiedAt: "2026-10-20",
    },
  ];

  const approveHOD = async (id: string) => {
    setError(null);
    setSuccess(null);
    try {
      setSuccess(`HOD account ${id} has been approved.`);
    } catch (err) {
      setError("Failed to approve HOD account.");
    }
  };

  const rejectHOD = async (id: string) => {
    setError(null);
    setSuccess(null);
    try {
      setSuccess(`HOD account ${id} has been rejected.`);
    } catch (err) {
      setError("Failed to reject HOD account.");
    }
  };

  return (
    <Box>
      <PageHeader
        title="Verify HOD Accounts"
        subtitle="Review and approve HOD account applications for your institution."
      />

      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mt: 1 }}>{success}</Alert>}

      <SectionCard title="Pending HOD Applications">
        {pendingHODs.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No pending HOD applications.
          </Typography>
        ) : (
          <List disablePadding>
            {pendingHODs.map((hod) => (
              <ListItem key={hod.id} disableGutters divider sx={{ alignItems: "center" }}>
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: "primary.main" }}>{hod.name.charAt(0)}</Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={hod.name}
                  secondary={`${hod.email} · ${hod.department} · Applied ${hod.appliedAt}`}
                />
                <Box sx={{ ml: "auto", display: "flex", gap: 1 }}>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => approveHOD(hod.id)}
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    Approve
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => rejectHOD(hod.id)}
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    Reject
                  </Button>
                </Box>
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>

      <SectionCard title="Verified HODs">
        {verifiedHODs.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No verified HODs yet.
          </Typography>
        ) : (
          <List disablePadding>
            {verifiedHODs.map((hod) => (
              <ListItem key={hod.id} disableGutters divider sx={{ alignItems: "center" }}>
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: "success.main" }}>{hod.name.charAt(0)}</Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={hod.name}
                  secondary={`${hod.email} · ${hod.department} · Verified ${hod.verifiedAt}`}
                />
                <Chip size="small" label="Verified" color="success" variant="outlined" />
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>

      <VerifyNote>
        Only Admin accounts can approve or reject HOD applications. Approved HODs can then manage
        students in their assigned departments and monitor student progress.
      </VerifyNote>
    </Box>
  );
}
