// Shared MUI building blocks for EduPort screens. All styling via sx/theme
// tokens — no Tailwind utilities in EduPort components.

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Alert from "@mui/material/Alert";
import type { SxProps, Theme } from "@mui/material/styles";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: "column", sm: "row" }}
      sx={{ mb: 3, gap: 2, alignItems: { sm: "flex-start" }, justifyContent: "space-between" }}
    >
      <Box>
        <Typography variant="h2" component="h1" sx={{ fontSize: { xs: "1.6rem", md: "2rem" } }}>
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {action ? (
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
          {action}
        </Stack>
      ) : null}
    </Stack>
  );
}

export function SectionCard({
  title,
  children,
  action,
  sx,
}: {
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  sx?: SxProps<Theme>;
}) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, ...sx }}>
      {title || action ? (
        <Stack
          direction="row"
          sx={{ mb: 2, alignItems: "center", justifyContent: "space-between" }}
        >
          {title ? (
            <Typography variant="h4" component="h2" sx={{ fontSize: "1.05rem" }}>
              {title}
            </Typography>
          ) : (
            <Box />
          )}
          {action}
        </Stack>
      ) : null}
      {children}
    </Paper>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
      <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.4 }}>
        {label}
      </Typography>
      <Typography
        variant="h3"
        sx={{ fontSize: "1.7rem", fontFamily: (t) => t.typography.h1.fontFamily }}
      >
        {value}
      </Typography>
      {hint ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {hint}
        </Typography>
      ) : null}
    </Paper>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <Box sx={{ textAlign: "center", py: 6, px: 2 }}>
      <Typography variant="h4" component="h2" sx={{ fontSize: "1.2rem" }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: 460, mx: "auto" }}>
        {body}
      </Typography>
      {action ? (
        <Box sx={{ mt: 3, display: "flex", justifyContent: "center", gap: 1.5 }}>{action}</Box>
      ) : null}
    </Box>
  );
}

// Spec rule: sourced facts carry an explicit verification note, never presented as verified.
export function VerifyNote({ children }: { children: ReactNode }) {
  return (
    <Alert severity="info" variant="outlined" icon={false} sx={{ mt: 2 }}>
      <Typography variant="caption" color="text.secondary">
        {children}
      </Typography>
    </Alert>
  );
}
