import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stepper from "@mui/material/Stepper";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stack from "@mui/material/Stack";
import MenuItem from "@mui/material/MenuItem";
import Chip from "@mui/material/Chip";
import Slider from "@mui/material/Slider";
import Autocomplete from "@mui/material/Autocomplete";

import { PageHeader, SectionCard } from "@/features/ui";
import { SKILL_CATALOG, ROLE_LIBRARY, ROLE_LIBRARY_NOTE } from "@/lib/catalog";
import { completeOnboarding, useEduData } from "@/lib/store";
import type { Skill } from "@/lib/types";

export const Route = createFileRoute("/_shell/onboarding")({
  head: () => ({
    meta: [
      { title: "Onboarding — EduPort" },
      {
        name: "description",
        content: "Set up your profile, skills, and target role in a few short steps.",
      },
      { property: "og:title", content: "Onboarding — EduPort" },
      {
        property: "og:description",
        content: "Set up your profile, skills, and target role in a few short steps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OnboardingPage,
});

const STEPS = ["About you", "Education", "Rate your skills", "Target role"];

function OnboardingPage() {
  const navigate = useNavigate();
  const data = useEduData();
  const [step, setStep] = useState(0);

  const [fullName, setFullName] = useState(data.profile?.fullName ?? "");
  const [headline, setHeadline] = useState(data.profile?.headline ?? "");
  const [college, setCollege] = useState(data.profile?.college ?? "");
  const [graduationYear, setGraduationYear] = useState(data.profile?.graduationYear ?? "");
  const [location, setLocation] = useState(data.profile?.location ?? "");

  const [institution, setInstitution] = useState("");
  const [degree, setDegree] = useState("");
  const [field, setField] = useState("");
  const [endYear, setEndYear] = useState("");

  const [picked, setPicked] = useState<string[]>([]);
  const [levels, setLevels] = useState<Record<string, number>>({});

  const [roleId, setRoleId] = useState("");

  const profileOk = fullName.trim().length >= 2 && college.trim().length > 0;
  const educationOk = institution.trim().length > 0 && degree.trim().length > 0;
  const skillsOk = picked.length >= 3;
  const roleOk = roleId !== "";

  const finish = () => {
    const skills = picked.map((name) => {
      const cat = SKILL_CATALOG.find((s) => s.name === name)?.category ?? "General";
      return {
        name,
        category: cat,
        level: (levels[name] ?? 2) as Skill["level"],
        source: "self" as const,
      };
    });
    const roleTitle = ROLE_LIBRARY.find((r) => r.id === roleId)?.title ?? roleId;
    completeOnboarding(
      { fullName, headline, college, graduationYear, location },
      skills,
      roleId,
      roleTitle,
      institution.trim()
        ? {
            institution,
            degree,
            field,
            startYear: "",
            endYear,
            grade: "",
          }
        : undefined,
    );
    void navigate({ to: "/dashboard" });
  };

  return (
    <Box>
      <PageHeader
        title="Set up your journey"
        subtitle="Four short steps. You can change everything later from your profile and skills pages."
      />
      <SectionCard>
        <Stepper activeStep={step} sx={{ mb: 4 }}>
          {STEPS.map((s) => (
            <Step key={s}>
              <StepLabel sx={{ "& .MuiStepLabel-label": { fontSize: 13 } }}>{s}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {step === 0 && (
          <Stack spacing={2}>
            <TextField
              label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <TextField
              label="Headline"
              placeholder="e.g. Final-year CS student who loves building interfaces"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
            <TextField
              label="College / university"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField
                label="Graduation year"
                value={graduationYear}
                onChange={(e) => setGraduationYear(e.target.value)}
                sx={{ flex: 1 }}
              />
              <TextField
                label="Location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                sx={{ flex: 1 }}
              />
            </Stack>
          </Stack>
        )}

        {step === 1 && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Add your current or most recent program. More entries can be added later.
            </Typography>
            <TextField
              label="Institution"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField
                label="Degree"
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                sx={{ flex: 1 }}
              />
              <TextField
                label="Field of study"
                value={field}
                onChange={(e) => setField(e.target.value)}
                sx={{ flex: 1 }}
              />
            </Stack>
            <TextField
              label="Expected end year"
              value={endYear}
              onChange={(e) => setEndYear(e.target.value)}
              sx={{ maxWidth: 240 }}
            />
          </Stack>
        )}

        {step === 2 && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Pick at least 3 skills and rate your level honestly — the gap analysis and roadmap
              depend on it.
            </Typography>
            <Autocomplete
              multiple
              options={SKILL_CATALOG.map((s) => s.name)}
              value={picked}
              onChange={(_e, v) => setPicked(v)}
              renderInput={(params) => (
                <TextField {...params} label="Skills" placeholder="Search skills" />
              )}
            />
            {picked.map((name) => (
              <Box key={name}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {name}
                </Typography>
                <Slider
                  min={1}
                  max={5}
                  step={1}
                  marks
                  value={levels[name] ?? 2}
                  onChange={(_e, v) => setLevels((l) => ({ ...l, [name]: v as number }))}
                  valueLabelDisplay="auto"
                  valueLabelFormat={(v) =>
                    ["", "New", "Beginner", "Developing", "Comfortable", "Strong"][v]
                  }
                  sx={{ maxWidth: 420 }}
                />
              </Box>
            ))}
          </Stack>
        )}

        {step === 3 && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Choose the role you're working toward. The requirement library is used for gap
              analysis and roadmap planning.
            </Typography>
            <TextField
              select
              label="Target role"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
            >
              {ROLE_LIBRARY.map((r) => (
                <MenuItem key={r.id} value={r.id}>
                  {r.title} — {r.family}
                </MenuItem>
              ))}
            </TextField>
            <Typography variant="caption" color="text.secondary">
              {ROLE_LIBRARY_NOTE}
            </Typography>
          </Stack>
        )}

        <Stack direction="row" spacing={1.5} sx={{ mt: 4, justifyContent: "space-between" }}>
          <Button
            disabled={step === 0}
            onClick={() => setStep((s) => s - 1)}
            sx={{ textTransform: "none" }}
          >
            Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button
              variant="contained"
              disabled={
                (step === 0 && !profileOk) ||
                (step === 1 && !educationOk) ||
                (step === 2 && !skillsOk)
              }
              onClick={() => setStep((s) => s + 1)}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Continue
            </Button>
          ) : (
            <Button
              variant="contained"
              disabled={!roleOk}
              onClick={finish}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Finish setup
            </Button>
          )}
        </Stack>
      </SectionCard>
    </Box>
  );
}
