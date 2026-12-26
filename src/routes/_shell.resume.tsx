import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import AutoAwesome from "@mui/icons-material/AutoAwesome";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import {
  addAiSuggestion,
  createSnapshot,
  hasRole,
  resolveAiSuggestion,
  restoreSnapshot,
  saveWorkingResume,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import { refineResume } from "@/lib/ai/actions";
import type { ResumeRefineResponse } from "@/lib/ai/schemas";
import type { ResumeSection } from "@/lib/types";

export const Route = createFileRoute("/_shell/resume")({
  head: () => ({
    meta: [
      { title: "Resume — EduPort" },
      {
        name: "description",
        content: "Build your resume and snapshot versions you can always return to.",
      },
      { property: "og:title", content: "Resume — EduPort" },
      {
        property: "og:description",
        content: "Build your resume and snapshot versions you can always return to.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResumePage,
});

function ResumePage() {
  const { user: session } = useAuthUser();
  if (!hasRole(session?.roles ?? [], "student")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to Student accounts.
        </Typography>
      </Box>
    );
  }
  return <ResumePageContent />;
}

function ResumePageContent() {
  const data = useEduData();

  const [draft, setDraft] = useState<ResumeSection[]>(data.resumes);
  const [hydrated, setHydrated] = useState(false);
  const [snapLabel, setSnapLabel] = useState("");
  const [saved, setSaved] = useState(false);
  const [refineOpen, setRefineOpen] = useState(false);

  // Initialize editable state only after the signed-in user's rows have loaded,
  // so a blank form can never overwrite hydrated content.
  useEffect(() => {
    if (data.ready && !hydrated) {
      setDraft(data.resumes);
      setHydrated(true);
    }
  }, [data.ready, data.resumes, hydrated]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(data.resumes);

  const save = () => {
    saveWorkingResume(draft);
    setSaved(true);
  };

  const snapshot = () => {
    const sections = dirty ? draft : data.resumes;
    if (dirty) saveWorkingResume(sections);
    createSnapshot(
      snapLabel.trim() || `Version ${data.snapshots.length + 1}`,
      sections,
      data.targetRoles[0]?.title ?? "General",
    );
    setSnapLabel("");
    setSaved(true);
  };

  const exportPdf = (sections: ResumeSection[], label: string) => {
    const w = window.open("", "_blank");
    if (!w) return;
    const doc = w.document;
    doc.title = `Resume - ${label}`;
    const root = doc.createElement("div");
    root.style.cssText =
      "font-family:Georgia,serif;max-width:720px;margin:40px auto;color:#1a1a1a;line-height:1.5";
    sections
      .filter((s) => s.body.trim())
      .forEach((s) => {
        const h = doc.createElement("h2");
        h.textContent = s.title;
        h.style.cssText =
          "font-size:15px;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #999;margin:24px 0 8px";
        const b = doc.createElement("div");
        b.textContent = s.body;
        b.style.cssText = "white-space:pre-wrap;font-size:13px";
        root.append(h, b);
      });
    doc.body.appendChild(root);
    w.focus();
    w.print();
  };

  return (
    <Box>
      <PageHeader
        title="Resume builder"
        subtitle="Draft your resume section by section, then snapshot a version — snapshots never change once saved."
      />

      <SectionCard
        title="Working draft"
        action={
          dirty ? (
            <Chip size="small" label="Unsaved changes" color="warning" variant="outlined" />
          ) : (
            <Chip size="small" label="Saved" variant="outlined" />
          )
        }
      >
        <Stack spacing={2.5}>
          {draft.map((section, i) => (
            <Box key={section.id}>
              <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                {section.title}
              </Typography>
              <TextField
                fullWidth
                multiline
                minRows={section.type === "summary" ? 3 : 2}
                value={section.body}
                onChange={(e) =>
                  setDraft(draft.map((s, j) => (j === i ? { ...s, body: e.target.value } : s)))
                }
                placeholder={`Write your ${section.title.toLowerCase()}…`}
              />
            </Box>
          ))}
          <Stack direction="row" spacing={1.5}>
            <Button
              variant="contained"
              onClick={save}
              disabled={!dirty}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Save draft
            </Button>
            <Button
              variant="outlined"
              onClick={() => exportPdf(draft, "Working draft")}
              sx={{ textTransform: "none" }}
            >
              Export PDF
            </Button>
            <Button
              variant="outlined"
              startIcon={<AutoAwesome />}
              onClick={() => setRefineOpen(true)}
              disabled={!draft.some((section) => section.body.trim())}
              sx={{ textTransform: "none" }}
            >
              Refine with AI
            </Button>
            {dirty ? (
              <Button onClick={() => setDraft(data.resumes)} sx={{ textTransform: "none" }}>
                Discard changes
              </Button>
            ) : null}
          </Stack>
          {saved && !dirty ? (
            <Typography variant="caption" color="success.main">
              Draft up to date.
            </Typography>
          ) : null}
        </Stack>
      </SectionCard>

      <SectionCard title="New snapshot" sx={{ mt: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <TextField
            label="Label (e.g. Frontend application v1)"
            value={snapLabel}
            onChange={(e) => setSnapLabel(e.target.value)}
            sx={{ flex: 1 }}
          />
          <Button
            variant="contained"
            onClick={snapshot}
            sx={{ textTransform: "none", fontWeight: 600, alignSelf: { sm: "center" } }}
          >
            Snapshot current draft
          </Button>
        </Stack>
        <VerifyNote>
          Snapshots are immutable — reopening one never edits it. Export opens a print-ready page in
          a new tab; choose “Save as PDF” in the print dialog to keep a copy.
        </VerifyNote>
      </SectionCard>

      <SectionCard title={`Snapshots (${data.snapshots.length})`} sx={{ mt: 2.5 }}>
        {data.snapshots.length === 0 ? (
          <EmptyState
            title="No snapshots yet"
            body="Snapshot a version before each application so you know exactly what was sent."
          />
        ) : (
          <List disablePadding>
            {data.snapshots.map((snap) => (
              <ListItem
                key={snap.id}
                disableGutters
                divider
                secondaryAction={
                  <Stack direction="row" spacing={1}>
                    <Button
                      size="small"
                      onClick={() => exportPdf(snap.sections, snap.label)}
                      sx={{ textTransform: "none", minWidth: 0 }}
                    >
                      PDF
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        restoreSnapshot(snap.id);
                        setDraft(JSON.parse(JSON.stringify(snap.sections)) as ResumeSection[]);
                        setSaved(false);
                      }}
                      sx={{ textTransform: "none", minWidth: 0 }}
                    >
                      Restore into draft
                    </Button>
                  </Stack>
                }
              >
                <ListItemText
                  primary={
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "center", flexWrap: "wrap" }}
                    >
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{snap.label}</Typography>
                      <Chip size="small" label={snap.targetRole} variant="outlined" />
                    </Stack>
                  }
                  secondary={`Created ${new Date(snap.createdAt).toLocaleString()} · read-only copy kept forever`}
                />
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>

      <RefineResumeDialog
        open={refineOpen}
        onClose={() => setRefineOpen(false)}
        draft={draft}
        targetRole={data.targetRoles[0]?.title ?? ""}
        onApply={(revisions) => {
          setDraft((current) =>
            current.map((section) => {
              const revision = revisions.find((item) => item.sectionId === section.id);
              return revision ? { ...section, body: revision.revised } : section;
            }),
          );
          setSaved(false);
        }}
      />
    </Box>
  );
}

function RefineResumeDialog({
  open,
  onClose,
  draft,
  targetRole,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  draft: ResumeSection[];
  targetRole: string;
  onApply: (revisions: ResumeRefineResponse["revisions"]) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState<ResumeRefineResponse | null>(null);

  const run = async () => {
    const sections = draft.filter((section) => section.body.trim()).slice(0, 6);
    if (!sections.length) {
      setError("Write at least one section before asking AI to refine it.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await refineResume({
        data: {
          sections: sections.map((section) => ({
            id: section.id,
            type: section.type,
            title: section.title,
            body: section.body,
          })),
          ...(targetRole ? { targetRole } : {}),
          ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
        },
      });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI request failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const approve = () => {
    if (!result) return;
    const suggestionId = addAiSuggestion({
      kind: "resume-bullet",
      draft: result.summary,
      contextNote: result.revisions.map((revision) => revision.rationale).join(" "),
      payload: result,
    });
    onApply(result.revisions);
    resolveAiSuggestion(suggestionId, "approved");
    setResult(null);
    setInstruction("");
    onClose();
  };

  const close = () => {
    if (loading) return;
    setResult(null);
    setError(null);
    setInstruction("");
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="md">
      <DialogTitle>Refine your resume with AI</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity="info" variant="outlined">
            AI proposes revised wording only. Snapshots are never touched, and nothing is saved
            until you approve and then press “Save draft”.
          </Alert>
          <TextField
            label="Optional instruction (e.g. make the summary shorter)"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 400 } }}
            disabled={loading}
          />
          {loading && (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">
                Drafting suggestions…
              </Typography>
            </Stack>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {result && (
            <Box>
              <Typography variant="body2" sx={{ mb: 2 }}>
                {result.summary}
              </Typography>
              <Stack spacing={2}>
                {result.revisions.map((revision) => {
                  const original = draft.find((section) => section.id === revision.sectionId);
                  return (
                    <Box
                      key={revision.sectionId}
                      sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1, p: 1.5 }}
                    >
                      <Typography
                        variant="caption"
                        color="secondary"
                        sx={{ textTransform: "uppercase", letterSpacing: "0.08em" }}
                      >
                        {original?.title ?? revision.sectionId}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mt: 0.5 }}
                      >
                        Before
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{ whiteSpace: "pre-wrap", color: "text.secondary" }}
                      >
                        {original?.body ?? ""}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mt: 1 }}
                      >
                        After
                      </Typography>
                      <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                        {revision.revised}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mt: 1 }}
                      >
                        {revision.rationale}
                      </Typography>
                    </Box>
                  );
                })}
              </Stack>
              {result.warnings.length > 0 && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  {result.warnings.map((warning, index) => (
                    <Box key={index}>{warning}</Box>
                  ))}
                </Alert>
              )}
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
                Review every change — AI can misstate facts or add claims you did not make.
              </Typography>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} sx={{ textTransform: "none" }} disabled={loading}>
          Cancel
        </Button>
        {!result ? (
          <Button
            onClick={() => void run()}
            variant="contained"
            disabled={loading}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            {loading ? "Working…" : "Ask AI"}
          </Button>
        ) : (
          <Button
            onClick={approve}
            variant="contained"
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Approve revisions
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
