import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import IconButton from "@mui/material/IconButton";
import Alert from "@mui/material/Alert";
import Tooltip from "@mui/material/Tooltip";
import LinkOff from "@mui/icons-material/LinkOff";
import ContentCopy from "@mui/icons-material/ContentCopy";
import OpenInNew from "@mui/icons-material/OpenInNew";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import CheckCircle from "@mui/icons-material/CheckCircle";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import {
  createShareLink,
  isShareValid,
  revokeShareLink,
  shareUrl,
  useAuthUser,
  useEduData,
  recordStudentActivity,
  updateLastActivity,
} from "@/lib/store";

export const Route = createFileRoute("/_shell/share")({
  head: () => ({
    meta: [
      { title: "Share Portfolio — EduPort" },
      {
        name: "description",
        content: "Create secure share links for your portfolio.",
      },
    ],
  }),
  component: SharePage,
});

function SharePage() {
  const { user: session } = useAuthUser();
  const data = useEduData();

  if (!data.portfolio) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Portfolio not found. Please set up your portfolio first.
        </Typography>
      </Box>
    );
  }

  const [shareLabel, setShareLabel] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeShares = data.portfolio.shareLinks.filter((l) => isShareValid(l));

  const createShare = () => {
    setError(null);
    if (!shareLabel.trim()) {
      setError("Please enter a label for this share link.");
      return;
    }
    const result = createShareLink(shareLabel.trim());
    if (!result.id) {
      setError("Failed to create share link.");
      return;
    }
    setShareLabel("");
    void updateLastActivity();
    void recordStudentActivity("share_create");
  };

  const revokeShare = (id: string) => {
    revokeShareLink(id);
  };

  const copyLink = async (id: string) => {
    const url = shareUrl(id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard access failed
    }
  };

  return (
    <Box>
      <PageHeader
        title="Share Portfolio"
        subtitle="Create secure, time-limited share links for your portfolio."
      />

      <SectionCard title="Create Share Link">
        <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: "wrap" }}>
          <TextField
            label="Label (e.g. HR application, HOD review)"
            value={shareLabel}
            onChange={(e) => setShareLabel(e.target.value)}
            sx={{ flex: 1, minWidth: 200 }}
          />
          <Button
            variant="contained"
            disabled={!shareLabel.trim()}
            onClick={createShare}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Create Link (7 days)
          </Button>
        </Stack>
        <VerifyNote>
          Share links expire after 7 days by default and can be revoked at any time. Only the
          sections you enabled in your portfolio will be visible to recipients.
        </VerifyNote>
      </SectionCard>

      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}

      <SectionCard title={`Active Share Links (${activeShares.length})`}>
        {data.portfolio.shareLinks.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No share links created yet.
          </Typography>
        ) : (
          <List disablePadding>
            {data.portfolio.shareLinks.map((link) => {
              const valid = isShareValid(link);
              const url = shareUrl(link.id);
              return (
                <ListItem
                  key={link.id}
                  disableGutters
                  divider
                  sx={{ alignItems: "flex-start", flexWrap: "wrap" }}
                  secondaryAction={
                    <Stack direction="row" spacing={0.5} sx={{ position: "absolute", right: 0, top: 8 }}>
                      {valid && (
                        <>
                          <Tooltip title="Copy link">
                            <IconButton
                              size="small"
                              onClick={() => copyLink(link.id)}
                              disabled={copiedId === link.id}
                            >
                              {copiedId === link.id ? <CheckCircle fontSize="small" /> : <ContentCopy fontSize="small" />}
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Open preview">
                            <IconButton
                              size="small"
                              component="a"
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <OpenInNew fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                      {!link.revoked && (
                        <Tooltip title="Revoke">
                          <IconButton
                            size="small"
                            onClick={() => revokeShare(link.id)}
                          >
                            <LinkOff fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                  }
                >
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", pr: 12 }}>
                        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{link.label}</Typography>
                        <Chip
                          size="small"
                          label={
                            link.revoked
                              ? "Revoked"
                              : valid
                                ? "Active"
                                : "Expired"
                          }
                          color={link.revoked || !valid ? "default" : "success"}
                          variant="outlined"
                        />
                        {copiedId === link.id && (
                          <Chip size="small" label="Copied" color="primary" variant="outlined" />
                        )}
                      </Stack>
                    }
                    secondary={
                      <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                        <Typography
                          component="span"
                          variant="caption"
                          sx={{ fontFamily: "monospace", wordBreak: "break-all" }}
                        >
                          {valid ? url : `${url} (inactive)`}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          Expires {new Date(link.expiresAt).toLocaleString()} · created {new Date(link.createdAt).toLocaleDateString()}
                        </Typography>
                      </Box>
                    }
                  />
                </ListItem>
              );
            })}
          </List>
        )}
      </SectionCard>

      <VerifyNote>
        Share links are view-only and display only the portfolio sections you have enabled.
        Recipients cannot download private files or access your email, phone, or storage paths.
        You can revoke any link at any time to immediately remove access.
      </VerifyNote>
    </Box>
  );
}
