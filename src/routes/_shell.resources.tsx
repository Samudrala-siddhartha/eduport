import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import MuiLink from "@mui/material/Link";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import OpenInNewOutlined from "@mui/icons-material/OpenInNewOutlined";

import { PageHeader, SectionCard, VerifyNote } from "@/features/ui";
import { RESOURCE_CATALOG } from "@/lib/catalog";
import { useEduData } from "@/lib/store";

export const Route = createFileRoute("/_shell/resources")({
  head: () => ({
    meta: [
      { title: "Resources — EduPort" },
      {
        name: "description",
        content: "Curated learning resources matched to your topics and budget preference.",
      },
      { property: "og:title", content: "Resources — EduPort" },
      {
        property: "og:description",
        content: "Curated learning resources matched to your topics and budget preference.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResourcesPage,
});

function ResourcesPage() {
  const data = useEduData();
  const [query, setQuery] = useState("");
  const [cost, setCost] = useState<"all" | "free" | "paid" | "varies">("all");

  const roadmapTopics = new Set(data.roadmaps.flatMap((r) => r.topics.map((t) => t.name)));
  const roleSkills = new Set(
    data.targetRoles.flatMap((r) =>
      RESOURCE_CATALOG.filter((res) => res.topics.length > 0).flatMap(() => [] as string[]),
    ),
  );

  const filtered = RESOURCE_CATALOG.filter((r) => {
    const matchesQuery =
      !query.trim() ||
      r.title.toLowerCase().includes(query.toLowerCase()) ||
      r.provider.toLowerCase().includes(query.toLowerCase()) ||
      r.topics.some((t) => t.toLowerCase().includes(query.toLowerCase()));
    const matchesCost = cost === "all" || r.cost === cost;
    return matchesQuery && matchesCost;
  });

  return (
    <Box>
      <PageHeader
        title="Resources"
        subtitle="A curated catalogue of courses, books, docs and practice sites — matched to your roadmap topics where possible."
      />

      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2.5 }}>
        <TextField
          label="Search topics, titles, providers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ flex: 1 }}
        />
        <ToggleButtonGroup
          value={cost}
          exclusive
          onChange={(_e, v: "all" | "free" | "paid" | "varies" | null) => v && setCost(v)}
          sx={{ alignSelf: { sm: "center" } }}
        >
          <ToggleButton value="all" sx={{ textTransform: "none" }}>
            All
          </ToggleButton>
          <ToggleButton value="free" sx={{ textTransform: "none" }}>
            Free
          </ToggleButton>
          <ToggleButton value="paid" sx={{ textTransform: "none" }}>
            Paid
          </ToggleButton>
          <ToggleButton value="varies" sx={{ textTransform: "none" }}>
            Varies
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {roadmapTopics.size > 0 || roleSkills.size > 0 ? (
        <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5, mb: 2 }}>
          <Typography variant="caption" color="text.secondary" sx={{ mr: 1, alignSelf: "center" }}>
            Your topics:
          </Typography>
          {[...roadmapTopics].slice(0, 8).map((t) => (
            <Chip key={t} size="small" label={t} onClick={() => setQuery(t)} variant="outlined" />
          ))}
        </Stack>
      ) : null}

      <SectionCard title={`Catalogue (${filtered.length})`}>
        <Stack spacing={1}>
          {filtered.map((r) => (
            <Stack
              key={r.id}
              direction={{ xs: "column", sm: "row" }}
              sx={{
                py: 1.5,
                borderTop: "1px solid",
                borderColor: "divider",
                gap: 1,
                justifyContent: "space-between",
              }}
            >
              <Box sx={{ flex: 1 }}>
                <Stack
                  direction="row"
                  spacing={0.75}
                  sx={{ alignItems: "center", flexWrap: "wrap" }}
                >
                  <MuiLink
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    underline="hover"
                    color="text.primary"
                    sx={{
                      fontWeight: 600,
                      fontSize: 14,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.5,
                    }}
                  >
                    {r.title}
                    <OpenInNewOutlined aria-hidden="true" sx={{ fontSize: 16 }} />
                  </MuiLink>
                  <Typography variant="body2" color="text.secondary">
                    · {r.provider}
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
                  <Chip size="small" label={r.kind} variant="outlined" />
                  {r.topics.slice(0, 4).map((t) => (
                    <Chip key={t} size="small" label={t} variant="outlined" />
                  ))}
                </Stack>
              </Box>
              <Chip
                size="small"
                label={r.cost === "free" ? "Free" : r.cost === "paid" ? "Paid" : "Varies"}
                color={r.cost === "free" ? "success" : "default"}
                variant="outlined"
                sx={{ alignSelf: { sm: "center" } }}
              />
            </Stack>
          ))}
        </Stack>
        <VerifyNote>
          Availability and terms change — always check the provider's site before enrolling. EduPort
          never shows price amounts or claims a listing is current.
        </VerifyNote>
      </SectionCard>
    </Box>
  );
}
