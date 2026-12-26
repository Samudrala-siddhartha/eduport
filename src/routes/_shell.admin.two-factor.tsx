import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Alert from "@mui/material/Alert";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import QrCodeOutlined from "@mui/icons-material/QrCodeOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { useAuthUser, hasRole, useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/admin/two-factor")({
  head: () => ({
    meta: [
      { title: "Two-Factor Authentication — EduPort" },
      {
        name: "description",
        content: "Set up and manage two-factor authentication for your admin account.",
      },
    ],
  }),
  component: TwoFactorPage,
});

function TwoFactorPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();

  if (!hasRole(session?.roles ?? [], "admin")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to Admin accounts.
        </Typography>
      </Box>
    );
  }

  const [step, setStep] = useState<"setup" | "verify" | "complete">("setup");
  const [otp, setOtp] = useState("");
  const [secret, setSecret] = useState("");
  const [qrData, setQrData] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const generateSecret = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let result = "";
    for (let i = 0; i < 32; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setSecret(result);
    const email = session?.email ?? "";
    setQrData(
      `otpauth://totp/EduPort:${encodeURIComponent(email)}?secret=${result}&issuer=EduPort`
    );
    setStep("verify");
  };

  const verifyAndEnable = async () => {
    if (!otp || otp.length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/two-factor/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, token: otp }),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(result.error || "Verification failed. Please try again.");
        setLoading(false);
        return;
      }
      setSuccess("Two-factor authentication has been enabled successfully.");
      setStep("complete");
    } catch (err) {
      setError("An error occurred while enabling two-factor authentication.");
    } finally {
      setLoading(false);
    }
  };

  const resendSetup = () => {
    setStep("setup");
    setSecret("");
    setQrData("");
    setError(null);
    setSuccess(null);
  };

  const otpDigits = otp.padStart(6, "").split("");

  return (
    <Box>
      <PageHeader
        title="Two-Factor Authentication"
        subtitle="Secure your admin account with Google Authenticator or any TOTP app."
      />

      {!hasRole(session?.roles ?? [], "admin") && (
        <Alert severity="error">Admin access required for two-factor authentication.</Alert>
      )}

      {step === "setup" && (
        <SectionCard title="Set up Two-Factor Authentication">
          <Alert severity="info">
            Two-factor authentication is required for all admin accounts. Scan the QR code with
            Google Authenticator or any TOTP-compatible app, then enter the 6-digit code to verify.
          </Alert>
          <Box sx={{ textAlign: "center", my: 4 }}>
            <QrCodeOutlined sx={{ fontSize: 120, color: "primary.main" }} />
            <Typography variant="subtitle2" sx={{ mt: 2, color: "text.secondary" }}>
              Scan with your authenticator app
            </Typography>
          </Box>
          <Box sx={{ mt: 3, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              Or enter this setup key manually:
            </Typography>
            <Typography
              variant="body2"
              sx={{ mt: 1, fontFamily: "monospace", fontSize: 14, wordBreak: "break-all" }}
            >
              {secret || "Click Generate to create a setup key"}
            </Typography>
          </Box>
          <Box sx={{ mt: 4, display: "flex", justifyContent: "center", gap: 1 }}>
            <Button
              variant="outlined"
              onClick={resendSetup}
              disabled={loading}
              sx={{ textTransform: "none" }}
            >
              Regenerate Key
            </Button>
            <Button
              variant="contained"
              onClick={generateSecret}
              disabled={loading || Boolean(secret)}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              {loading ? "Generating…" : "Generate Setup Key"}
            </Button>
          </Box>
          {error && <Alert severity="error" sx={{ mt: 3 }}>{error}</Alert>}
        </SectionCard>
      )}

      {step === "verify" && (
        <SectionCard title="Verify Your Setup">
          <Alert severity="info">
            Open your authenticator app and enter the 6-digit code shown for your EduPort account.
          </Alert>
          <Box sx={{ textAlign: "center", my: 4 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, color: "text.secondary" }}>
              Verification Code
            </Typography>
            <Stack direction="row" spacing={1} sx={{ justifyContent: "center" }}>
              {otpDigits.map((digit, i) => (
                <TextField
                  key={i}
                  type="text"
                  value={digit}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, "").slice(0, 1);
                    setOtp((prev) => prev.substring(0, i) + val + prev.substring(i + 1));
                  }}
                  sx={{ width: 48, height: 48, textAlign: "center", fontSize: 24 }}
                />
              ))}
            </Stack>
          </Box>
          <Box sx={{ mt: 4, display: "flex", justifyContent: "center", gap: 1 }}>
            <Button
              variant="outlined"
              onClick={resendSetup}
              sx={{ textTransform: "none" }}
            >
              Back
            </Button>
            <Button
              variant="contained"
              onClick={verifyAndEnable}
              disabled={loading || otp.length !== 6}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              {loading ? "Verifying…" : "Enable 2FA"}
            </Button>
          </Box>
          {error && <Alert severity="error" sx={{ mt: 3 }}>{error}</Alert>}
        </SectionCard>
      )}

      {step === "complete" && (
        <SectionCard title="Two-Factor Authentication Enabled">
          <CheckCircleOutlined sx={{ fontSize: 64, color: "success.main", mb: 2 }} />
          <Typography variant="h5" sx={{ mb: 1 }}>
            Your account is now protected
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            You will need to enter a verification code from your authenticator app each time you
            sign in as an admin.
          </Typography>
          <Box sx={{ display: "flex", justifyContent: "center" }}>
            <Button
              component={Link}
              to="/_shell/admin/dashboard"
              variant="contained"
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Go to Admin Dashboard
            </Button>
          </Box>
          {success && <Alert severity="success" sx={{ mt: 3 }}>{success}</Alert>}
        </SectionCard>
      )}

      <SectionCard title="How It Works" sx={{ mt: 3 }}>
        <VerifyNote>
          Two-factor authentication uses time-based one-time passwords (TOTP). The secret is stored
          securely and never transmitted after setup. If you lose access to your authenticator app,
          contact a system administrator to reset your 2FA.
        </VerifyNote>
      </SectionCard>
    </Box>
  );
}
