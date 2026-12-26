import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import SchoolOutlined from "@mui/icons-material/SchoolOutlined";
import BusinessOutlined from "@mui/icons-material/BusinessOutlined";

import {
  signInSchema,
  signUpSchema,
  REGISTRATION_ROLES,
  PENDING_APPROVAL_MESSAGE,
  type RegistrationRole,
  type SignInInput,
  type SignUpInput,
} from "@/features/auth/schema";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { rateLimit, AUTH_RATE_LIMIT, SIGNUP_RATE_LIMIT } from "@/lib/rate-limit";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — EduPort" },
      { name: "description", content: "Sign in to EduPort or create your account." },
      { property: "og:title", content: "Sign in — EduPort" },
      { property: "og:description", content: "Sign in to EduPort or create your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup";

const ROLE_OPTIONS: Record<
  RegistrationRole,
  { label: string; description: string; icon: React.ReactNode }
> = {
  student: {
    label: "Student",
    description: "Active immediately. Build your portfolio, roadmaps, and credentials.",
    icon: <PersonOutlined fontSize="small" />,
  },
  hod: {
    label: "Head of Department (HOD)",
    description: "Requires administrator verification before accessing department tools.",
    icon: <SchoolOutlined fontSize="small" />,
  },
  hr: {
    label: "Recruiter / HR",
    description: "Requires administrator verification before accessing recruiter tools.",
    icon: <BusinessOutlined fontSize="small" />,
  },
};

function SocialButtons() {
  const [busy, setBusy] = useState<string | null>(null);
  const [socialError, setSocialError] = useState<string | null>(null);

  const start = async (provider: "google" | "lovable") => {
    setBusy(provider);
    setSocialError(null);
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result && "error" in result && result.error) {
      setSocialError("Could not start sign-in. Please try again.");
      setBusy(null);
    }
  };

  return (
    <Box sx={{ mt: 3 }}>
      {socialError ? (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {socialError}
        </Alert>
      ) : null}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <Button
          variant="outlined"
          fullWidth
          disabled={busy !== null}
          onClick={() => void start("google")}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          {busy === "google" ? "Connecting…" : "Continue with Google"}
        </Button>
        <Button
          variant="outlined"
          fullWidth
          disabled={busy !== null}
          onClick={() => void start("lovable")}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          {busy === "lovable" ? "Connecting…" : "Sign in with Lovable"}
        </Button>
      </Stack>
    </Box>
  );
}

function SignInForm() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: SignInInput) => {
    setError(null);
    const limit = rateLimit(`signin:${values.email}`, AUTH_RATE_LIMIT);
    if (!limit.allowed) {
      setError(
        `Too many sign-in attempts. Try again after ${new Date(limit.resetAt).toLocaleTimeString()}.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });
      if (err) {
        setError(err.message);
        return;
      }
      await navigate({ to: "/dashboard" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box component="form" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      {error ? (
        <Alert severity="error" sx={{ mt: 2.5 }}>
          {error}
        </Alert>
      ) : null}

      <TextField
        label="Email"
        type="email"
        autoComplete="email"
        sx={{ mt: 2.5 }}
        error={Boolean(form.formState.errors.email)}
        helperText={form.formState.errors.email?.message}
        {...form.register("email")}
      />

      <TextField
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        margin="normal"
        error={Boolean(form.formState.errors.password)}
        helperText={form.formState.errors.password?.message}
        {...form.register("password")}
        slotProps={{
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((s) => !s)}
                  edge="end"
                  size="small"
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />

      <Button
        type="submit"
        variant="contained"
        size="large"
        fullWidth
        disabled={submitting}
        sx={{ mt: 2.5, mb: 1, textTransform: "none", fontWeight: 600 }}
      >
        {submitting ? "Signing in…" : "Sign in"}
      </Button>

      <Box sx={{ textAlign: "center", mt: 1 }}>
        <Button
          variant="text"
          size="small"
          component={Link}
          to="/forgot-password"
          sx={{ minHeight: 0, textTransform: "none" }}
        >
          Forgot your password?
        </Button>
      </Box>

      <SocialButtons />
    </Box>
  );
}

function SignUpForm() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      email: "",
      accountType: "student",
      employeeId: "",
      designation: "",
      institution: "",
      organization: "",
      department: "",
      supportingNotes: "",
      password: "",
      confirmPassword: "",
    },
  });

  const selectedRole = form.watch("accountType");

  const onSubmit = async (values: SignUpInput) => {
    setError(null);
    setNotice(null);

    const limit = rateLimit(`signup:${values.email}`, SIGNUP_RATE_LIMIT);
    if (!limit.allowed) {
      setError(
        `Too many sign-up attempts. Try again after ${new Date(limit.resetAt).toLocaleTimeString()}.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      // Never pass privileged role metadata trusting the client.
      // Database trigger always assigns active 'student'; HOD/HR access is granted
      // strictly through public.account_requests after Admin review.
      const { data, error: err } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: {
            full_name: values.fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth`,
        },
      });

      if (err) {
        setError(err.message);
        return;
      }

      if (values.accountType !== "student" && data.session && data.user) {
        const sb = supabase as unknown as {
          from: (table: string) => {
            insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
          };
        };
        const { error: reqErr } = await sb.from("account_requests").insert({
          user_id: data.user.id,
          requested_role: values.accountType,
          status: "pending",
          full_name: values.fullName.trim(),
          institutional_email: values.email.trim(),
          employee_id: values.employeeId?.trim() ?? "",
          designation: values.designation?.trim() ?? "",
          institution: values.institution?.trim() ?? "",
          organization: values.organization?.trim() ?? "",
          requested_department_name: values.department?.trim() ?? "",
          supporting_notes: values.supportingNotes?.trim() ?? "",
        });
        if (reqErr) {
          setNotice(
            `${PENDING_APPROVAL_MESSAGE} Once signed in, verify your institutional request in Settings if the database migration is not yet applied.`,
          );
          return;
        }
        setNotice(PENDING_APPROVAL_MESSAGE);
        return;
      }

      if (values.accountType !== "student") {
        setNotice(
          `${PENDING_APPROVAL_MESSAGE} Please confirm your email address, then sign in to track your verification status.`,
        );
        return;
      }

      if (data.session) {
        await navigate({ to: "/onboarding" });
      } else {
        setNotice("Account created! Check your email to confirm your address, then sign in.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box component="form" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      {error ? (
        <Alert severity="error" sx={{ mt: 2.5 }}>
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert severity="info" sx={{ mt: 2.5 }}>
          {notice}
        </Alert>
      ) : null}

      {/* Account type selector — Admin is NEVER shown */}
      <Box
        sx={{
          mt: 2.5,
          p: 2,
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "background.default",
        }}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", mb: 1.5, fontWeight: 600, letterSpacing: "0.06em" }}
        >
          SELECT ACCOUNT TYPE
        </Typography>
        <Stack spacing={1}>
          {REGISTRATION_ROLES.map((role) => {
            const info = ROLE_OPTIONS[role];
            const active = selectedRole === role;
            return (
              <Button
                key={role}
                type="button"
                variant={active ? "contained" : "outlined"}
                onClick={() => form.setValue("accountType", role, { shouldValidate: true })}
                sx={{
                  justifyContent: "flex-start",
                  textAlign: "left",
                  py: 1.25,
                  px: 1.75,
                  textTransform: "none",
                }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                  {info.icon}
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                      {info.label}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{
                        display: "block",
                        opacity: active ? 0.9 : 0.72,
                        fontWeight: 400,
                      }}
                    >
                      {info.description}
                    </Typography>
                  </Box>
                </Stack>
              </Button>
            );
          })}
        </Stack>
      </Box>

      <TextField
        label="Full name"
        autoComplete="name"
        sx={{ mt: 2.5 }}
        error={Boolean(form.formState.errors.fullName)}
        helperText={form.formState.errors.fullName?.message}
        {...form.register("fullName")}
      />

      <TextField
        label={selectedRole === "student" ? "Email" : "Institutional / business email"}
        type="email"
        autoComplete="email"
        margin="normal"
        error={Boolean(form.formState.errors.email)}
        helperText={form.formState.errors.email?.message}
        {...form.register("email")}
      />

      {selectedRole === "hod" ? (
        <Stack spacing={1.5} sx={{ mt: 1.5 }}>
          <TextField
            label="Employee ID"
            error={Boolean(form.formState.errors.employeeId)}
            helperText={form.formState.errors.employeeId?.message}
            {...form.register("employeeId")}
          />
          <TextField
            label="Designation"
            placeholder="e.g. Professor & Head of Department"
            error={Boolean(form.formState.errors.designation)}
            helperText={form.formState.errors.designation?.message}
            {...form.register("designation")}
          />
          <TextField
            label="Institution"
            error={Boolean(form.formState.errors.institution)}
            helperText={form.formState.errors.institution?.message}
            {...form.register("institution")}
          />
          <TextField
            label="Requested department"
            placeholder="e.g. Computer Science & Engineering"
            error={Boolean(form.formState.errors.department)}
            helperText={form.formState.errors.department?.message}
            {...form.register("department")}
          />
          <TextField
            label="Supporting information (optional)"
            multiline
            rows={2}
            {...form.register("supportingNotes")}
          />
        </Stack>
      ) : null}

      {selectedRole === "hr" ? (
        <Stack spacing={1.5} sx={{ mt: 1.5 }}>
          <TextField
            label="Organization"
            error={Boolean(form.formState.errors.organization)}
            helperText={form.formState.errors.organization?.message}
            {...form.register("organization")}
          />
          <TextField
            label="Designation"
            placeholder="e.g. Campus Recruitment Lead"
            error={Boolean(form.formState.errors.designation)}
            helperText={form.formState.errors.designation?.message}
            {...form.register("designation")}
          />
          <TextField
            label="Supporting information (optional)"
            multiline
            rows={2}
            {...form.register("supportingNotes")}
          />
        </Stack>
      ) : null}

      <TextField
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        margin="normal"
        error={Boolean(form.formState.errors.password)}
        helperText={
          form.formState.errors.password?.message ??
          "At least 8 characters with letters and numbers"
        }
        {...form.register("password")}
        slotProps={{
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((s) => !s)}
                  edge="end"
                  size="small"
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />

      <TextField
        label="Confirm password"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        margin="normal"
        error={Boolean(form.formState.errors.confirmPassword)}
        helperText={form.formState.errors.confirmPassword?.message}
        {...form.register("confirmPassword")}
      />

      {selectedRole !== "student" ? (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          {PENDING_APPROVAL_MESSAGE} Privileged access stays disabled until an administrator
          approves your request.
        </Alert>
      ) : null}

      <Button
        type="submit"
        variant="contained"
        size="large"
        fullWidth
        disabled={submitting}
        sx={{ mt: 2.5, mb: 1, textTransform: "none", fontWeight: 600 }}
      >
        {submitting
          ? "Creating account…"
          : selectedRole === "student"
            ? "Create student account"
            : "Submit verification request"}
      </Button>
    </Box>
  );
}

function AuthPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const isSignUp = mode === "signup";

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <AppBar
        position="static"
        color="transparent"
        elevation={0}
        sx={{ borderBottom: "1px solid", borderColor: "divider", bgcolor: "background.paper" }}
      >
        <Container maxWidth="sm">
          <Toolbar disableGutters sx={{ minHeight: 68 }}>
            <Typography
              variant="h4"
              component={Link}
              to="/"
              sx={{
                color: "primary.main",
                textDecoration: "none",
                mr: "auto",
                fontFamily: (t) => t.typography.h1.fontFamily,
              }}
            >
              EduPort
            </Typography>
            <Button component={Link} to="/" size="small" sx={{ textTransform: "none" }}>
              ← Home
            </Button>
          </Toolbar>
        </Container>
      </AppBar>

      <Container
        maxWidth="sm"
        sx={{
          py: { xs: 4, md: 6 },
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
        }}
      >
        <Card sx={{ width: "100%", maxWidth: 520 }}>
          <CardContent sx={{ p: { xs: 3, md: 4.5 } }}>
            <Typography variant="h2" component="h1" sx={{ fontSize: "1.75rem" }}>
              {isSignUp ? "Create your account" : "Welcome back"}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {isSignUp
                ? "Register as a Student, Head of Department, or Recruiter / HR."
                : "Sign in to continue your roadmap, portfolio, or institutional workspace."}
            </Typography>

            <Tabs
              value={mode}
              onChange={(_e, v: Mode) => setMode(v)}
              sx={{ mt: 2.5, "& .MuiTab-root": { textTransform: "none", fontWeight: 600 } }}
            >
              <Tab value="signin" label="Sign in" />
              <Tab value="signup" label="Create account" />
            </Tabs>

            {isSignUp ? <SignUpForm /> : <SignInForm />}
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
