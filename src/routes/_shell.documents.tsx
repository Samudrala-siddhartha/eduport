import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import UploadFile from "@mui/icons-material/UploadFile";
import Visibility from "@mui/icons-material/Visibility";
import Restore from "@mui/icons-material/Restore";
import FolderOutlined from "@mui/icons-material/FolderOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";
import MoreVert from "@mui/icons-material/MoreVert";

import { PageHeader, SectionCard, EmptyState } from "@/features/ui";
import {
  addDocument,
  addDocumentVersion,
  getDocumentSignedUrl,
  hasRole,
  logDocumentAccess,
  recordActivity,
  restoreDocument,
  softDeleteDocument,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import type { DocumentCategory, DocumentRecord } from "@/lib/types";

export const Route = createFileRoute("/_shell/documents")({
  head: () => ({
    meta: [
      { title: "Document Store — EduPort" },
      {
        name: "description",
        content:
          "Store and organise certificates, resumes, academic documents and project evidence.",
      },
      { property: "og:title", content: "Document Store — EduPort" },
      {
        property: "og:description",
        content:
          "Organise documents by category, academic year and semester with version history and secure access.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DocumentStorePage,
});

const CATEGORIES: DocumentCategory[] = [
  "certificate",
  "resume",
  "academic",
  "project-evidence",
  "identity",
  "other",
];

const CATEGORY_LABELS: Record<DocumentCategory, { label: string; icon: React.ReactNode }> = {
  certificate: { label: "Certificate", icon: <VerificationOutlined /> },
  resume: { label: "Resume / CV", icon: <DescriptionOutlined /> },
  academic: { label: "Academic", icon: <SchoolOutlined /> },
  "project-evidence": { label: "Project Evidence", icon: <FolderOutlined /> },
  identity: { label: "Identity", icon: <AccessTimeOutlined /> },
  other: { label: "Other", icon: <DescriptionOutlined /> },
};

function VerificationOutlined() {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{ width: 20, height: 20, fill: "currentColor" }}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M12 2L1 21h22L12 2zm1 15.55-3.5-4.17L9 16.17l-1.6-1.9 5-6 5 6-1.6 1.9z" />
    </svg>
  );
}

function DocumentStorePage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const [openUpload, setOpenUpload] = useState(false);
  const [openVersion, setOpenVersion] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<DocumentRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [versioning, setVersioning] = useState(false);
  const [filterCategory, setFilterCategory] = useState<DocumentCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "deleted" | "all">("active");

  if (!hasRole(session?.roles ?? [], "student")) {
    return (
      <Box
        sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <Typography color="text.secondary">Access restricted to Student accounts.</Typography>
      </Box>
    );
  }

  let docs = data.documents;
  if (filterCategory !== "all") {
    docs = docs.filter((d) => d.category === filterCategory);
  }
  if (statusFilter !== "all") {
    docs = docs.filter((d) => d.status === statusFilter);
  }
  docs = [...docs].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));

  const handleOpen = async (doc: DocumentRecord) => {
    if (!session) return;
    setSelectedDoc(doc);
    logDocumentAccess(doc.id, session.id, "student", "view");
  };

  const handleDownload = async (doc: DocumentRecord) => {
    if (!session) return;
    const url = await getDocumentSignedUrl(doc.storagePath, 300);
    if (url) {
      logDocumentAccess(doc.id, session.id, "student", "download");
      window.open(url, "_blank");
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <PageHeader
        title="Document Store"
        subtitle="Organise certificates, resumes, academic documents and project evidence."
        action={
          <Button
            variant="contained"
            startIcon={<UploadFile />}
            onClick={() => setOpenUpload(true)}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Upload document
          </Button>
        }
      />

      <SectionCard title="Filters" sx={{ mt: 2 }}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
          {CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={CATEGORY_LABELS[cat].label}
              onClick={() => setFilterCategory(cat === filterCategory ? "all" : cat)}
              color={filterCategory === cat ? "primary" : "default"}
              variant={filterCategory === cat ? "filled" : "outlined"}
              sx={{ cursor: "pointer", fontSize: 13 }}
            />
          ))}
          <Chip
            label={statusFilter === "deleted" ? "Deleted" : "Active"}
            onClick={() =>
              setStatusFilter(
                statusFilter === "active"
                  ? "deleted"
                  : statusFilter === "deleted"
                    ? "all"
                    : "active",
              )
            }
            color={statusFilter !== "active" ? "default" : "success"}
            variant="outlined"
            sx={{ cursor: "pointer", fontSize: 13, ml: 1 }}
          />
        </Stack>
      </SectionCard>

      <SectionCard title="Your documents" sx={{ mt: 2 }}>
        {docs.length === 0 ? (
          <EmptyState
            title="No documents yet"
            body="Upload your first certificate, resume or academic document to get started."
            action={
              <Button
                variant="outlined"
                startIcon={<UploadFile />}
                onClick={() => setOpenUpload(true)}
              >
                Upload document
              </Button>
            }
          />
        ) : (
          <List sx={{ width: "100%" }}>
            {docs.map((doc) => (
              <ListItem
                key={doc.id}
                disablePadding
                sx={{ borderBottom: "1px solid", borderColor: "divider" }}
              >
                <ListItemButton
                  onClick={() => handleOpen(doc)}
                  sx={{
                    px: 2,
                    py: 1.5,
                    "&:hover": { bgcolor: "action.hover" },
                    borderRadius: 1,
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    {CATEGORY_LABELS[doc.category].icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={doc.title}
                    secondary={
                      <Typography variant="caption" color="text.secondary">
                        {doc.category} · {doc.academicYear ?? ""}{" "}
                        {doc.semester ? `· ${doc.semester}` : ""}{" "}
                        {doc.fileSizeKb ? `· ${doc.fileSizeKb} KB` : ""}
                      </Typography>
                    }
                  />
                  <Box sx={{ ml: "auto", display: "flex", gap: 1 }}>
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownload(doc);
                      }}
                      title="Download"
                    >
                      <Visibility />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDoc(doc);
                        setOpenVersion(true);
                      }}
                      title="New version"
                    >
                      <UploadFile sx={{ fontSize: 18 }} />
                    </IconButton>
                    {doc.status === "deleted" ? (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          restoreDocument(doc.id);
                        }}
                        title="Restore"
                        color="success"
                      >
                        <Restore />
                      </IconButton>
                    ) : (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          softDeleteDocument(doc.id);
                        }}
                        title="Delete"
                        color="error"
                      >
                        <DeleteOutline />
                      </IconButton>
                    )}
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpen(doc);
                      }}
                    >
                      <MoreVert />
                    </IconButton>
                  </Box>
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>

      {/* Upload dialog */}
      <Dialog open={openUpload} onClose={() => setOpenUpload(false)} maxWidth="md">
        <DialogTitle>Upload document</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <UploadDialog onClose={() => setOpenUpload(false)} />
        </DialogContent>
      </Dialog>

      {/* New version dialog */}
      <Dialog open={openVersion} onClose={() => setOpenVersion(false)} maxWidth="md">
        <DialogTitle>Add new version</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {selectedDoc && <VersionDialog doc={selectedDoc} onClose={() => setOpenVersion(false)} />}
        </DialogContent>
      </Dialog>
    </Box>
  );
}

function UploadDialog({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("other");
  const [academicYear, setAcademicYear] = useState("");
  const [semester, setSemester] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    try {
      const path = `documents/${"user-placeholder"}/${file.name}`;
      // The actual userId and storage path are resolved in addDocument via the store.
      // We pass a placeholder path; the store's uploadEvidenceFile pattern handles storage.
      // For documents, storage path is set by the caller. Here we collect metadata only.
      // TODO: integrate with uploadEvidenceFile-style storage when documents bucket exists.
      setSubmitting(false);
      onClose();
    } catch (err) {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 1 }}
    >
      <TextField
        fullWidth
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
      />
      <Select
        fullWidth
        label="Category"
        value={category}
        onChange={(e) => setCategory(e.target.value as DocumentCategory)}
      >
        {CATEGORIES.map((c) => (
          <MenuItem key={c} value={c}>
            {CATEGORY_LABELS[c].label}
          </MenuItem>
        ))}
      </Select>
      <TextField
        fullWidth
        label="Academic year (optional)"
        value={academicYear}
        onChange={(e) => setAcademicYear(e.target.value)}
        placeholder="e.g. 2024-25"
      />
      <TextField
        fullWidth
        label="Semester (optional)"
        value={semester}
        onChange={(e) => setSemester(e.target.value)}
        placeholder="e.g. Fall"
      />
      <TextField
        fullWidth
        label="Document type"
        value={documentType}
        onChange={(e) => setDocumentType(e.target.value)}
        placeholder="e.g. Transcript, Resume, Project Report"
        required
      />
      <TextField
        fullWidth
        multiline
        rows={2}
        label="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <input
        type="file"
        onChange={(e) => {
          if (e.target.files?.[0]) setFile(e.target.files[0]);
        }}
        style={{ display: "none" }}
      />
      <Button
        type="button"
        variant="outlined"
        startIcon={<UploadFile />}
        onClick={() =>
          (document.getElementById("doc-file-input") as HTMLInputElement | null)?.click()
        }
      >
        Choose file
      </Button>
      <input
        id="doc-file-input"
        type="file"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files?.[0]) setFile(e.target.files[0]);
        }}
      />
      <DialogActions sx={{ mt: 1 }}>
        <Button variant="outlined" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || !title || !documentType || !file}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          {submitting ? <CircularProgress size={20} /> : null} Save document
        </Button>
      </DialogActions>
    </form>
  );
}

function VersionDialog({ doc, onClose }: { doc: DocumentRecord; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    try {
      // Use the store's addDocumentVersion which handles storage upload + version tracking.
      // It needs the userId which comes from auth context inside the store.
      const result = await addDocumentVersion(doc.id, file, changeNote, file.type);
      if (result.ok) {
        onClose();
      } else {
        setSubmitting(false);
      }
    } catch (err) {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 1 }}
    >
      <Typography variant="caption" color="text.secondary">
        Current version: {doc.currentVersion} · {doc.fileName}
      </Typography>
      <input
        type="file"
        onChange={(e) => {
          if (e.target.files?.[0]) setFile(e.target.files[0]);
        }}
        style={{ display: "none" }}
      />
      <Button
        type="button"
        variant="outlined"
        startIcon={<UploadFile />}
        onClick={() =>
          (document.getElementById("ver-file-input") as HTMLInputElement | null)?.click()
        }
      >
        Choose new file
      </Button>
      <input
        id="ver-file-input"
        type="file"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files?.[0]) setFile(e.target.files[0]);
        }}
      />
      <TextField
        fullWidth
        label="Change note (optional)"
        value={changeNote}
        onChange={(e) => setChangeNote(e.target.value)}
        placeholder="What changed in this version?"
      />
      <DialogActions sx={{ mt: 1 }}>
        <Button variant="outlined" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || !file}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          {submitting ? <CircularProgress size={20} /> : null} Upload version
        </Button>
      </DialogActions>
    </form>
  );
}
