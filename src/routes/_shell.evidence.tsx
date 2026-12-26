import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import LinearProgress from "@mui/material/LinearProgress";
import Alert from "@mui/material/Alert";
import Tooltip from "@mui/material/Tooltip";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import UploadFile from "@mui/icons-material/UploadFile";
import Visibility from "@mui/icons-material/Visibility";
import InsertDriveFile from "@mui/icons-material/InsertDriveFile";
import ImageIcon from "@mui/icons-material/Image";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import {
  addEvidence,
  getEvidenceSignedUrl,
  hasRole,
  removeEvidence,
  uploadEvidenceFile,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import { formatBytes, MAX_EVIDENCE_BYTES } from "@/lib/evidence";
import type { EvidenceItem } from "@/lib/types";

export const Route = createFileRoute("/_shell/evidence")({
  head: () => ({
    meta: [
      { title: "Evidence vault — EduPort" },
      {
        name: "description",
        content: "Store proof of your work privately — projects, certificates, documents.",
      },
      { property: "og:title", content: "Evidence vault — EduPort" },
      {
        property: "og:description",
        content: "Store proof of your work privately — projects, certificates, documents.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EvidencePage,
});

const KINDS: EvidenceItem["kind"][] = [
  "project",
  "certificate",
  "assignment",
  "link",
  "image",
  "document",
];

function EvidencePage() {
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
  return <EvidencePageContent />;
}

function EvidencePageContent() {
  const data = useEduData();

  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<EvidenceItem["kind"]>("project");
  const [description, setDescription] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [tags, setTags] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [visible, setVisible] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = () => {
    setTitle("");
    setDescription("");
    setExternalUrl("");
    setTags("");
    setFile(null);
    setVisible(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const add = async () => {
    setError(null);
    setNotice(null);
    if (!title.trim()) {
      setError("Give the item a title.");
      return;
    }

    const meta = {
      title: title.trim(),
      kind,
      description: description.trim(),
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      ...(externalUrl.trim() ? { externalUrl: externalUrl.trim() } : {}),
      visibleInPortfolio: visible,
    };

    if (!file) {
      addEvidence(meta);
      reset();
      setNotice("Item added to your private vault.");
      return;
    }

    setUploading(true);
    const result = await uploadEvidenceFile(file, meta);
    setUploading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    reset();
    setNotice("File uploaded to private storage and added to your vault.");
  };

  const pickFile = (candidate: File | null | undefined) => {
    setError(null);
    if (!candidate) return;
    if (candidate.size > MAX_EVIDENCE_BYTES) {
      setError("File is larger than the 10 MB limit.");
      return;
    }
    setFile(candidate);
  };

  return (
    <Box>
      <PageHeader
        title="Evidence vault"
        subtitle="Private storage for proof of your work. Files are uploaded to a private bucket and opened with short-lived links."
      />

      <SectionCard title="Add an item">
        <Stack spacing={2}>
          <TextField
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              select
              label="Type"
              value={kind}
              onChange={(e) => setKind(e.target.value as EvidenceItem["kind"])}
              sx={{ flex: 1 }}
            >
              {KINDS.map((k) => (
                <MenuItem key={k} value={k}>
                  {k}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Tags (comma-separated)"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              sx={{ flex: 1 }}
            />
          </Stack>
          <TextField
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            multiline
            minRows={2}
          />

          <Box
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
            sx={{
              border: "1px dashed",
              borderColor: dragging ? "primary.main" : "divider",
              borderRadius: 2,
              p: 2.5,
              textAlign: "center",
              bgcolor: dragging ? "action.hover" : "transparent",
              transition: "border-color 120ms ease, background-color 120ms ease",
            }}
          >
            <input
              ref={inputRef}
              type="file"
              hidden
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx,.txt,.md"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            <UploadFile color="primary" />
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              Drag a file here, or{" "}
              <Button
                size="small"
                onClick={() => inputRef.current?.click()}
                sx={{ textTransform: "none", minWidth: 0 }}
              >
                choose a file
              </Button>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              PDF, PNG, JPG, WebP, DOCX, PPTX, XLSX, TXT or MD · up to 10 MB
            </Typography>
            {file && (
              <Chip
                sx={{ mt: 1.5 }}
                icon={<InsertDriveFile />}
                label={`${file.name} · ${formatBytes(file.size)}`}
                onDelete={() => {
                  setFile(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
              />
            )}
          </Box>

          <TextField
            label="External link (optional)"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            helperText="For proof hosted elsewhere. External links are never shown on the public portfolio."
          />

          <FormControlLabel
            control={<Switch checked={visible} onChange={(e) => setVisible(e.target.checked)} />}
            label="Allow this item's title and description on my public portfolio"
          />

          {uploading && <LinearProgress />}
          {error && <Alert severity="error">{error}</Alert>}
          {notice && <Alert severity="success">{notice}</Alert>}

          <Box>
            <Button
              variant="contained"
              onClick={() => void add()}
              disabled={uploading || !title.trim()}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              {uploading ? "Uploading…" : file ? "Upload to vault" : "Add to vault"}
            </Button>
          </Box>
        </Stack>
        <VerifyNote>
          Files live in a private Supabase Storage bucket scoped to your account. The app never
          creates permanent public URLs; previews use signed links that expire after five minutes.
        </VerifyNote>
      </SectionCard>

      <SectionCard title={`Vault (${data.evidence.length})`} sx={{ mt: 2.5 }}>
        {data.evidence.length === 0 ? (
          <EmptyState
            title="Nothing stored yet"
            body="Add certificates, project write-ups or assignment files as you collect them — they feed your portfolio and resume."
            action={
              <Button
                component={Link}
                to="/_shell/portfolio"
                variant="outlined"
                sx={{ textTransform: "none" }}
              >
                Open portfolio
              </Button>
            }
          />
        ) : (
          <List disablePadding>
            {data.evidence.map((item) => (
              <EvidenceRow key={item.id} item={item} />
            ))}
          </List>
        )}
      </SectionCard>
    </Box>
  );
}

function EvidenceRow({ item }: { item: EvidenceItem }) {
  const [opening, setOpening] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isImage = item.mimeType?.startsWith("image/");

  const openPreview = async () => {
    if (!item.storagePath) return;
    setOpening(true);
    setError(null);
    const url = await getEvidenceSignedUrl(item.storagePath, 300);
    setOpening(false);
    if (!url) {
      setError("Couldn't open this file. Try again.");
      return;
    }
    if (isImage) {
      setPreviewUrl(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <ListItem
      disableGutters
      divider
      sx={{ alignItems: "flex-start" }}
      secondaryAction={
        <Stack direction="row" spacing={0.5}>
          {item.storagePath && (
            <Tooltip title="Open private preview">
              <span>
                <IconButton
                  aria-label={`Preview ${item.title}`}
                  onClick={() => void openPreview()}
                  disabled={opening}
                >
                  <Visibility />
                </IconButton>
              </span>
            </Tooltip>
          )}
          <IconButton
            aria-label={`Remove ${item.title}`}
            onClick={() => void removeEvidence(item.id)}
            edge="end"
          >
            <DeleteOutline />
          </IconButton>
        </Stack>
      }
    >
      <ListItemText
        primary={
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "center", flexWrap: "wrap", pr: 10 }}
          >
            {isImage ? (
              <ImageIcon fontSize="small" color="action" />
            ) : (
              <InsertDriveFile fontSize="small" color="action" />
            )}
            <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{item.title}</Typography>
            <Chip size="small" label={item.kind} variant="outlined" />
            {item.storagePath && (
              <Chip size="small" label="Private file" color="primary" variant="outlined" />
            )}
            {item.visibleInPortfolio && (
              <Chip size="small" label="On portfolio" color="success" variant="outlined" />
            )}
          </Stack>
        }
        secondary={
          <Box component="span" sx={{ display: "block" }}>
            {item.description && (
              <Typography component="span" variant="body2" sx={{ display: "block" }}>
                {item.description}
              </Typography>
            )}
            {(item.fileName || item.sizeBytes) && (
              <Typography
                component="span"
                variant="caption"
                color="text.secondary"
                sx={{ display: "block" }}
              >
                {item.fileName}
                {item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ""}
              </Typography>
            )}
            {item.externalUrl && (
              <Typography
                component="span"
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", wordBreak: "break-all" }}
              >
                {item.externalUrl}
              </Typography>
            )}
            {item.tags.length > 0 && (
              <Stack
                component="span"
                direction="row"
                spacing={0.5}
                sx={{ mt: 0.5, flexWrap: "wrap" }}
              >
                {item.tags.map((tag) => (
                  <Chip key={tag} size="small" label={tag} variant="outlined" />
                ))}
              </Stack>
            )}
            {opening && <LinearProgress sx={{ mt: 1, maxWidth: 200 }} />}
            {error && (
              <Typography
                component="span"
                variant="caption"
                color="error"
                sx={{ display: "block" }}
              >
                {error}
              </Typography>
            )}
            {previewUrl && (
              <Box
                component="img"
                src={previewUrl}
                alt={item.title}
                sx={{
                  mt: 1,
                  maxWidth: "100%",
                  maxHeight: 240,
                  borderRadius: 1,
                  border: "1px solid",
                  borderColor: "divider",
                }}
              />
            )}
          </Box>
        }
        slotProps={{ secondary: { component: "div" } }}
      />
    </ListItem>
  );
}
