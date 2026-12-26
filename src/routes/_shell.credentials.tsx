import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import { addCredential, removeCredential, useEduData } from "@/lib/store";
import type { CredentialRecord } from "@/lib/types";

export const Route = createFileRoute("/_shell/credentials")({
  head: () => ({
    meta: [
      { title: "Credentials — EduPort" },
      { name: "description", content: "Track credentials and two-level institutional verification." },
    ],
  }),
  component: CredentialsPage,
});

const KINDS: CredentialRecord["kind"][] = ["course", "certification", "degree", "badge"];

function CredentialsPage() {
  const data = useEduData();
  const [name, setName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [kind, setKind] = useState<CredentialRecord["kind"]>("course");
  const [issuedOn, setIssuedOn] = useState("");
  const [credentialId, setCredentialId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    if (!name.trim() || !issuer.trim()) {
      setError("Name and issuer are required.");
      return;
    }
    setError(null);
    addCredential({
      name: name.trim(),
      issuer: issuer.trim(),
      kind,
      issuedOn: issuedOn || null,
      credentialId: credentialId.trim(),
      verification: "unverified",
      verificationNote:
        "Added by you — EduPort cannot confirm this credential until verified with the issuer.",
    });
    setName("");
    setIssuer("");
    setIssuedOn("");
    setCredentialId("");
  };

  return (
    <Box>
      <PageHeader
        title="Credentials"
        subtitle="Record what you've earned. Verification status stays honest — unverified until proven."
      />

      <SectionCard title="Add a credential">
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              sx={{ flex: 1 }}
            />
            <TextField
              label="Issuer"
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              sx={{ flex: 1 }}
            />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              select
              label="Kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as CredentialRecord["kind"])}
              sx={{ flex: 1 }}
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </TextField>
            <TextField
              label="Issued on"
              type="date"
              value={issuedOn}
              onChange={(e) => setIssuedOn(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ flex: 1 }}
            />
            <TextField
              label="Credential ID (optional)"
              value={credentialId}
              onChange={(e) => setCredentialId(e.target.value)}
              sx={{ flex: 1 }}
            />
          </Stack>
          {error ? (
            <Typography variant="body2" color="error">
              {error}
            </Typography>
          ) : null}
          <Box>
            <Button
              variant="contained"
              onClick={add}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Add credential
            </Button>
          </Box>
        </Stack>
      </SectionCard>

      <SectionCard title={`Your credentials (${data.credentials.length})`} sx={{ mt: 2.5 }}>
        {data.credentials.length === 0 ? (
          <EmptyState
            title="Nothing recorded yet"
            body="Add courses you finished, certifications you earned, or your degree — each keeps its own verification status."
          />
        ) : (
          <List disablePadding>
            {data.credentials.map((c) => (
              <ListItem
                key={c.id}
                disableGutters
                divider
                secondaryAction={
                  <IconButton
                    aria-label={`Remove ${c.name}`}
                    onClick={() => removeCredential(c.id)}
                    edge="end"
                  >
                    <DeleteOutline />
                  </IconButton>
                }
              >
                <ListItemText
                  primary={
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: "center", flexWrap: "wrap" }}
                    >
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{c.name}</Typography>
                      <Chip size="small" label={c.kind} variant="outlined" />
                      <Chip
                        size="small"
                        label={c.verification}
                        color={
                          c.verification === "verified"
                            ? "success"
                            : c.verification === "pending"
                              ? "warning"
                              : "default"
                        }
                        variant="outlined"
                      />
                    </Stack>
                  }
                  secondary={
                    <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                      {c.issuer}
                      {c.issuedOn ? ` · issued ${c.issuedOn}` : " · issue date not set"}
                      {c.credentialId ? ` · ID ${c.credentialId}` : ""}
                    </Box>
                  }
                  slotProps={{ secondary: { component: "div" } }}
                />
                <Chip
                  size="small"
                  label={
                    c.verification === "verified"
                      ? "Institutionally verified"
                      : c.verification === "pending"
                        ? "Pending HOD review"
                        : "Self-reported (unverified)"
                  }
                  color={
                    c.verification === "verified"
                      ? "success"
                      : c.verification === "pending"
                        ? "warning"
                        : "default"
                  }
                  variant="outlined"
                  sx={{ mr: 6 }}
                />
              </ListItem>
            ))}
          </List>
        )}
        <VerifyNote>
          EduPort distinguishes learning, completion, assessment and an actual certification. A
          finished course is not a certification — status here stays "unverified" until you or the
          issuer confirm it.
        </VerifyNote>
      </SectionCard>
    </Box>
  );
}
