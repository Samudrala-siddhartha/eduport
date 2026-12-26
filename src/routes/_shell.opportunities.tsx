import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import { addOpportunity, removeOpportunity, updateOpportunity, useEduData } from "@/lib/store";
import type { Opportunity } from "@/lib/types";

export const Route = createFileRoute("/_shell/opportunities")({
  head: () => ({
    meta: [
      { title: "Opportunities — EduPort" },
      {
        name: "description",
        content: "Track internships, jobs and applications you've saved or applied to.",
      },
      { property: "og:title", content: "Opportunities — EduPort" },
      {
        property: "og:description",
        content: "Track internships, jobs and applications you've saved or applied to.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OpportunitiesPage,
});

const STATUSES: Opportunity["status"][] = [
  "saved",
  "applied",
  "interviewing",
  "offer",
  "rejected",
  "closed",
];
const KINDS: Opportunity["kind"][] = ["internship", "job", "scholarship", "hackathon"];

function OpportunitiesPage() {
  const data = useEduData();
  const [title, setTitle] = useState("");
  const [org, setOrg] = useState("");
  const [kind, setKind] = useState<Opportunity["kind"]>("internship");
  const [location, setLocation] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sourceNote, setSourceNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    if (!title.trim() || !org.trim()) {
      setError("Title and organisation are required.");
      return;
    }
    if (!sourceNote.trim()) {
      setError("Note where you found this — EduPort never invents listings.");
      return;
    }
    setError(null);
    addOpportunity({
      title: title.trim(),
      org: org.trim(),
      kind,
      location: location.trim(),
      deadline: deadline || null,
      status: "saved",
      sourceNote: sourceNote.trim(),
      notes: "",
    });
    setTitle("");
    setOrg("");
    setLocation("");
    setDeadline("");
    setSourceNote("");
  };

  return (
    <Box>
      <PageHeader
        title="Opportunities"
        subtitle="Your own tracker — add roles you found, then follow them from saved to applied to offer."
      />

      <SectionCard title="Add an opportunity">
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              label="Role / title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              sx={{ flex: 1 }}
            />
            <TextField
              label="Organisation"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              sx={{ flex: 1 }}
            />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField
              select
              label="Type"
              value={kind}
              onChange={(e) => setKind(e.target.value as Opportunity["kind"])}
              sx={{ flex: 1 }}
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </TextField>
            <TextField
              label="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              sx={{ flex: 1 }}
            />
            <TextField
              label="Deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ flex: 1 }}
            />
          </Stack>
          <TextField
            label="Where did you find it? (required)"
            value={sourceNote}
            onChange={(e) => setSourceNote(e.target.value)}
            helperText="Provenance note — e.g. 'company careers page', 'referral from prof'."
          />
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
              Save to tracker
            </Button>
          </Box>
        </Stack>
        <VerifyNote>
          EduPort doesn't list job openings — every entry here is added by you with its source
          noted, so nothing is presented as a verified live listing.
        </VerifyNote>
      </SectionCard>

      <SectionCard title={`Tracker (${data.opportunities.length})`} sx={{ mt: 2.5 }}>
        {data.opportunities.length === 0 ? (
          <EmptyState
            title="Nothing tracked yet"
            body="Add the first role you're aiming at, then move it across the pipeline as you progress."
          />
        ) : (
          <List disablePadding>
            {data.opportunities.map((o) => (
              <ListItem
                key={o.id}
                disableGutters
                divider
                secondaryAction={
                  <IconButton
                    aria-label={`Remove ${o.title}`}
                    onClick={() => removeOpportunity(o.id)}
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
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
                        {o.title} · {o.org}
                      </Typography>
                      <Chip size="small" label={o.kind} variant="outlined" />
                    </Stack>
                  }
                  secondary={
                    <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                      {o.location || "Location not set"}
                      {o.deadline ? ` · deadline ${o.deadline}` : ""} · source: {o.sourceNote}
                    </Box>
                  }
                  slotProps={{ secondary: { component: "div" } }}
                />
                <TextField
                  select
                  size="small"
                  label="Status"
                  value={o.status}
                  onChange={(e) =>
                    updateOpportunity(o.id, { status: e.target.value as Opportunity["status"] })
                  }
                  sx={{ width: 140, mr: 6 }}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </TextField>
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>
    </Box>
  );
}
