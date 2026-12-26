import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import LinearProgress from "@mui/material/LinearProgress";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import {
  FileText,
  Image as ImageIcon,
  Upload,
  Eye,
  Pencil,
  Trash2,
  ShieldCheck,
} from "lucide-react";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import {
  hasRole,
  uploadCertificateFile,
  updateCertificate,
  removeCertificate,
  getCertificateSignedUrl,
  useAuthUser,
  useEduData,
  updateLastActivity,
  recordStudentActivity,
} from "@/lib/store";
import { validateMediaFile } from "@/lib/media";
import { formatBytes } from "@/lib/evidence";
import type { CertificateRecord } from "@/lib/types";

export const Route = createFileRoute("/_shell/certificates")({
  head: () => ({
    meta: [
      { title: "Certificates — EduPort" },
      {
        name: "description",
        content: "Upload, preview, and manage your certificates in a secure gallery.",
      },
    ],
  }),
  component: CertificatesPage,
});

function CertificatesPage() {
  const { user: session } = useAuthUser();
  if (!hasRole(session?.roles ?? [], "student")) {
    return (
      <Box sx={{ py: 6, textAlign: "center" }}>
        <Typography color="text.secondary">Access restricted to Student accounts.</Typography>
      </Box>
    );
  }
  return <CertificatesPageContent />;
}

function CertificatesPageContent() {
  const data = useEduData();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CertificateRecord | null>(null);
  const [name, setName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [credentialId, setCredentialId] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [visibleInPortfolio, setVisibleInPortfolio] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [fileMime, setFileMime] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<CertificateRecord | null>(null);
  const [previewSignedUrl, setPreviewSignedUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const resetForm = () => {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setEditing(null);
    setName("");
    setIssuer("");
    setCredentialId("");
    setIssueDate("");
    setExpiryDate("");
    setDescription("");
    setTags("");
    setVisibleInPortfolio(false);
    setFile(null);
    setLocalPreviewUrl(null);
    setFileMime(null);
    setError(null);
  };

  const handleSelectFile = async (chosen: File | null) => {
    if (!chosen) return;
    setError(null);
    const validation = await validateMediaFile(chosen, "certificate");
    if (!validation.ok) {
      setFile(null);
      setLocalPreviewUrl(null);
      setError(validation.reason ?? "Unsupported file.");
      return;
    }
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setFile(chosen);
    setFileMime(validation.mimeType ?? chosen.type);
    setLocalPreviewUrl(URL.createObjectURL(chosen));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !issuer.trim()) {
      setError("Certificate title and issuing organization are required.");
      return;
    }
    if (!editing && !file) {
      setError("Please select a JPEG, PNG, WebP, or PDF certificate file.");
      return;
    }

    setUploading(true);
    try {
      if (editing) {
        updateCertificate(editing.id, {
          name: name.trim(),
          issuer: issuer.trim(),
          credentialId: credentialId.trim(),
          issueDate: issueDate || null,
          expiryDate: expiryDate || null,
          description: description.trim(),
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          visibleInPortfolio,
        });
        setSuccess("Certificate details updated.");
        setFormOpen(false);
        resetForm();
        return;
      }

      if (!file) return;
      const result = await uploadCertificateFile(file, {
        name: name.trim(),
        issuer: issuer.trim(),
        credentialId: credentialId.trim(),
        issueDate: issueDate || null,
        expiryDate: expiryDate || null,
        description: description.trim(),
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        visibleInPortfolio,
      });

      if (result.ok) {
        setSuccess("Certificate uploaded securely.");
        setFormOpen(false);
        resetForm();
        updateLastActivity();
        recordStudentActivity("certificate_add");
      } else {
        setError(result.error);
      }
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (cert: CertificateRecord) => {
    resetForm();
    setEditing(cert);
    setName(cert.name);
    setIssuer(cert.issuer);
    setCredentialId(cert.credentialId);
    setIssueDate(cert.issueDate ?? "");
    setExpiryDate(cert.expiryDate ?? "");
    setDescription(cert.description);
    setTags(cert.tags.join(", "));
    setVisibleInPortfolio(cert.visibleInPortfolio);
    setFormOpen(true);
  };

  const openPreview = async (cert: CertificateRecord) => {
    setPreviewItem(cert);
    setPreviewSignedUrl(null);
    if (!cert.storagePath) return;
    setPreviewLoading(true);
    try {
      const url = await getCertificateSignedUrl(cert.storagePath, 300);
      setPreviewSignedUrl(url);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Remove this certificate from your gallery?")) return;
    removeCertificate(id);
    setSuccess("Certificate removed.");
  };

  return (
    <Box>
      <PageHeader
        title="Certifications & credentials"
        subtitle="Upload JPEG, PNG, WebP, or PDF certificates up to 10 MB with private signed previews."
        action={
          <Button
            variant="contained"
            startIcon={<Upload size={16} />}
            onClick={() => {
              resetForm();
              setFormOpen(true);
            }}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Upload certificate
          </Button>
        }
      />

      {error && !formOpen ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {success ? (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      ) : null}

      <SectionCard title={`Certificate gallery (${data.certificates.length})`}>
        {data.certificates.length === 0 ? (
          <EmptyState
            title="No certificates uploaded yet"
            body="Upload supporting PDF or image certificates for your portfolio and institutional verification."
          />
        ) : (
          <Grid container spacing={2}>
            {data.certificates.map((cert) => {
              const isPdf = cert.mimeType === "application/pdf";
              return (
                <Grid key={cert.id} size={{ xs: 12, sm: 6, md: 4 }}>
                  <Card variant="outlined" sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
                    <Box
                      sx={{
                        height: 120,
                        bgcolor: "background.default",
                        borderBottom: "1px solid",
                        borderColor: "divider",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 1,
                        color: "text.secondary",
                      }}
                    >
                      {isPdf ? <FileText size={32} /> : <ImageIcon size={32} />}
                      <Typography variant="caption">
                        {isPdf ? "PDF Document" : "Image File"}
                      </Typography>
                    </Box>
                    <CardContent sx={{ flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                        {cert.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {cert.issuer}
                      </Typography>
                      <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.5 }}>
                        <Chip
                          size="small"
                          label={cert.verificationStatus}
                          color={
                            cert.verificationStatus === "verified"
                              ? "success"
                              : cert.verificationStatus === "pending"
                                ? "warning"
                                : "default"
                          }
                          variant="outlined"
                        />
                        {cert.visibleInPortfolio ? (
                          <Chip size="small" label="In portfolio" color="primary" variant="outlined" />
                        ) : null}
                      </Stack>
                      {cert.issueDate ? (
                        <Typography variant="caption" color="text.secondary">
                          Issued: {cert.issueDate}
                          {cert.expiryDate ? ` · Expires: ${cert.expiryDate}` : ""}
                        </Typography>
                      ) : null}
                      <Stack direction="row" spacing={0.5} sx={{ mt: "auto", pt: 1 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<Eye size={14} />}
                          onClick={() => void openPreview(cert)}
                          sx={{ textTransform: "none" }}
                        >
                          Preview
                        </Button>
                        <IconButton size="small" aria-label="Edit metadata" onClick={() => openEdit(cert)}>
                          <Pencil size={15} />
                        </IconButton>
                        <IconButton
                          size="small"
                          color="error"
                          aria-label="Delete certificate"
                          onClick={() => handleDelete(cert.id)}
                        >
                          <Trash2 size={15} />
                        </IconButton>
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        )}
        <VerifyNote>
          Uploaded files are stored privately and accessed only via short-lived signed URLs. File
          uploads do not imply external issuer authentication.
        </VerifyNote>
      </SectionCard>

      {/* Upload / Edit Dialog */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle>{editing ? "Edit certificate details" : "Upload certificate"}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              {error ? <Alert severity="error">{error}</Alert> : null}

              {!editing ? (
                <Box
                  sx={{
                    p: 2,
                    border: "1px dashed",
                    borderColor: "divider",
                    borderRadius: 2,
                    bgcolor: "background.default",
                  }}
                >
                  <Button
                    component="label"
                    variant="outlined"
                    startIcon={<Upload size={16} />}
                    sx={{ textTransform: "none", fontWeight: 600 }}
                  >
                    Choose JPEG, PNG, WebP, or PDF (max 10 MB)
                    <input
                      type="file"
                      hidden
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        void handleSelectFile(f);
                        e.target.value = "";
                      }}
                    />
                  </Button>
                  {file ? (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        {file.name} · {fileMime} · {formatBytes(file.size)}
                      </Typography>
                      {localPreviewUrl && fileMime === "application/pdf" ? (
                        <Box
                          component="iframe"
                          src={localPreviewUrl}
                          title="PDF Preview"
                          sx={{ width: "100%", height: 220, border: 0, mt: 1, borderRadius: 1 }}
                        />
                      ) : localPreviewUrl ? (
                        <Box
                          component="img"
                          src={localPreviewUrl}
                          alt="Certificate preview"
                          sx={{ maxWidth: "100%", maxHeight: 200, mt: 1, borderRadius: 1, objectFit: "contain" }}
                        />
                      ) : null}
                    </Box>
                  ) : null}
                </Box>
              ) : null}

              <TextField
                label="Certificate title"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <TextField
                label="Issuing organization"
                required
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
              />
              <TextField
                label="Credential ID (optional)"
                value={credentialId}
                onChange={(e) => setCredentialId(e.target.value)}
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  label="Issue date"
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField
                  label="Expiry date (optional)"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Stack>
              <TextField
                label="Associated skills / tags (comma-separated)"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
              <TextField
                label="Description / notes"
                multiline
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={visibleInPortfolio}
                    onChange={(e) => setVisibleInPortfolio(e.target.checked)}
                  />
                }
                label="Allow in shared portfolio"
              />
              {uploading ? <LinearProgress /> : null}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFormOpen(false)} sx={{ textTransform: "none" }}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={uploading} sx={{ textTransform: "none" }}>
              {uploading ? "Saving…" : editing ? "Save changes" : "Save certificate"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Signed Private Preview Dialog */}
      <Dialog
        open={Boolean(previewItem)}
        onClose={() => {
          setPreviewItem(null);
          setPreviewSignedUrl(null);
        }}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <ShieldCheck size={18} />
            <span>{previewItem?.name}</span>
          </Stack>
        </DialogTitle>
        <DialogContent>
          {previewLoading ? <LinearProgress sx={{ my: 2 }} /> : null}
          {previewSignedUrl ? (
            previewItem?.mimeType === "application/pdf" ? (
              <Box
                component="iframe"
                src={previewSignedUrl}
                title={previewItem.name}
                sx={{ width: "100%", height: 500, border: 0 }}
              />
            ) : (
              <Box
                component="img"
                src={previewSignedUrl}
                alt={previewItem?.name ?? "Certificate"}
                sx={{ maxWidth: "100%", maxHeight: 520, display: "block", mx: "auto" }}
              />
            )
          ) : !previewLoading ? (
            <Alert severity="info">
              No private file preview available (you may be offline or the file has not been uploaded).
            </Alert>
          ) : null}
          {previewItem ? (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Issuer: {previewItem.issuer}
                {previewItem.credentialId ? ` · ID: ${previewItem.credentialId}` : ""}
              </Typography>
              {previewItem.description ? (
                <Typography variant="body2" sx={{ mt: 0.75 }}>
                  {previewItem.description}
                </Typography>
              ) : null}
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setPreviewItem(null);
              setPreviewSignedUrl(null);
            }}
            sx={{ textTransform: "none" }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
