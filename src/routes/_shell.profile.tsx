import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Avatar from "@mui/material/Avatar";
import Alert from "@mui/material/Alert";
import LinearProgress from "@mui/material/LinearProgress";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";
import PhotoCameraOutlined from "@mui/icons-material/PhotoCameraOutlined";

import { PageHeader, SectionCard, EmptyState } from "@/features/ui";
import {
  addEducation,
  addExperience,
  removeEducation,
  removeExperience,
  saveProfile,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import {
  avatarStoragePath,
  isOwnerStoragePath,
  PRIVATE_MEDIA_BUCKET,
  validateMediaFile,
} from "@/lib/media";

export const Route = createFileRoute("/_shell/profile")({
  head: () => ({
    meta: [
      { title: "Profile & Background — EduPort" },
      { name: "description", content: "Manage your profile, avatar, education, and experience." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = useAuthUser();
  const data = useEduData();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [college, setCollege] = useState("");
  const [graduationYear, setGraduationYear] = useState("");
  const [phone, setPhone] = useState("");
  const [github, setGithub] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [website, setWebsite] = useState("");
  const [hydrated, setHydrated] = useState(false);

  // Avatar state (private storage in eduport-private-media)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarPath, setAvatarPath] = useState<string>("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Add education inline form
  const [eduInst, setEduInst] = useState("");
  const [eduDegree, setEduDegree] = useState("");
  const [eduField, setEduField] = useState("");
  const [eduStart, setEduStart] = useState("");
  const [eduEnd, setEduEnd] = useState("");
  const [eduGrade, setEduGrade] = useState("");

  // Add experience inline form
  const [expRole, setExpRole] = useState("");
  const [expOrg, setExpOrg] = useState("");
  const [expStart, setExpStart] = useState("");
  const [expSummary, setExpSummary] = useState("");

  useEffect(() => {
    if (!data.ready || hydrated) return;
    const p = data.profile;
    setFullName(p?.fullName ?? user?.name ?? "");
    setHeadline(p?.headline ?? "");
    setBio(p?.bio ?? "");
    setLocation(p?.location ?? "");
    setCollege(p?.college ?? "");
    setGraduationYear(p?.graduationYear ?? "");
    setPhone(p?.phone ?? "");
    setGithub(p?.links.github ?? "");
    setLinkedin(p?.links.linkedin ?? "");
    setWebsite(p?.links.website ?? "");
    setAvatarPath(p?.avatarUrl ?? "");
    setHydrated(true);
  }, [data.ready, data.profile, hydrated, user?.name]);

  // Generate short-lived signed URL for private avatar preview
  useEffect(() => {
    let cancelled = false;
    if (!user?.id || !avatarPath || !isOwnerStoragePath(user.id, avatarPath)) {
      setAvatarPreviewUrl(null);
      return;
    }
    void supabase.storage
      .from(PRIVATE_MEDIA_BUCKET)
      .createSignedUrl(avatarPath, 300)
      .then(({ data: signed, error }) => {
        if (cancelled) return;
        if (!error && signed?.signedUrl) {
          setAvatarPreviewUrl(signed.signedUrl);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, avatarPath]);

  const handleAvatarSelected = async (file: File | null) => {
    if (!file || !user?.id) return;
    setAvatarError(null);
    setSaveNotice(null);

    const validation = await validateMediaFile(file, "avatar");
    if (!validation.ok || !validation.extension || !validation.mimeType) {
      setAvatarError(validation.reason ?? "Invalid image file.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const path = avatarStoragePath(user.id, validation.extension);
      const { error: uploadErr } = await supabase.storage
        .from(PRIVATE_MEDIA_BUCKET)
        .upload(path, file, {
          contentType: validation.mimeType,
          upsert: true,
        });

      if (uploadErr) {
        setAvatarError(
          `Upload failed (${uploadErr.message}). Ensure the private bucket "${PRIVATE_MEDIA_BUCKET}" migration is applied.`,
        );
        return;
      }

      // Persist path safely (graceful fallback if avatar_url column not yet migrated)
      const sb = supabase as unknown as {
        from: (t: string) => {
          update: (p: Record<string, unknown>) => {
            eq: (c: string, v: string) => Promise<{ error: { message: string } | null }>;
          };
        };
      };
      await sb.from("profiles").update({ avatar_url: path }).eq("id", user.id);

      setAvatarPath(path);
      const localUrl = URL.createObjectURL(file);
      setAvatarPreviewUrl(localUrl);
      setSaveNotice("Profile photo uploaded privately.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.id || !avatarPath) return;
    setAvatarError(null);
    if (isOwnerStoragePath(user.id, avatarPath)) {
      await supabase.storage.from(PRIVATE_MEDIA_BUCKET).remove([avatarPath]);
    }
    const sb = supabase as unknown as {
      from: (t: string) => {
        update: (p: Record<string, unknown>) => {
          eq: (c: string, v: string) => Promise<{ error: { message: string } | null }>;
        };
      };
    };
    await sb.from("profiles").update({ avatar_url: null }).eq("id", user.id);
    setAvatarPath("");
    setAvatarPreviewUrl(null);
    setSaveNotice("Profile photo removed.");
  };

  const handleSaveProfile = () => {
    setSaveNotice(null);
    const links: { github?: string; linkedin?: string; website?: string } = {};
    if (github.trim()) links.github = github.trim();
    if (linkedin.trim()) links.linkedin = linkedin.trim();
    if (website.trim()) links.website = website.trim();
    saveProfile({
      fullName: fullName.trim(),
      headline: headline.trim(),
      bio: bio.trim(),
      location: location.trim(),
      college: college.trim(),
      graduationYear: graduationYear.trim(),
      phone: phone.trim(),
      links,
    });
    setSaveNotice("Profile changes saved.");
  };

  const handleAddEducation = () => {
    if (!eduInst.trim() || !eduDegree.trim()) return;
    addEducation({
      institution: eduInst.trim(),
      degree: eduDegree.trim(),
      field: eduField.trim(),
      startYear: eduStart.trim(),
      endYear: eduEnd.trim(),
      grade: eduGrade.trim(),
    });
    setEduInst("");
    setEduDegree("");
    setEduField("");
    setEduStart("");
    setEduEnd("");
    setEduGrade("");
  };

  const handleAddExperience = () => {
    if (!expRole.trim() || !expOrg.trim()) return;
    addExperience({
      role: expRole.trim(),
      org: expOrg.trim(),
      type: "internship",
      start: expStart.trim() || new Date().toISOString().slice(0, 7),
      end: null,
      summary: expSummary.trim(),
    });
    setExpRole("");
    setExpOrg("");
    setExpStart("");
    setExpSummary("");
  };

  const initials = (fullName || user?.name || "U").slice(0, 1).toUpperCase();

  return (
    <Box>
      <PageHeader
        title="Profile & background"
        subtitle="Your profile, private photo, education, and experience power your resume and portfolio."
      />

      {saveNotice ? (
        <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setSaveNotice(null)}>
          {saveNotice}
        </Alert>
      ) : null}

      <SectionCard title="Profile photo" sx={{ mb: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2.5} sx={{ alignItems: "center" }}>
          <Avatar
            src={avatarPreviewUrl ?? undefined}
            sx={{ width: 84, height: 84, bgcolor: "primary.main", fontSize: 32 }}
          >
            {initials}
          </Avatar>
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Stored privately in <code>{PRIVATE_MEDIA_BUCKET}</code> under your account folder.
              JPEG, PNG, or WebP up to 10 MB.
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: "wrap" }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null;
                  void handleAvatarSelected(chosen);
                  e.target.value = "";
                }}
              />
              <Button
                variant="outlined"
                startIcon={<PhotoCameraOutlined />}
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                {avatarPath ? "Replace photo" : "Upload photo"}
              </Button>
              {avatarPath ? (
                <Button
                  variant="text"
                  color="error"
                  disabled={uploadingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                  sx={{ textTransform: "none" }}
                >
                  Remove
                </Button>
              ) : null}
            </Stack>
            {uploadingAvatar ? <LinearProgress sx={{ mt: 1.5 }} /> : null}
            {avatarError ? (
              <Alert severity="error" sx={{ mt: 1.5 }}>
                {avatarError}
              </Alert>
            ) : null}
          </Box>
        </Stack>
      </SectionCard>

      <SectionCard title="Personal details" sx={{ mb: 2.5 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Email"
              value={data.profile?.email ?? user?.email ?? ""}
              disabled
              helperText="Managed by your authentication account."
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Headline"
              placeholder="e.g. Final-year CS student focusing on backend systems"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Bio / About"
              multiline
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="College / Institution"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Graduation year"
              value={graduationYear}
              onChange={(e) => setGraduationYear(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Phone (optional)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="GitHub URL"
              value={github}
              onChange={(e) => setGithub(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="LinkedIn URL"
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Website URL"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </Grid>
        </Grid>
        <Box sx={{ mt: 2.5 }}>
          <Button
            variant="contained"
            onClick={handleSaveProfile}
            disabled={!fullName.trim()}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Save profile
          </Button>
        </Box>
      </SectionCard>

      <SectionCard title={`Education (${data.education.length})`} sx={{ mb: 2.5 }}>
        {data.education.length === 0 ? (
          <EmptyState
            title="No education added yet"
            body="Add your degree or program below."
          />
        ) : (
          <List disablePadding sx={{ mb: 2 }}>
            {data.education.map((edu) => (
              <ListItem
                key={edu.id}
                disableGutters
                divider
                secondaryAction={
                  <IconButton aria-label="Remove education" onClick={() => removeEducation(edu.id)}>
                    <DeleteOutline />
                  </IconButton>
                }
              >
                <ListItemText
                  primary={`${edu.degree}${edu.field ? `, ${edu.field}` : ""}`}
                  secondary={`${edu.institution}${edu.startYear || edu.endYear ? ` · ${edu.startYear}–${edu.endYear}` : ""}${edu.grade ? ` · ${edu.grade}` : ""}`}
                />
              </ListItem>
            ))}
          </List>
        )}
        <Grid container spacing={1.5}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              size="small"
              label="Institution"
              value={eduInst}
              onChange={(e) => setEduInst(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField
              size="small"
              label="Degree"
              value={eduDegree}
              onChange={(e) => setEduDegree(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField
              size="small"
              label="Field / Branch"
              value={eduField}
              onChange={(e) => setEduField(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField
              size="small"
              label="Start year"
              value={eduStart}
              onChange={(e) => setEduStart(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField
              size="small"
              label="End year"
              value={eduEnd}
              onChange={(e) => setEduEnd(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField
              size="small"
              label="Grade / CGPA"
              value={eduGrade}
              onChange={(e) => setEduGrade(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={handleAddEducation}
              sx={{ height: "100%", textTransform: "none", fontWeight: 600 }}
            >
              Add education
            </Button>
          </Grid>
        </Grid>
      </SectionCard>

      <SectionCard title={`Experience (${data.experience.length})`}>
        {data.experience.length === 0 ? (
          <EmptyState
            title="No experience added yet"
            body="Add internships, jobs, freelance, or volunteer experience."
          />
        ) : (
          <List disablePadding sx={{ mb: 2 }}>
            {data.experience.map((exp) => (
              <ListItem
                key={exp.id}
                disableGutters
                divider
                secondaryAction={
                  <IconButton
                    aria-label="Remove experience"
                    onClick={() => removeExperience(exp.id)}
                  >
                    <DeleteOutline />
                  </IconButton>
                }
              >
                <ListItemText
                  primary={`${exp.role} · ${exp.org}`}
                  secondary={`${exp.start}${exp.end ? ` – ${exp.end}` : " – Present"}${exp.summary ? ` · ${exp.summary}` : ""}`}
                />
              </ListItem>
            ))}
          </List>
        )}
        <Grid container spacing={1.5}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              size="small"
              label="Role"
              value={expRole}
              onChange={(e) => setExpRole(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              size="small"
              label="Organization"
              value={expOrg}
              onChange={(e) => setExpOrg(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              size="small"
              label="Start (YYYY-MM)"
              value={expStart}
              onChange={(e) => setExpStart(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 9 }}>
            <TextField
              size="small"
              label="Summary"
              value={expSummary}
              onChange={(e) => setExpSummary(e.target.value)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={handleAddExperience}
              sx={{ height: "100%", textTransform: "none", fontWeight: 600 }}
            >
              Add experience
            </Button>
          </Grid>
        </Grid>
      </SectionCard>
    </Box>
  );
}
