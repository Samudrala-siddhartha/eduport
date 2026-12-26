import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Alert from "@mui/material/Alert";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";

import { PageHeader, SectionCard, StatCard, EmptyState } from "@/features/ui";
import { hasRole, useAuthUser } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_shell/hr")({
  head: () => ({
    meta: [
      { title: "HR / Recruiter Portal — EduPort" },
      {
        name: "description",
        content: "Manage job postings, applications, and explicitly shared candidate portfolios.",
      },
    ],
  }),
  component: HrPortalPage,
});

interface JobPostingRow {
  id: string;
  organization: string;
  title: string;
  kind: "job" | "internship";
  location: string;
  status: string;
  required_skills: string[];
  created_at: string;
}

interface JobApplicationRow {
  id: string;
  job_id: string;
  student_id: string;
  status: string;
  share_token: string | null;
  recruiter_note: string;
  created_at: string;
}

const sb = () =>
  supabase as unknown as {
    from: (table: string) => any;
  };

function HrPortalPage() {
  const { user: session } = useAuthUser();
  const isHr = hasRole(session?.roles ?? [], "hr");

  const [tab, setTab] = useState(0);
  const [jobs, setJobs] = useState<JobPostingRow[]>([]);
  const [applications, setApplications] = useState<JobApplicationRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [org, setOrg] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"job" | "internship">("internship");
  const [location, setLocation] = useState("");
  const [skillsText, setSkillsText] = useState("");

  const loadData = useCallback(async () => {
    if (!isHr || !session?.id) return;
    const client = sb();
    const [jRes, aRes] = await Promise.allSettled([
      client.from("job_postings").select("*").eq("recruiter_id", session.id).order("created_at", { ascending: false }),
      client.from("job_applications").select("*").order("created_at", { ascending: false }),
    ]);
    if (jRes.status === "fulfilled" && !jRes.value.error) setJobs(jRes.value.data ?? []);
    if (aRes.status === "fulfilled" && !aRes.value.error) setApplications(aRes.value.data ?? []);
  }, [isHr, session?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!isHr) {
    return (
      <Box>
        <PageHeader title="HR / Recruiter Portal" />
        <Alert severity="info">
          Your institutional account is pending administrator verification, or you do not have an
          active HR / Recruiter role assignment.
        </Alert>
      </Box>
    );
  }

  const handleCreateJob = async () => {
    if (!org.trim() || !title.trim() || !session?.id) return;
    setError(null);
    const { error: err } = await sb().from("job_postings").insert({
      recruiter_id: session.id,
      organization: org.trim(),
      title: title.trim(),
      kind,
      location: location.trim(),
      required_skills: skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      status: "open",
    });
    if (err) {
      setError(err.message);
    } else {
      setNotice("Posting published.");
      setTitle("");
      setLocation("");
      setSkillsText("");
      await loadData();
    }
  };

  const handleStatusChange = async (appId: string, nextStatus: string) => {
    setError(null);
    const { error: err } = await sb()
      .from("job_applications")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", appId);
    if (err) {
      setError(err.message);
    } else {
      setNotice(`Application updated to ${nextStatus}.`);
      await loadData();
    }
  };

  return (
    <Box>
      <PageHeader
        title="HR / Recruiter portal"
        subtitle="Review explicitly shared candidate portfolios, post roles, and shortlist applicants."
      />

      <Alert severity="info" variant="outlined" sx={{ mb: 2.5 }}>
        Privacy enforced: You can only inspect candidate portfolios and resumes that students have
        explicitly shared with you or submitted with an application.
      </Alert>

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

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Open postings" value={jobs.filter((j) => j.status === "open").length} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Applications" value={applications.length} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard
            label="Shortlisted"
            value={applications.filter((a) => a.status === "shortlisted").length}
          />
        </Grid>
      </Grid>

      <Tabs
        value={tab}
        onChange={(_e, v: number) => setTab(v)}
        sx={{ mb: 2.5, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Jobs & internships" sx={{ textTransform: "none" }} />
        <Tab label={`Applications (${applications.length})`} sx={{ textTransform: "none" }} />
      </Tabs>

      {tab === 0 ? (
        <Stack spacing={2.5}>
          <SectionCard title="Publish job or internship">
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  size="small"
                  label="Organization"
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  size="small"
                  label="Role title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  select
                  size="small"
                  label="Kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as "job" | "internship")}
                >
                  <MenuItem value="internship">Internship</MenuItem>
                  <MenuItem value="job">Full-time job</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  size="small"
                  label="Location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  size="small"
                  label="Required skills (comma-separated)"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 2 }}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={() => void handleCreateJob()}
                  sx={{ height: "100%", textTransform: "none" }}
                >
                  Publish
                </Button>
              </Grid>
            </Grid>
          </SectionCard>

          <SectionCard title={`Your postings (${jobs.length})`}>
            {jobs.length === 0 ? (
              <EmptyState title="No postings yet" body="Create your first role above." />
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Title</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell>Location</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {jobs.map((j) => (
                      <TableRow key={j.id}>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {j.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {j.organization}
                          </Typography>
                        </TableCell>
                        <TableCell>{j.kind}</TableCell>
                        <TableCell>{j.location || "Remote / TBD"}</TableCell>
                        <TableCell>
                          <Chip size="small" label={j.status} variant="outlined" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </SectionCard>
        </Stack>
      ) : (
        <SectionCard title="Candidate applications">
          {applications.length === 0 ? (
            <EmptyState
              title="No applications yet"
              body="Students who apply to your postings with a shared portfolio appear here."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Candidate</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Portfolio</TableCell>
                    <TableCell align="right">Update</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {applications.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.student_id.slice(0, 8)}…</TableCell>
                      <TableCell>
                        <Chip size="small" label={a.status} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        {a.share_token ? (
                          <Button
                            size="small"
                            href={`/p/${a.share_token}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            sx={{ textTransform: "none" }}
                          >
                            View shared
                          </Button>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            Not shared
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <TextField
                          select
                          size="small"
                          value={a.status}
                          onChange={(e) => void handleStatusChange(a.id, e.target.value)}
                          sx={{ width: 150 }}
                        >
                          <MenuItem value="applied">Applied</MenuItem>
                          <MenuItem value="shortlisted">Shortlisted</MenuItem>
                          <MenuItem value="interviewing">Interviewing</MenuItem>
                          <MenuItem value="offered">Offered</MenuItem>
                          <MenuItem value="rejected">Rejected</MenuItem>
                        </TextField>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      )}
    </Box>
  );
}
