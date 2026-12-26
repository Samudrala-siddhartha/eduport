import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import LinearProgress from "@mui/material/LinearProgress";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Alert from "@mui/material/Alert";

import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";
import { addAssessment, useEduData } from "@/lib/store";
import { ROLE_LIBRARY } from "@/lib/catalog";
import { assessRole } from "@/lib/skill-gap";

export const Route = createFileRoute("/_shell/skill-gap")({
  head: () => ({
    meta: [
      { title: "Skill-Gap Analyzer — EduPort" },
      { name: "description", content: "Compare your rated skills against target role requirements." },
    ],
  }),
  component: SkillGapPage,
});

function SkillGapPage() {
  const data = useEduData();
  const [roleId, setRoleId] = useState(
    data.targetRoles[0]?.id ?? ROLE_LIBRARY[0]?.id ?? "",
  );

  const latest = data.assessments[0] ?? null;

  const runAnalysis = () => {
    const result = assessRole(roleId, data.skills);
    if (result) {
      addAssessment(result);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Skill-gap analyzer"
        subtitle="Compare your rated skills with commonly listed entry-level expectations for your target role."
        action={
          <Button
            component={Link}
            to="/roadmap/new"
            variant="outlined"
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Build roadmap
          </Button>
        }
      />

      <SectionCard title="Run an assessment" sx={{ mb: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            select
            size="small"
            label="Target role"
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            sx={{ flex: 1 }}
          >
            {ROLE_LIBRARY.map((r) => (
              <MenuItem key={r.id} value={r.id}>
                {r.title}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            onClick={runAnalysis}
            disabled={!roleId}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Analyze gaps
          </Button>
        </Stack>
      </SectionCard>

      {!latest ? (
        <SectionCard>
          <EmptyState
            title="No assessment yet"
            body="Select a target role and run an analysis to see your explainable readiness score and skill gaps."
          />
        </SectionCard>
      ) : (
        <SectionCard title={`${latest.roleTitle} — Readiness: ${latest.readiness}%`}>
          <LinearProgress
            variant="determinate"
            value={latest.readiness}
            sx={{ height: 10, borderRadius: 5, mb: 2 }}
          />
          <Stack spacing={0.75} sx={{ mb: 2.5 }}>
            {latest.readinessExplainer.map((line, i) => (
              <Alert key={i} severity="info" variant="outlined">
                {line}
              </Alert>
            ))}
          </Stack>
          <List disablePadding>
            {latest.items.map((item) => (
              <ListItem key={item.skill} disableGutters divider>
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{item.skill}</Typography>
                      <Chip
                        size="small"
                        label={item.gap === 0 ? "Meets bar" : `Gap: ${item.gap}`}
                        color={item.gap === 0 ? "success" : item.gap <= 1 ? "warning" : "error"}
                        variant="outlined"
                      />
                    </Stack>
                  }
                  secondary={`Current: ${item.current}/5 · Required: ${item.required}/5 — ${item.recommendation}`}
                />
              </ListItem>
            ))}
          </List>
          <VerifyNote>
            Readiness estimates compare self-reported ratings against the EduPort role library and
            should be verified against live job postings.
          </VerifyNote>
        </SectionCard>
      )}
    </Box>
  );
}
