import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — EduPort" },
      { name: "description", content: "Request a password reset link for your EduPort account." },
      { property: "og:title", content: "Reset your password — EduPort" },
      {
        property: "og:description",
        content: "Request a password reset link for your EduPort account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (err) setError(err.message);
    else setSent(true);
  };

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
          </Toolbar>
        </Container>
      </AppBar>

      <Container
        maxWidth="sm"
        sx={{
          py: { xs: 4, md: 8 },
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
        }}
      >
        <Card sx={{ width: "100%", maxWidth: 480 }}>
          <CardContent sx={{ p: { xs: 3, md: 5 } }}>
            <Typography variant="h2" component="h1" sx={{ fontSize: "1.75rem" }}>
              Reset your password
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Enter the email you signed up with and we'll send you a reset link.
            </Typography>

            {sent ? (
              <Alert severity="success" sx={{ mt: 3 }}>
                If an account exists for {email}, a reset link is on its way. Check your inbox.
              </Alert>
            ) : (
              <form onSubmit={submit} noValidate>
                {error ? (
                  <Alert severity="error" sx={{ mt: 3 }}>
                    {error}
                  </Alert>
                ) : null}
                <TextField
                  label="Email"
                  type="email"
                  autoComplete="email"
                  fullWidth
                  sx={{ mt: 3 }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={busy}
                  startIcon={busy ? <CircularProgress size={18} color="inherit" /> : undefined}
                  sx={{ mt: 3, textTransform: "none", fontWeight: 600 }}
                >
                  Send reset link
                </Button>
              </form>
            )}

            <Box sx={{ textAlign: "center", mt: 3 }}>
              <Button
                variant="text"
                size="small"
                component={Link}
                to="/auth"
                sx={{ textTransform: "none" }}
              >
                Back to sign in
              </Button>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
