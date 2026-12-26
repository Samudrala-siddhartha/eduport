import { createFileRoute, Link } from "@tanstack/react-router";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Divider from "@mui/material/Divider";
import {
  Route as RouteIcon,
  GpsFixed as TargetIcon,
  FolderOpen as FolderIcon,
  WorkOutlined as WorkIcon,
  School as SchoolIcon,
  TrendingUp as TrendingIcon,
} from "@mui/icons-material";

import heroIllustration from "@/assets/hero-illustration.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EduPort — Portfolio, learning roadmaps & career readiness" },
      {
        name: "description",
        content:
          "Build a verified student portfolio, close your skill gaps with a personalized learning roadmap, and track your path to your target role.",
      },
      {
        property: "og:title",
        content: "EduPort — Portfolio, learning roadmaps & career readiness",
      },
      {
        property: "og:description",
        content:
          "Build a verified student portfolio, close your skill gaps with a personalized learning roadmap, and track your path to your target role.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  {
    icon: TargetIcon,
    title: "Skill-gap analysis",
    body: "Pick a target role and see exactly which skills you have, which are missing, and what to learn first — with the reasoning shown.",
  },
  {
    icon: RouteIcon,
    title: "Personalized roadmap",
    body: "A week-by-week plan built around your topics, available hours, duration and budget — with daily tasks you can actually finish.",
  },
  {
    icon: FolderIcon,
    title: "Evidence vault & portfolio",
    body: "Store certificates, projects and documents as private evidence, then publish a shareable portfolio backed by what you can prove.",
  },
  {
    icon: WorkIcon,
    title: "Career tracker",
    body: "Follow jobs, internships and hackathons; keep every application, deadline and tailored resume version in one place.",
  },
];

const steps = [
  {
    icon: SchoolIcon,
    title: "Tell us about yourself",
    body: "Your education, skills, projects and target role.",
  },
  {
    icon: TargetIcon,
    title: "See your gaps",
    body: "An explainable comparison against your chosen career.",
  },
  {
    icon: TrendingIcon,
    title: "Learn on schedule",
    body: "Daily tasks, reminders and a streak that rewards real study.",
  },
  {
    icon: FolderIcon,
    title: "Prove it",
    body: "Turn evidence into portfolios and tailored resumes.",
  },
];

function Index() {
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <AppBar
        position="static"
        color="transparent"
        elevation={0}
        sx={{ borderBottom: "1px solid", borderColor: "divider", bgcolor: "background.paper" }}
      >
        <Container maxWidth="lg">
          <Toolbar disableGutters sx={{ minHeight: 68, gap: 2 }}>
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mr: "auto" }}>
              <Box component="img" src="/favicon.svg" alt="" sx={{ width: 38, height: 38 }} />
              <Typography
                variant="h4"
                component="span"
                sx={{ color: "primary.main", fontFamily: (th) => th.typography.h1.fontFamily }}
              >
                EduPort
              </Typography>
            </Stack>
            <Button component={Link} to="/auth" variant="outlined">
              Sign in
            </Button>
            <Button component={Link} to="/auth" variant="contained">
              Get started
            </Button>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Hero */}
      <Container maxWidth="lg" sx={{ pt: { xs: 6, md: 10 }, pb: { xs: 6, md: 10 } }}>
        <Stack
          direction={{ xs: "column-reverse", md: "row" }}
          spacing={{ xs: 4, md: 8 }}
          sx={{ alignItems: "center" }}
        >
          <Box sx={{ flex: 1.1, minWidth: 0 }}>
            <Typography
              variant="overline"
              sx={{ color: "secondary.main", fontWeight: 700, letterSpacing: "0.08em" }}
            >
              Student portfolio · Adaptive learning · Career readiness
            </Typography>
            <Typography variant="h1" sx={{ mt: 2 }}>
              Turn your studies into a career you can prove.
            </Typography>
            <Typography variant="subtitle1" color="text.secondary" sx={{ mt: 3, maxWidth: 540 }}>
              EduPort maps the gap between where you are and your target role, builds a realistic
              learning plan around your schedule, and turns your real work into an evidence-backed
              portfolio.
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 4 }}>
              <Button component={Link} to="/auth" variant="contained" size="large">
                Start building your roadmap
              </Button>
              <Button component={Link} to="/auth" variant="outlined" size="large">
                Sign in
              </Button>
            </Stack>
          </Box>
          <Box
            component="img"
            src={heroIllustration}
            alt="Illustration of a learning path leading from study notes to a graduation milestone"
            sx={{
              flex: 1,
              width: "100%",
              maxWidth: 560,
              borderRadius: 4,
              border: "1px solid",
              borderColor: "divider",
              display: "block",
            }}
          />
        </Stack>
      </Container>

      {/* Features */}
      <Box
        sx={{
          bgcolor: "background.paper",
          borderTop: "1px solid",
          borderBottom: "1px solid",
          borderColor: "divider",
          py: { xs: 6, md: 9 },
        }}
      >
        <Container maxWidth="lg">
          <Typography variant="h2" sx={{ maxWidth: 640 }}>
            Everything you need between "student" and "ready"
          </Typography>
          <Box
            sx={{
              mt: 5,
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(4, 1fr)" },
              gap: 3,
            }}
          >
            {features.map(({ icon: Icon, title, body }) => (
              <Card
                key={title}
                variant="outlined"
                sx={{ height: "100%", display: "flex", flexDirection: "column" }}
              >
                <CardContent sx={{ p: 3, display: "flex", flexDirection: "column", gap: 1.5 }}>
                  <Icon sx={{ color: "primary.main", fontSize: 30 }} />
                  <Typography variant="h5">{title}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {body}
                  </Typography>
                </CardContent>
              </Card>
            ))}
          </Box>
        </Container>
      </Box>

      {/* How it works */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 9 } }}>
        <Typography variant="h2">How EduPort works</Typography>
        <Box
          sx={{
            mt: 5,
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr)" },
            gap: 3,
          }}
        >
          {steps.map(({ icon: Icon, title, body }, i) => (
            <Box key={title} sx={{ position: "relative", pl: 0 }}>
              <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start" }}>
                <Box
                  sx={{
                    flexShrink: 0,
                    width: 44,
                    height: 44,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    bgcolor: "rgba(31,92,102,0.08)",
                    color: "primary.main",
                    fontWeight: 700,
                  }}
                >
                  {i + 1}
                </Box>
                <Box>
                  <Typography variant="h5">{title}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {body}
                  </Typography>
                </Box>
              </Stack>
            </Box>
          ))}
        </Box>
      </Container>

      <Divider />

      {/* Footer */}
      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          sx={{ alignItems: { sm: "center" } }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mr: "auto" }}>
            <Box component="img" src="/favicon.svg" alt="" sx={{ width: 34, height: 34 }} />
            <Typography
              variant="h5"
              component="span"
              sx={{ color: "primary.main", fontFamily: (th) => th.typography.h1.fontFamily }}
            >
              EduPort
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Readiness estimates are guidance, not guarantees of employment or eligibility.
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
}
