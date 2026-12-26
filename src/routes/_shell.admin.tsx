import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Alert from "@mui/material/Alert";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";

import { PageHeader, SectionCard, StatCard, EmptyState } from "@/features/ui";
import { hasRole, useAuthUser } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_shell/admin")({
  head: () => ({
    meta: [
      { title: "Admin Portal — EduPort" },
      {
        name: "description",
        content: "Manage account approvals, departments, HODs, HR, credentials, and audit logs.",
      },
    ],
  }),
  component: AdminPortalPage,
});

interface AccountRequestRow {
  id: string;
  user_id: string;
  requested_role: "hod" | "hr";
  status: string;
  full_name: string;
  institutional_email: string;
  employee_id: string;
  designation: string;
  institution: string;
  organization: string;
  requested_department_name: string;
  supporting_notes: string;
  decision_reason: string;
  created_at: string;
}

interface DepartmentRow {
  id: string;
  name: string;
  code: string;
  description: string;
  is_active: boolean;
}

interface ProfileSummary {
  id: string;
  full_name: string;
  email: string;
  college: string;
  account_status?: string;
  created_at: string;
}

interface CredentialVerificationRow {
  id: string;
  student_id: string;
  certificate_title: string;
  issuer: string;
  hod_status: string;
  admin_status: string;
  issuer_status: string;
  updated_at: string;
}

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  outcome?: string;
  created_at: string;
}

interface HodAssignmentRow {
  id: string;
  hod_id: string;
  department_id: string;
  assignment_type: "primary" | "secondary";
  status: string;
}

// Narrow untyped helper so newly migrated tables work safely before typegen refresh
const sb = () =>
  supabase as unknown as {
    from: (table: string) => any;
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };

function AdminPortalPage() {
  const { user: session } = useAuthUser();
  const isAdmin = hasRole(session?.roles ?? [], "admin");

  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [requests, setRequests] = useState<AccountRequestRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [verifications, setVerifications] = useState<CredentialVerificationRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [hodAssignments, setHodAssignments] = useState<HodAssignmentRow[]>([]);

  const [search, setSearch] = useState("");
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptDesc, setNewDeptDesc] = useState("");

  const [decisionTarget, setDecisionTarget] = useState<{
    id: string;
    decision: "approved" | "rejected" | "suspended";
    label: string;
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState("");

  const [assignHodId, setAssignHodId] = useState("");
  const [assignDeptId, setAssignDeptId] = useState("");
  const [assignType, setAssignType] = useState<"primary" | "secondary">("secondary");

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const client = sb();
      const [reqRes, deptRes, profRes, verRes, logRes, assignRes] = await Promise.allSettled([
        client.from("account_requests").select("*").order("created_at", { ascending: false }),
        client.from("departments").select("id,name,code,description,is_active").order("name"),
        client.from("profiles").select("id,full_name,email,college,created_at").order("created_at", { ascending: false }).limit(200),
        client.from("credential_verifications").select("*").order("updated_at", { ascending: false }),
        client.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
        client.from("hod_department_assignments").select("id,hod_id,department_id,assignment_type,status"),
      ]);

      if (reqRes.status === "fulfilled" && !reqRes.value.error) setRequests(reqRes.value.data ?? []);
      if (deptRes.status === "fulfilled" && !deptRes.value.error) setDepartments(deptRes.value.data ?? []);
      if (profRes.status === "fulfilled" && !profRes.value.error) setProfiles(profRes.value.data ?? []);
      if (verRes.status === "fulfilled" && !verRes.value.error) setVerifications(verRes.value.data ?? []);
      if (logRes.status === "fulfilled" && !logRes.value.error) setAuditLogs(logRes.value.data ?? []);
      if (assignRes.status === "fulfilled" && !assignRes.value.error) setHodAssignments(assignRes.value.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin records.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!isAdmin) {
    return (
      <Box>
        <PageHeader title="Admin Portal" />
        <Alert severity="error">
          Access denied. Administrator authorization is enforced on the server and database.
        </Alert>
      </Box>
    );
  }

  const handleReviewRequest = async () => {
    if (!decisionTarget) return;
    setError(null);
    setNotice(null);
    const { error: err } = await sb().rpc("review_account_request", {
      _request_id: decisionTarget.id,
      _decision: decisionTarget.decision,
      _reason: decisionReason.trim(),
    });
    if (err) {
      setError(err.message);
    } else {
      setNotice(`Request ${decisionTarget.decision}.`);
      setDecisionTarget(null);
      setDecisionReason("");
      await loadAll();
    }
  };

  const handleCreateDepartment = async () => {
    if (!newDeptName.trim() || !newDeptCode.trim()) return;
    setError(null);
    const { error: err } = await sb().from("departments").insert({
      name: newDeptName.trim(),
      code: newDeptCode.trim().toUpperCase(),
      description: newDeptDesc.trim(),
      is_active: true,
    });
    if (err) {
      setError(err.message);
    } else {
      setNotice("Department created.");
      setNewDeptName("");
      setNewDeptCode("");
      setNewDeptDesc("");
      await loadAll();
    }
  };

  const handleAssignHod = async () => {
    if (!assignHodId.trim() || !assignDeptId) return;
    setError(null);
    const { error: err } = await sb().from("hod_department_assignments").upsert(
      {
        hod_id: assignHodId.trim(),
        department_id: assignDeptId,
        assignment_type: assignType,
        status: "active",
        assigned_by: session?.id ?? null,
      },
      { onConflict: "hod_id,department_id" },
    );
    if (err) {
      setError(err.message);
    } else {
      setNotice("HOD department assignment saved.");
      setAssignHodId("");
      await loadAll();
    }
  };

  const handleVerifyCredential = async (
    id: string,
    level: "admin" | "issuer",
    status: string,
  ) => {
    setError(null);
    const { error: err } = await sb().rpc("review_credential_verification", {
      _verification_id: id,
      _level: level,
      _status: status,
      _reason: `Reviewed by admin (${status})`,
    });
    if (err) {
      setError(err.message);
    } else {
      setNotice("Credential verification updated.");
      await loadAll();
    }
  };

  const pendingRequests = requests.filter((r) => r.status === "pending");
  const filteredProfiles = profiles.filter(
    (p) =>
      !search.trim() ||
      p.full_name.toLowerCase().includes(search.toLowerCase()) ||
      p.email.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <Box>
      <PageHeader
        title="Admin portal"
        subtitle="Manage approvals, departments, multi-HOD assignments, credential verification, and security audit logs."
        action={
          <Button variant="outlined" onClick={() => void loadAll()} disabled={loading} sx={{ textTransform: "none" }}>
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
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Accounts" value={profiles.length} hint="Loaded profiles" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            label="Pending approvals"
            value={pendingRequests.length}
            hint="HOD & HR requests"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Departments" value={departments.length} hint="Active units" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard label="Audit events" value={auditLogs.length} hint="Recent entries" />
        </Grid>
      </Grid>

      <Tabs
        value={tab}
        onChange={(_e, v: number) => setTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 2.5, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label={`Approvals (${pendingRequests.length})`} sx={{ textTransform: "none" }} />
        <Tab label="Departments & HODs" sx={{ textTransform: "none" }} />
        <Tab label="User directory" sx={{ textTransform: "none" }} />
        <Tab label="Credential oversight" sx={{ textTransform: "none" }} />
        <Tab label="Audit logs" sx={{ textTransform: "none" }} />
      </Tabs>

      {loading ? <CircularProgress size={24} sx={{ mb: 2 }} /> : null}

      {tab === 0 ? (
        <SectionCard title="Institutional account requests">
          {requests.length === 0 ? (
            <EmptyState
              title="No account requests found"
              body="Pending HOD and HR verification requests appear here once migration 0009 is applied."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Applicant</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Details</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {requests.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {r.full_name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {r.institutional_email}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={r.requested_role.toUpperCase()} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" sx={{ display: "block" }}>
                          {r.designation} · {r.institution || r.organization}
                        </Typography>
                        {r.requested_department_name ? (
                          <Typography variant="caption" color="text.secondary">
                            Dept: {r.requested_department_name}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={r.status}
                          color={
                            r.status === "approved"
                              ? "success"
                              : r.status === "pending"
                                ? "warning"
                                : "error"
                          }
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        {r.status === "pending" ? (
                          <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              onClick={() =>
                                setDecisionTarget({
                                  id: r.id,
                                  decision: "approved",
                                  label: `Approve ${r.full_name} (${r.requested_role.toUpperCase()})`,
                                })
                              }
                              sx={{ textTransform: "none" }}
                            >
                              Approve
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              onClick={() =>
                                setDecisionTarget({
                                  id: r.id,
                                  decision: "rejected",
                                  label: `Reject ${r.full_name}`,
                                })
                              }
                              sx={{ textTransform: "none" }}
                            >
                              Reject
                            </Button>
                          </Stack>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            {r.decision_reason || "Reviewed"}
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
      ) : null}

      {tab === 1 ? (
        <Stack spacing={2.5}>
          <SectionCard title="Create department">
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  size="small"
                  label="Department name"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  size="small"
                  label="Code (e.g. CSE)"
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  size="small"
                  label="Description"
                  value={newDeptDesc}
                  onChange={(e) => setNewDeptDesc(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 2 }}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={() => void handleCreateDepartment()}
                  sx={{ height: "100%", textTransform: "none" }}
                >
                  Create
                </Button>
              </Grid>
            </Grid>
          </SectionCard>

          <SectionCard title="Assign Primary / Secondary HOD">
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  size="small"
                  label="HOD User ID (UUID)"
                  value={assignHodId}
                  onChange={(e) => setAssignHodId(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  select
                  size="small"
                  label="Department"
                  value={assignDeptId}
                  onChange={(e) => setAssignDeptId(e.target.value)}
                >
                  {departments.map((d) => (
                    <MenuItem key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 2 }}>
                <TextField
                  select
                  size="small"
                  label="Type"
                  value={assignType}
                  onChange={(e) => setAssignType(e.target.value as "primary" | "secondary")}
                >
                  <MenuItem value="primary">Primary</MenuItem>
                  <MenuItem value="secondary">Secondary</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 2 }}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={() => void handleAssignHod()}
                  sx={{ height: "100%", textTransform: "none" }}
                >
                  Assign
                </Button>
              </Grid>
            </Grid>
          </SectionCard>

          <SectionCard title={`Departments (${departments.length})`}>
            {departments.length === 0 ? (
              <EmptyState title="No departments yet" body="Create your first department above." />
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Code</TableCell>
                      <TableCell>Name</TableCell>
                      <TableCell>Assigned HODs</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {departments.map((d) => {
                      const assigned = hodAssignments.filter(
                        (a) => a.department_id === d.id && a.status === "active",
                      );
                      return (
                        <TableRow key={d.id}>
                          <TableCell>{d.code}</TableCell>
                          <TableCell>{d.name}</TableCell>
                          <TableCell>{assigned.length}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={d.is_active ? "Active" : "Inactive"}
                              color={d.is_active ? "success" : "default"}
                              variant="outlined"
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </SectionCard>
        </Stack>
      ) : null}

      {tab === 2 ? (
        <SectionCard title="User directory">
          <TextField
            size="small"
            label="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ mb: 2, maxWidth: 360 }}
          />
          {filteredProfiles.length === 0 ? (
            <EmptyState title="No matching users" body="Adjust your search filter." />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>College</TableCell>
                    <TableCell>Joined</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredProfiles.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>{p.full_name || "—"}</TableCell>
                      <TableCell>{p.email || "—"}</TableCell>
                      <TableCell>{p.college || "—"}</TableCell>
                      <TableCell>{new Date(p.created_at).toLocaleDateString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      ) : null}

      {tab === 3 ? (
        <SectionCard title="Two-level credential verification oversight">
          <Alert severity="info" sx={{ mb: 2 }}>
            Institutional verification (Admin) is tracked separately from external issuer
            authenticity. Do not mark an issuer as independently verified without checking the
            issuing authority.
          </Alert>
          {verifications.length === 0 ? (
            <EmptyState
              title="No verification requests"
              body="Student credentials submitted for institutional review will appear here."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Credential</TableCell>
                    <TableCell>L1 HOD</TableCell>
                    <TableCell>L2 Admin</TableCell>
                    <TableCell>Issuer</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {verifications.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {v.certificate_title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {v.issuer}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={v.hod_status} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={v.admin_status} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={v.issuer_status} variant="outlined" />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            onClick={() => void handleVerifyCredential(v.id, "admin", "verified")}
                            sx={{ textTransform: "none" }}
                          >
                            Verify
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            onClick={() => void handleVerifyCredential(v.id, "admin", "rejected")}
                            sx={{ textTransform: "none" }}
                          >
                            Reject
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      ) : null}

      {tab === 4 ? (
        <SectionCard title="Security audit logs">
          {auditLogs.length === 0 ? (
            <EmptyState
              title="No audit events yet"
              body="Sensitive operations such as approvals, role changes, and credential decisions are recorded here."
            />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Timestamp</TableCell>
                    <TableCell>Action</TableCell>
                    <TableCell>Actor role</TableCell>
                    <TableCell>Target</TableCell>
                    <TableCell>Outcome</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell>{new Date(log.created_at).toLocaleString()}</TableCell>
                      <TableCell>{log.action}</TableCell>
                      <TableCell>{log.actor_role ?? "system"}</TableCell>
                      <TableCell>{log.target_type}</TableCell>
                      <TableCell>
                        <Chip size="small" label={log.outcome ?? "success"} variant="outlined" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      ) : null}

      <Dialog
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>{decisionTarget?.label}</DialogTitle>
        <DialogContent>
          <TextField
            label="Decision reason / note"
            fullWidth
            multiline
            rows={3}
            sx={{ mt: 1 }}
            value={decisionReason}
            onChange={(e) => setDecisionReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDecisionTarget(null)} sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleReviewRequest()}
            sx={{ textTransform: "none" }}
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
