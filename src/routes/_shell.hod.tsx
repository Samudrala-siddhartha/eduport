import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Alert from "@mui/material/Alert";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import TextField from "@mui/material/TextField";

import { PageHeader, SectionCard, StatCard, EmptyState } from "@/features/ui";
import { hasRole, useAuthUser } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_shell/hod")({
  head: () => ({
    meta: [
      { title: "HOD Portal — EduPort" },
      {
        name: "description",
        content: "Authorized department monitoring and first-level credential review.",
      },
    ],
  }),
  component: HodPortalPage,
});

interface DepartmentMembershipRow {
  id: string;
  student_id: string;
  department_id: string;
  batch: string;
  academic_year: string;
  semester: string;
  membership_type: string;
  status: string;
}

interface CredentialReviewRow {
  id: string;
  student_id: string;
  certificate_title: string;
  issuer: string;
  hod_status: string;
  admin_status: string;
  hod_reason: string;
}

const sb = () =>
  supabase as unknown as {
    from: (table: string) => any;
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };

function HodPortalPage() {
  const { user: session } = useAuthUser();
  const isHod = hasRole(session?.roles ?? [], "hod");

  const [tab, setTab] = useState(0);
  const [memberships, setMemberships] = useState<DepartmentMembershipRow[]>([]);
  const [assignments, setAssignments] = useState<Array<{ department_id: string; assignment_type: string }>>([]);
  const [credentials, setCredentials] = useState<CredentialReviewRow[]>([]);
  const [filterYear, setFilterYear] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isHod || !session?.id) return;
    setError(null);
    const client = sb();
    const [aRes, mRes, cRes] = await Promise.allSettled([
      client
        .from("hod_department_assignments")
        .select("department_id,assignment_type")
        .eq("hod_id", session.id)
        .eq("status", "active"),
      client.from("department_memberships").select("*").eq("status", "approved"),
      client.from("credential_verifications").select("*").order("created_at", { ascending: false }),
    ]);

    if (aRes.status === "fulfilled" && !aRes.value.error) setAssignments(aRes.value.data ?? []);
    if (mRes.status === "fulfilled" && !mRes.value.error) setMemberships(mRes.value.data ?? []);
    if (cRes.status === "fulfilled" && !cRes.value.error) setCredentials(cRes.value.data ?? []);
  }, [isHod, session?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!isHod) {
    return (
      <Box>
        <PageHeader title="HOD Portal" />
        <Alert severity="info">
          Your institutional account is pending administrator verification, or you do not have an
          active HOD role assignment.
        </Alert>
      </Box>
    );
  }

  const handleReview = async (id: string, status: "approved" | "rejected") => {
    setError(null);
    setNotice(null);
    const { error: err } = await sb().rpc("review_credential_verification", {
      _verification_id: id,
      _level: "hod",
      _status: status,
      _reason: `Level-1 HOD review: ${status}`,
    });
    if (err) {
      setError(err.message);
    } else {
      setNotice(`Credential ${status} at Level 1 (forwarded for Admin verification).`);
      await loadData();
    }
  };

  const visibleStudents = memberships.filter(
    (m) => !filterYear.trim() || m.academic_year.toLowerCase().includes(filterYear.toLowerCase()),
  );
  const pendingReviews = credentials.filter((c) => c.hod_status === "pending");

  return (
    <Box>
      <PageHeader
        title="HOD department dashboard"
        subtitle="Read-only monitoring strictly scoped to your approved department assignments."
        action={
          <Button variant="outlined" onClick={() => void loadData()} sx={{ textTransform: "none" }}>
            Refresh
          </Button>
        }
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

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard
            label="Assigned departments"
            value={assignments.length}
            hint={
              assignments.some((a) => a.assignment_type === "primary")
                ? "Includes Primary HOD"
                : "Secondary HOD permissions"
            }
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard
            label="Assigned students"
            value={memberships.length}
            hint="RLS department-scoped"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard
            label="Pending credential reviews"
            value={pendingReviews.length}
            hint="Level 1 HOD review queue"
          />
        </Grid>
      </Grid>

      <Tabs
        value={tab}
        onChange={(_e, v: number) => setTab(v)}
        sx={{ mb: 2.5, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Department roster" sx={{ textTransform: "none" }} />
        <Tab label={`Credential reviews (${pendingReviews.length})`} sx={{ textTransform: "none" }} />
      </Tabs>

      {tab === 0 ? (
        <SectionCard title="Approved department students">
          <TextField
            size="small"
            label="Filter by academic year"
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            sx={{ mb: 2, maxWidth: 260 }}
          />
          {visibleStudents.length === 0 ? (
            <EmptyState
              title="No students assigned yet"
              body="Students appear here once approved in your assigned department(s). Cross-department data is blocked by database RLS."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Student ID</TableCell>
                    <TableCell>Batch</TableCell>
                    <TableCell>Academic year</TableCell>
                    <TableCell>Semester</TableCell>
                    <TableCell>Membership</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleStudents.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{m.student_id.slice(0, 8)}…</TableCell>
                      <TableCell>{m.batch || "—"}</TableCell>
                      <TableCell>{m.academic_year || "—"}</TableCell>
                      <TableCell>{m.semester || "—"}</TableCell>
                      <TableCell>
                        <Chip size="small" label={m.membership_type} variant="outlined" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      ) : (
        <SectionCard title="Level 1 — HOD credential review">
          {credentials.length === 0 ? (
            <EmptyState
              title="No credentials awaiting review"
              body="Credentials submitted by students in your assigned departments appear here."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Certificate</TableCell>
                    <TableCell>Issuer</TableCell>
                    <TableCell>HOD status</TableCell>
                    <TableCell>Admin status</TableCell>
                    <TableCell align="right">Review</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {credentials.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{c.certificate_title}</TableCell>
                      <TableCell>{c.issuer}</TableCell>
                      <TableCell>
                        <Chip size="small" label={c.hod_status} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={c.admin_status} variant="outlined" />
                      </TableCell>
                      <TableCell align="right">
                        {c.hod_status === "pending" ? (
                          <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              onClick={() => void handleReview(c.id, "approved")}
                              sx={{ textTransform: "none" }}
                            >
                              Approve
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              onClick={() => void handleReview(c.id, "rejected")}
                              sx={{ textTransform: "none" }}
                            >
                              Reject
                            </Button>
                          </Stack>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            {c.hod_reason || "Completed"}
                          </Typography>
                        )}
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
