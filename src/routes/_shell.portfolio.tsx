import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Tooltip from "@mui/material/Tooltip";
import LinkOff from "@mui/icons-material/LinkOff";
import ContentCopy from "@mui/icons-material/ContentCopy";
import OpenInNew from "@mui/icons-material/OpenInNew";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import {
  createShareLink,
  ensurePortfolio,
  hasRole,
  isShareValid,
  removeEvidence,
  revokeShareLink,
  updatePortfolio,
  useAuthUser,
  useEduData,
} from "@/lib/store";
import { isValidShareToken, shareUrl } from "@/lib/share";

export const Route = createFileRoute("/_shell/portfolio")({
  head: () => ({
    meta: [
      { title: "Portfolio — EduPort" },
      {
        name: "description",
        content: "Assemble your public portfolio from your profile, skills and evidence.",
      },
      { property: "og:title", content: "Portfolio — EduPort" },
      {
        property: "og:description",
        content: "Assemble your public portfolio from your profile, skills and evidence.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PortfolioPage,
});

function PortfolioPage() {
  const { user: session } = useAuthUser();
  if (!hasRole(session?.roles ?? [], "student")) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">
          Access restricted to Student accounts.
        </Typography>
      </Box>
    );
  }
  return <PortfolioPageContent />;
}

function PortfolioPageContent() {
  const data = useEduData();

  const [about, setAbout] = useState("");
  const [shareLabel, setShareLabel] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!data.ready) return;
    ensurePortfolio(
      `${data.profile?.fullName ?? "My"} portfolio`,
      `portfolio-${Date.now().toString(36)}`,
    );
  }, [data.ready, data.profile?.fullName]);

  const portfolio = data.portfolio;

  useEffect(() => {
    if (portfolio) setAbout(portfolio.sections.find((s) => s.type === "about")?.content ?? "");
  }, [portfolio?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!portfolio) return null;

  const toggleSection = (id: string, enabled: boolean) => {
    updatePortfolio({
      sections: portfolio.sections.map((s) => (s.id === id ? { ...s, enabled } : s)),
    });
  };
  const saveAbout = () => {
    updatePortfolio({
      sections: portfolio.sections.map((s) => (s.type === "about" ? { ...s, content: about } : s)),
    });
  };

  const activeShares = portfolio.shareLinks.filter((l) => isShareValid(l));

  return (
    <Box>
      <PageHeader
        title="Portfolio"
        subtitle="Bring your profile, skills, projects and evidence together in one portfolio."
      />

      <SectionCard title="About">
        <TextField
          label="About you"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          multiline
          minRows={3}
          fullWidth
          helperText="Shown at the top of your portfolio page."
        />
        <Box sx={{ mt: 2 }}>
          <Button
            variant="contained"
            onClick={saveAbout}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Save
          </Button>
        </Box>
      </SectionCard>

      <SectionCard title="Sections" sx={{ mt: 2.5 }}>
        <Stack spacing={1}>
          {portfolio.sections
            .filter((s) => s.type !== "about")
            .map((section) => (
              <Stack
                key={section.id}
                direction="row"
                sx={{
                  alignItems: "center",
                  justifyContent: "space-between",
                  py: 1,
                  borderTop: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{section.title}</Typography>
                <FormControlLabel
                  control={
                    <Switch
                      checked={section.enabled}
                      onChange={(e) => toggleSection(section.id, e.target.checked)}
                    />
                  }
                  label={section.enabled ? "Included" : "Hidden"}
                  slotProps={{ typography: { variant: "caption", color: "text.secondary" } }}
                />
              </Stack>
            ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          Skills, projects, experience, education and evidence come straight from your profile and
          vault — edit them there.
        </Typography>
      </SectionCard>

      <SectionCard title={`Share records (${activeShares.length} active)`} sx={{ mt: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2 }}>
          <TextField
            label="Label (e.g. recruiter application)"
            value={shareLabel}
            onChange={(e) => setShareLabel(e.target.value)}
            sx={{ flex: 1 }}
          />
          <Button
            variant="contained"
            disabled={!shareLabel.trim() || !data.ready}
            onClick={() => {
              createShareLink(shareLabel.trim());
              setShareLabel("");
            }}
            sx={{ textTransform: "none", fontWeight: 600, alignSelf: { sm: "center" } }}
          >
            Create link (7 days)
          </Button>
        </Stack>
        {portfolio.shareLinks.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No share records yet. Records default to 7 days and can be revoked at any time.
          </Typography>
        ) : (
          <List disablePadding>
            {portfolio.shareLinks.map((link) => {
              const valid = isShareValid(link);
              const legacy = !isValidShareToken(link.id);
              const url = shareUrl(link.id);
              return (
                <ListItem
                  key={link.id}
                  disableGutters
                  divider
                  sx={{ alignItems: "flex-start", flexWrap: "wrap" }}
                  secondaryAction={
                    <Stack
                      direction="row"
                      spacing={0.5}
                      sx={{ position: "absolute", right: 0, top: 8 }}
                    >
                      {valid && (
                        <>
                          <Tooltip title="Copy public link">
                            <IconButton
                              aria-label={`Copy link for ${link.label}`}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(url);
                                  setCopiedId(link.id);
                                  window.setTimeout(
                                    () => setCopiedId((c) => (c === link.id ? null : c)),
                                    2000,
                                  );
                                } catch {
                                  setCopiedId(null);
                                }
                              }}
                            >
                              <ContentCopy fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Open public preview">
                            <IconButton
                              aria-label={`Open preview for ${link.label}`}
                              component="a"
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <OpenInNew fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                      {!link.revoked && (
                        <Tooltip title="Revoke">
                          <IconButton
                            aria-label={`Revoke ${link.label}`}
                            onClick={() => revokeShareLink(link.id)}
                            edge="end"
                          >
                            <LinkOff fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                  }
                >
                  <ListItemText
                    primary={
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center", flexWrap: "wrap", pr: 12 }}
                      >
                        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{link.label}</Typography>
                        <Chip
                          size="small"
                          label={
                            link.revoked
                              ? "Revoked"
                              : legacy
                                ? "Legacy — recreate"
                                : valid
                                  ? "Active"
                                  : "Expired"
                          }
                          color={link.revoked || !valid ? "default" : "success"}
                          variant="outlined"
                        />
                        {copiedId === link.id && (
                          <Chip size="small" label="Copied" color="primary" variant="outlined" />
                        )}
                      </Stack>
                    }
                    secondary={
                      <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                        <Typography
                          component="span"
                          variant="caption"
                          sx={{
                            fontFamily: "monospace",
                            wordBreak: "break-all",
                            color: valid ? "text.primary" : "text.secondary",
                          }}
                        >
                          {valid ? url : `${url} (inactive)`}
                        </Typography>
                        <Typography
                          component="span"
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block" }}
                        >
                          Expires {new Date(link.expiresAt).toLocaleString()} · created{" "}
                          {new Date(link.createdAt).toLocaleDateString()}
                        </Typography>
                      </Box>
                    }
                  />
                </ListItem>
              );
            })}
          </List>
        )}
      </SectionCard>

      <SectionCard title="Evidence referenced" sx={{ mt: 2.5 }}>
        {data.evidence.length === 0 ? (
          <EmptyState
            title="No evidence yet"
            body="Add items to your vault and they'll appear here as portfolio proof."
          />
        ) : (
          <Stack spacing={1}>
            {data.evidence.slice(0, 6).map((item) => (
              <Stack
                key={item.id}
                direction="row"
                sx={{ justifyContent: "space-between", alignItems: "center" }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {item.title}{" "}
                  <Box component="span" sx={{ fontWeight: 400, color: "text.secondary" }}>
                    · {item.kind}
                  </Box>
                </Typography>
                <Button
                  size="small"
                  onClick={() => removeEvidence(item.id)}
                  sx={{ textTransform: "none", minWidth: 0 }}
                >
                  Remove from vault
                </Button>
              </Stack>
            ))}
          </Stack>
        )}
        <VerifyNote>
          Share links default to 7 days, are view-only, and can be revoked at any time. The public
          page shows only the sections you enabled — never your email, phone, files or storage
          paths.
        </VerifyNote>
      </SectionCard>
    </Box>
  );
}
