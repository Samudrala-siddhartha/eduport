import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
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
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/lib/store";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — EduPort" },
      { name: "description", content: "Choose a new password for your EduPort account." },
      { property: "og:title", content: "Set a new password — EduPort" },
      { property: "og:description", content: "Choose a new password for your EduPort account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { ready, user } = useAuthUser();
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Recovery links sign the user in automatically (Supabase handles the
  // hash fragment). No current_password is sent on this page — recovery
  // sessions are exempt.
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    await navigate({ to: "/dashboard" });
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
              Set a new password
            </Typography>

            {!ready ? (
              <Alert severity="info" sx={{ mt: 3 }}>
                Checking your reset link…
              </Alert>
            ) : !user ? (
              <>
                <Alert severity="warning" sx={{ mt: 3 }}>
                  This reset link has expired or isn't valid. Request a new one and try again.
                </Alert>
                <Button
                  variant="text"
                  size="small"
                  component={Link}
                  to="/forgot-password"
                  sx={{ mt: 2, textTransform: "none" }}
                >
                  Request a new link
                </Button>
              </>
            ) : (
              <form onSubmit={submit} noValidate>
                {error ? (
                  <Alert severity="error" sx={{ mt: 3 }}>
                    {error}
                  </Alert>
                ) : null}
                <TextField
                  label="New password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  fullWidth
                  sx={{ mt: 3 }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
                  label="Confirm new password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  fullWidth
                  sx={{ mt: 2 }}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={busy}
                  sx={{ mt: 3, textTransform: "none", fontWeight: 600 }}
                >
                  Save new password
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
