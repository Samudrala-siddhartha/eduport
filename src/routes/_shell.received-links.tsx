import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import IconButton from "@mui/material/IconButton";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import OpenInNewOutlined from "@mui/icons-material/OpenInNewOutlined";

import { PageHeader, SectionCard, EmptyState } from "@/features/ui";
import { hasRole, useAuthUser } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import { isValidShareToken, sharedPortfolioSchema } from "@/lib/share";

export const Route = createFileRoute("/_shell/received-links")({
  head: () => ({
    meta: [
      { title: "Received Portfolio Links — EduPort" },
      {
        name: "description",
        content: "Validate, preview, organize, and track student portfolio links shared with you.",
      },
    ],
  }),
  component: ReceivedLinksPage,
});

interface ReceivedLinkRow {
  id: string;
  share_token: string;
  candidate_name: string;
  portfolio_title: string;
  internal_notes: string;
  created_at: string;
}

const sb = () =>
  supabase as unknown as {
    from: (table: string) => any;
  };

function extractToken(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/p\/([0-9a-f]{64})/i);
  if (match?.[1]) return match[1].toLowerCase();
  return trimmed.toLowerCase();
}

function ReceivedLinksPage() {
  const { user: session } = useAuthUser();
  const roles = session?.roles ?? [];
  const allowed = hasRole(roles, "hod") || hasRole(roles, "hr") || hasRole(roles, "admin");
  const primaryRole = hasRole(roles, "admin") ? "admin" : hasRole(roles, "hod") ? "hod" : "hr";

  const [links, setLinks] = useState<ReceivedLinkRow[]>([]);
  const [linkInput, setLinkInput] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadLinks = useCallback(async () => {
    if (!allowed || !session?.id) return;
    const { data, error: err } = await sb()
      .from("received_portfolio_links")
      .select("*")
      .eq("recipient_id", session.id)
      .order("created_at", { ascending: false });
    if (!err && data) setLinks(data);
  }, [allowed, session?.id]);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  if (!allowed) {
    return (
      <Box>
        <PageHeader title="Received portfolio links" />
        <Alert severity="info">
          This inbox is available only to approved HOD, HR / Recruiter, and Administrator accounts.
        </Alert>
      </Box>
    );
  }

  const handleSave = async () => {
    setError(null);
    setNotice(null);
    const token = extractToken(linkInput);
    if (!isValidShareToken(token)) {
      setError("Paste a valid EduPort portfolio URL (/p/...) or 64-character share token.");
      return;
    }

    setBusy(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc("get_shared_portfolio", {
        _share_token: token,
      });
      if (rpcErr || !data) {
        setError("This portfolio link has expired or been revoked.");
        return;
      }
      const parsed = sharedPortfolioSchema.safeParse(data);
      if (!parsed.success) {
        setError("This portfolio link has expired or been revoked.");
        return;
      }

      const { error: insErr } = await sb().from("received_portfolio_links").upsert(
        {
          recipient_id: session?.id,
          recipient_role: primaryRole,
          share_token: token,
          candidate_name: parsed.data.fullName,
          portfolio_title: parsed.data.title,
          internal_notes: notes.trim(),
        },
        { onConflict: "recipient_id,share_token" },
      );

      if (insErr) {
        setError(insErr.message);
        return;
      }

      setNotice(`Saved portfolio for ${parsed.data.fullName}.`);
      setLinkInput("");
      setNotes("");
      await loadLinks();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    await sb().from("received_portfolio_links").delete().eq("id", id);
    await loadLinks();
  };

  return (
    <Box>
      <PageHeader
        title="Received portfolio links"
        subtitle="Save and organize read-only student portfolio links shared with you. Received links never grant private account access."
      />

      {error ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      ) : null}

      <SectionCard title="Add a shared portfolio link" sx={{ mb: 2.5 }}>
        <Stack spacing={1.5}>
          <TextField
            label="Portfolio URL or 64-character share token"
            placeholder="https://your-domain/p/..."
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
          />
          <TextField
            label="Private internal notes (visible only to you)"
            multiline
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Box>
            <Button
              variant="contained"
              disabled={busy || !linkInput.trim()}
              onClick={() => void handleSave()}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              {busy ? "Validating…" : "Validate & save"}
            </Button>
          </Box>
        </Stack>
      </SectionCard>

      <SectionCard title={`Saved links (${links.length})`}>
        {links.length === 0 ? (
          <EmptyState
            title="Inbox is empty"
            body="Paste a student's shared portfolio link above to verify validity and save it here."
          />
        ) : (
          <List disablePadding>
            {links.map((item) => (
              <ListItem
                key={item.id}
                disableGutters
                divider
                secondaryAction={
                  <Stack direction="row" spacing={0.5}>
                    <IconButton
                      component="a"
                      href={`/p/${item.share_token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open portfolio"
                    >
                      <OpenInNewOutlined fontSize="small" />
                    </IconButton>
                    <IconButton
                      aria-label="Remove saved link"
                      onClick={() => void handleDelete(item.id)}
                    >
                      <DeleteOutline fontSize="small" />
                    </IconButton>
                  </Stack>
                }
              >
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
                        {item.candidate_name || "Shared candidate"}
                      </Typography>
                      <Chip size="small" label={item.portfolio_title || "Portfolio"} variant="outlined" />
                    </Stack>
                  }
                  secondary={
                    item.internal_notes || `Saved ${new Date(item.created_at).toLocaleDateString()}`
                  }
                />
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>
    </Box>
  );
}
