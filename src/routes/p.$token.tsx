import { useEffect, useState } from "react";
import { createFileRoute, Link as RouterLink } from "@tanstack/react-router";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Button from "@mui/material/Button";
import SchoolIcon from "@mui/icons-material/School";

import { supabase } from "@/integrations/supabase/client";
import {
  isValidShareToken,
  sharedPortfolioSchema,
  type SharedPortfolio,
  type SharedSection,
} from "@/lib/share";

export const Route = createFileRoute("/p/$token")({
  head: () => ({
    meta: [
      { title: "Shared portfolio — EduPort" },
      { name: "description", content: "A view-only portfolio shared from EduPort." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Shared portfolio — EduPort" },
      { property: "og:description", content: "A view-only portfolio shared from EduPort." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicPortfolioPage,
});

type State =
  { status: "loading" } | { status: "ready"; portfolio: SharedPortfolio } | { status: "missing" };

function PublicPortfolioPage() {
  const { token } = Route.useParams();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    if (!isValidShareToken(token)) {
      setState({ status: "missing" });
      return;
    }
    void (async () => {
      const { data, error } = await supabase.rpc("get_shared_portfolio", { _share_token: token });
      if (cancelled) return;
      if (error || !data) {
        setState({ status: "missing" });
        return;
      }
      const parsed = sharedPortfolioSchema.safeParse(data);
      if (!parsed.success) {
        setState({ status: "missing" });
        return;
      }
      setState({ status: "ready", portfolio: parsed.data });
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <AppBar
        position="static"
        color="transparent"
        elevation={0}
        sx={{ borderBottom: "1px solid", borderColor: "divider" }}
      >
        <Toolbar>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexGrow: 1 }}>
            <SchoolIcon color="primary" />
            <Typography
              component={RouterLink}
              to="/"
              sx={{ fontWeight: 700, color: "text.primary", textDecoration: "none" }}
            >
              EduPort
            </Typography>
            <Chip size="small" label="View only" variant="outlined" sx={{ ml: 1 }} />
          </Stack>
          <Button component={RouterLink} to="/auth" size="small" sx={{ textTransform: "none" }}>
            Sign in
          </Button>
        </Toolbar>
      </AppBar>

      <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 } }}>
        {state.status === "loading" && (
          <Stack sx={{ alignItems: "center", py: 10 }} spacing={2}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">
              Loading shared portfolio…
            </Typography>
          </Stack>
        )}

        {state.status === "missing" && (
          <Alert severity="info" sx={{ mt: 4 }}>
            This portfolio link has expired or been revoked.
          </Alert>
        )}

        {state.status === "ready" && (
          <Box>
            <Typography
              variant="h3"
              component="h1"
              sx={{ fontWeight: 700, letterSpacing: "-0.02em" }}
            >
              {state.portfolio.title}
            </Typography>
            <Typography variant="h6" sx={{ mt: 1 }}>
              {state.portfolio.fullName}
            </Typography>
            {state.portfolio.headline && (
              <Typography variant="body1" color="text.secondary" sx={{ mt: 0.5 }}>
                {state.portfolio.headline}
              </Typography>
            )}

            <Stack spacing={2.5} sx={{ mt: 4 }}>
              {state.portfolio.sections.map((section, index) => (
                <PublicSection key={`${section.type}-${index}`} section={section} />
              ))}
            </Stack>

            <Divider sx={{ my: 5 }} />
            <Typography variant="caption" color="text.secondary">
              This is a static, view-only snapshot of a portfolio shared through EduPort. Links
              expire after seven days and can be revoked by the owner.
            </Typography>
          </Box>
        )}
      </Container>
    </Box>
  );
}

function PublicSection({ section }: { section: SharedSection }) {
  const hasContent = section.type === "about" && section.content.trim().length > 0;
  if (!hasContent && section.items.length === 0) return null;

  return (
    <Card variant="outlined" sx={{ bgcolor: "background.paper" }}>
      <CardContent>
        <Typography variant="overline" color="secondary" sx={{ letterSpacing: "0.12em" }}>
          {section.type}
        </Typography>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
          {section.title}
        </Typography>

        {hasContent && (
          <Typography variant="body1" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>
            {section.content}
          </Typography>
        )}

        {section.items.length > 0 && (
          <Stack spacing={1.5} sx={{ mt: hasContent ? 2 : 0 }}>
            {section.items.map((item, index) => (
              <PublicItem key={index} type={section.type} item={item} />
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function PublicItem({
  type,
  item,
}: {
  type: SharedSection["type"];
  item: Record<string, unknown>;
}) {
  const text = (key: string) => (typeof item[key] === "string" ? (item[key] as string) : "");
  const tags = Array.isArray(item["tags"])
    ? (item["tags"] as unknown[]).filter((t): t is string => typeof t === "string")
    : [];

  if (type === "skills") {
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Chip label={text("name")} variant="outlined" size="small" />
        {text("category") && (
          <Typography variant="caption" color="text.secondary">
            {text("category")}
          </Typography>
        )}
        {typeof item["level"] === "number" && (
          <Typography variant="caption" color="text.secondary">
            Level {item["level"]}/5
          </Typography>
        )}
      </Stack>
    );
  }

  if (type === "experience") {
    const start = text("start");
    const end = text("end");
    return (
      <Box>
        <Typography sx={{ fontWeight: 600 }}>
          {text("role")}
          {text("org") ? ` · ${text("org")}` : ""}
        </Typography>
        {(start || end) && (
          <Typography variant="caption" color="text.secondary">
            {[start, end].filter(Boolean).join(" – ")}
          </Typography>
        )}
        {text("summary") && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {text("summary")}
          </Typography>
        )}
      </Box>
    );
  }

  if (type === "education") {
    const years = [text("startYear"), text("endYear")].filter(Boolean).join(" – ");
    return (
      <Box>
        <Typography sx={{ fontWeight: 600 }}>
          {[text("degree"), text("field")].filter(Boolean).join(", ")}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {text("institution")}
          {years ? ` · ${years}` : ""}
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography sx={{ fontWeight: 600 }}>{text("title")}</Typography>
      {typetext(type) && (
        <Typography variant="caption" color="text.secondary">
          {typetext(type)}
        </Typography>
      )}
      {text("description") && (
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {text("description")}
        </Typography>
      )}
      {tags.length > 0 && (
        <Stack direction="row" spacing={0.5} sx={{ mt: 0.75, flexWrap: "wrap" }}>
          {tags.map((tag) => (
            <Chip key={tag} label={tag} size="small" variant="outlined" />
          ))}
        </Stack>
      )}
    </Box>
  );
}

function typetext(type: SharedSection["type"]): string {
  return type === "projects" ? "Project" : type === "evidence" ? "Evidence" : "";
}
