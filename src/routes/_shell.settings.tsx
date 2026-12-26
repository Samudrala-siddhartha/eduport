import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { eraseAllRemoteData, signOutRemote, useAuthUser } from "@/lib/store";

export const Route = createFileRoute("/_shell/settings")({
  head: () => ({
    meta: [
      { title: "Settings — EduPort" },
      { name: "description", content: "Account, data and preview settings." },
      { property: "og:title", content: "Settings — EduPort" },
      { property: "og:description", content: "Account, data and preview settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const navigate = useNavigate();
  const { user: session } = useAuthUser();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const wipe = async () => {
    await eraseAllRemoteData();
    await signOutRemote();
    void navigate({ to: "/auth" });
  };

  return (
    <Box>
      <PageHeader title="Settings" subtitle="Account and data controls." />

      <SectionCard title="Account">
        <Stack spacing={1}>
          <Typography variant="body2">
            <strong>{session?.name ?? "—"}</strong>
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {session?.email ?? "—"}
          </Typography>
        </Stack>
        <Box sx={{ mt: 2 }}>
          <Button
            variant="outlined"
            onClick={() => {
              void signOutRemote().then(() => navigate({ to: "/auth" }));
            }}
            sx={{ textTransform: "none" }}
          >
            Sign out
          </Button>
        </Box>
      </SectionCard>

      <SectionCard title="Data storage" sx={{ mt: 2.5 }}>
        <Stack spacing={1}>
          <Typography variant="body2">
            Your profile, skills, roadmaps, portfolio settings and related records are saved to your
            signed-in account. Private file uploads are not enabled yet.
          </Typography>
        </Stack>
        <VerifyNote>
          No invented credentials, prices or listings anywhere in the app. Sample data is created
          only by your own actions.
        </VerifyNote>
      </SectionCard>

      <SectionCard title="Reset all data" sx={{ mt: 2.5 }}>
        <Typography variant="body2" color="text.secondary">
          Permanently erase your account data — profile, roadmap, evidence, portfolio, resume
          snapshots, opportunities and credentials. This cannot be undone.
        </Typography>
        <Box sx={{ mt: 2 }}>
          <Button
            color="error"
            variant="outlined"
            onClick={() => setConfirmOpen(true)}
            sx={{ textTransform: "none" }}
          >
            Erase all data…
          </Button>
        </Box>
      </SectionCard>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Erase all data?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This deletes your profile and saved history from your account. Type ERASE to confirm.
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            sx={{ mt: 2 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)} sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            color="error"
            disabled={confirmText !== "ERASE"}
            onClick={wipe}
            sx={{ textTransform: "none" }}
          >
            Erase everything
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
