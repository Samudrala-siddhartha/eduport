import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Grid from "@mui/material/Grid";

import { PageHeader, SectionCard } from "@/features/ui";
import { addRoadmap, todayISO, useEduData } from "@/lib/store";
import { ROLE_LIBRARY } from "@/lib/catalog";
import { buildRoadmap } from "@/lib/roadmap-engine";
import type { BudgetPreference } from "@/lib/types";

export const Route = createFileRoute("/_shell/roadmap/new")({
  head: () => ({
    meta: [
      { title: "Build Roadmap — EduPort" },
      { name: "description", content: "Create a realistic week-by-week learning roadmap." },
    ],
  }),
  component: NewRoadmapPage,
});

function NewRoadmapPage() {
  const data = useEduData();
  const navigate = useNavigate();

  const initialRole =
    ROLE_LIBRARY.find((r) => r.id === data.targetRoles[0]?.id) ?? ROLE_LIBRARY[0];

  const [roleId, setRoleId] = useState(initialRole?.id ?? "");
  const [durationWeeks, setDurationWeeks] = useState(12);
  const [weeklyHours, setWeeklyHours] = useState(8);
  const [budget, setBudget] = useState<BudgetPreference>("free-first");
  const [startDate, setStartDate] = useState(todayISO());
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    initialRole ? initialRole.requirements.map((req) => req.skill) : [],
  );
  const [error, setError] = useState<string | null>(null);

  const selectedRole = ROLE_LIBRARY.find((r) => r.id === roleId);

  const handleRoleChange = (nextId: string) => {
    setRoleId(nextId);
    const role = ROLE_LIBRARY.find((r) => r.id === nextId);
    if (role) {
      setSelectedTopics(role.requirements.map((req) => req.skill));
    }
  };

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  };

  const handleCreate = () => {
    if (!selectedRole || selectedTopics.length === 0) {
      setError("Pick a target role and at least one topic.");
      return;
    }
    setError(null);
    const proficiency: Record<string, number> = {};
    for (const s of data.skills) {
      proficiency[s.name] = s.level;
    }
    const roadmap = buildRoadmap({
      roleId: selectedRole.id,
      roleTitle: selectedRole.title,
      topics: selectedTopics,
      proficiency,
      durationWeeks: Math.max(2, durationWeeks),
      weeklyHours: Math.max(2, weeklyHours),
      budget,
      startDate,
    });
    addRoadmap(roadmap);
    void navigate({ to: "/roadmap" });
  };

  return (
    <Box>
      <PageHeader
        title="Build a learning roadmap"
        subtitle="Set your target role, pace, budget preference, and start date. EduPort checks feasibility honestly."
      />

      {error ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      ) : null}

      <SectionCard title="Plan parameters">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              select
              label="Target role"
              value={roleId}
              onChange={(e) => handleRoleChange(e.target.value)}
            >
              {ROLE_LIBRARY.map((r) => (
                <MenuItem key={r.id} value={r.id}>
                  {r.title}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Start date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Duration (weeks)"
              type="number"
              value={durationWeeks}
              onChange={(e) => setDurationWeeks(Number(e.target.value))}
              slotProps={{ htmlInput: { min: 2, max: 52 } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Study hours / week"
              type="number"
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              slotProps={{ htmlInput: { min: 2, max: 40 } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              select
              label="Budget preference"
              value={budget}
              onChange={(e) => setBudget(e.target.value as BudgetPreference)}
            >
              <MenuItem value="free-first">Free-first</MenuItem>
              <MenuItem value="mixed">Mixed</MenuItem>
              <MenuItem value="paid">Paid allowed</MenuItem>
            </TextField>
          </Grid>
        </Grid>

        {selectedRole ? (
          <Box sx={{ mt: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Topics to include ({selectedTopics.length})
            </Typography>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
              {selectedRole.requirements.map((req) => {
                const active = selectedTopics.includes(req.skill);
                return (
                  <Chip
                    key={req.skill}
                    label={req.skill}
                    color={active ? "primary" : "default"}
                    variant={active ? "filled" : "outlined"}
                    onClick={() => toggleTopic(req.skill)}
                  />
                );
              })}
            </Stack>
          </Box>
        ) : null}

        <Box sx={{ mt: 3 }}>
          <Button
            variant="contained"
            size="large"
            onClick={handleCreate}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Generate roadmap
          </Button>
        </Box>
      </SectionCard>
    </Box>
  );
}
