import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";

import { PageHeader, SectionCard, EmptyState } from "@/features/ui";
import {
  addSkill,
  addTargetRole,
  removeSkill,
  removeTargetRole,
  updateSkillLevel,
  useEduData,
} from "@/lib/store";
import { ROLE_LIBRARY, SKILL_CATALOG } from "@/lib/catalog";
import type { ProficiencyLevel } from "@/lib/types";

export const Route = createFileRoute("/_shell/skills")({
  head: () => ({
    meta: [
      { title: "Skills & Target Roles — EduPort" },
      { name: "description", content: "Manage your skills inventory and career target roles." },
    ],
  }),
  component: SkillsPage,
});

const LEVELS: { value: ProficiencyLevel; label: string }[] = [
  { value: 1, label: "1 — Beginner" },
  { value: 2, label: "2 — Elementary" },
  { value: 3, label: "3 — Intermediate" },
  { value: 4, label: "4 — Proficient" },
  { value: 5, label: "5 — Expert" },
];

function SkillsPage() {
  const data = useEduData();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Web");
  const [level, setLevel] = useState<ProficiencyLevel>(2);
  const [selectedRoleId, setSelectedRoleId] = useState(ROLE_LIBRARY[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  const categories = [...new Set(SKILL_CATALOG.map((s) => s.category))];

  const handleAddSkill = () => {
    if (!name.trim()) {
      setError("Enter a skill name.");
      return;
    }
    setError(null);
    addSkill({ name: name.trim(), category, level, source: "self" });
    setName("");
  };

  const handleAddRole = () => {
    const role = ROLE_LIBRARY.find((r) => r.id === selectedRoleId);
    if (!role) return;
    addTargetRole(role.id, role.title);
  };

  return (
    <Box>
      <PageHeader
        title="Skills & target roles"
        subtitle="Rate your current skills honestly and pick the target roles driving your skill-gap analysis."
      />

      <SectionCard title={`Target roles (${data.targetRoles.length})`} sx={{ mb: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 2 }}>
          <TextField
            select
            size="small"
            label="Role library"
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
            sx={{ flex: 1 }}
          >
            {ROLE_LIBRARY.map((r) => (
              <MenuItem key={r.id} value={r.id}>
                {r.title} ({r.family})
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            onClick={handleAddRole}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Add target role
          </Button>
        </Stack>
        {data.targetRoles.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No target roles selected yet.
          </Typography>
        ) : (
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
            {data.targetRoles.map((r) => (
              <Chip
                key={r.id}
                label={r.title}
                onDelete={() => removeTargetRole(r.id)}
                color="primary"
                variant="outlined"
              />
            ))}
          </Stack>
        )}
      </SectionCard>

      <SectionCard title="Add a skill" sx={{ mb: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            size="small"
            label="Skill name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            sx={{ flex: 2 }}
          />
          <TextField
            select
            size="small"
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            sx={{ flex: 1 }}
          >
            {categories.map((cat) => (
              <MenuItem key={cat} value={cat}>
                {cat}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Level"
            value={level}
            onChange={(e) => setLevel(Number(e.target.value) as ProficiencyLevel)}
            sx={{ flex: 1 }}
          >
            {LEVELS.map((l) => (
              <MenuItem key={l.value} value={l.value}>
                {l.label}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            onClick={handleAddSkill}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Add
          </Button>
        </Stack>
        {error ? (
          <Typography variant="caption" color="error" sx={{ mt: 1, display: "block" }}>
            {error}
          </Typography>
        ) : null}
      </SectionCard>

      <SectionCard title={`Your skills (${data.skills.length})`}>
        {data.skills.length === 0 ? (
          <EmptyState
            title="No skills rated yet"
            body="Add skills manually above or run onboarding to populate your initial inventory."
          />
        ) : (
          <List disablePadding>
            {data.skills.map((s) => (
              <ListItem
                key={s.id}
                disableGutters
                divider
                secondaryAction={
                  <IconButton aria-label={`Remove ${s.name}`} onClick={() => removeSkill(s.id)}>
                    <DeleteOutline />
                  </IconButton>
                }
              >
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{s.name}</Typography>
                      <Chip size="small" label={s.category} variant="outlined" />
                      <Chip size="small" label={s.source} />
                    </Stack>
                  }
                />
                <TextField
                  select
                  size="small"
                  label="Level"
                  value={s.level}
                  onChange={(e) =>
                    updateSkillLevel(s.id, Number(e.target.value) as ProficiencyLevel)
                  }
                  sx={{ width: 165, mr: 5 }}
                >
                  {LEVELS.map((l) => (
                    <MenuItem key={l.value} value={l.value}>
                      {l.label}
                    </MenuItem>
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
