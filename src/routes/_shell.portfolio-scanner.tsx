import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import Table from "@mui/material/Table";
import TableContainer from "@mui/material/TableContainer";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import { useAuthUser, useEduData, hasRole } from "@/lib/store";
import { scanPortfolio, PortfolioScanResult } from "@/lib/scanner";
import { ROLE_LIBRARY } from "@/lib/catalog";
import { useNavigate } from "@tanstack/react-router";
import { PageHeader, SectionCard, EmptyState, VerifyNote } from "@/features/ui";

export const Route = createFileRoute("/_shell/portfolio-scanner")({
  head: () => ({
    meta: [
      { title: "Portfolio scanner — EduPort" },
      {
        name: "description",
        content: "Examine your portfolio, classify skills, and identify gaps.",
      },
      { property: "og:title", content: "Portfolio scanner — EduPort" },
      {
        property: "og:description",
        content: "Examine your portfolio, classify skills, and identify gaps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PortfolioScannerPage,
});

function PortfolioScannerPage() {
  const { user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();
  const [targetRoleId, setTargetRoleId] = useState(data.targetRoles[0]?.id ?? "");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<PortfolioScanResult | null>(null);
  const [roleAssessment, setRoleAssessment] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Trigger scan when role changes or data becomes ready
  useEffect(() => {
    if (!data.ready || !session?.id) return;
    setError(null);
    setScanning(true);
    try {
      const result = scanPortfolio(session.id, targetRoleId, data);
      setScanResult(result.scanResult);
      setRoleAssessment(result.roleAssessment);
    } catch (err) {
      setError("Scanner failed. Please try again.");
      console.error("[Portfolio Scanner] error:", err);
    } finally {
      setScanning(false);
    }
  }, [data.ready, session?.id, targetRoleId]);

  // Role access guard
  if (!hasRole(session?.roles ?? [], "student")) {
    return (
      <Box
        sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <Typography color="text.secondary">Access restricted to Student accounts.</Typography>
      </Box>
    );
  }

  // Sync role dropdown on data load
  useEffect(() => {
    if (data.targetRoles.length > 0 && !targetRoleId) {
      const first = data.targetRoles[0];
      if (first) setTargetRoleId(first.id);
    }
  }, [data.targetRoles, targetRoleId]);

  // Determine which section to show
  const showLoading = scanning && !data.ready;
  const showError = !!error && !scanning;
  const showNoData = !data.ready && !scanning;
  const showContent = data.ready && !scanning && !error;

  return (
    <Box>
      <PageHeader
        title="Portfolio scanner"
        subtitle="Your portfolio is examined — skills are classified as demonstrated, self-reported, or missing evidence. A completeness score and role readiness assessment are generated."
      />

      {/* Role selector */}
      <SectionCard title="Target role">
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2 }}>
          <TextField
            select
            label="Target role"
            value={targetRoleId}
            onChange={(e) => setTargetRoleId(e.target.value as string)}
            sx={{ flex: 1, maxWidth: 420 }}
          >
            {data.targetRoles.map((r: { id: string; title: string }) => (
              <option key={r.id} value={r.id}>
                {ROLE_LIBRARY.find((d) => d.id === r.id)?.title ?? r.title}
              </option>
            ))}
          </TextField>
          <Button
            variant="outlined"
            onClick={() => void navigate({ to: "/_shell/skill-gap" as any })}
            sx={{ sx: { mr: 1 } }}
          >
            Skill gap analysis (detailed)
          </Button>
        </Stack>
      </SectionCard>

      {/* Status sections */}
      {showLoading && (
        <SectionCard sx={{ mt: 2.5 }}>
          <Typography variant="body2" color="text.secondary">
            Scanning your portfolio…
          </Typography>
          <LinearProgress />
        </SectionCard>
      )}

      {showError && (
        <SectionCard sx={{ mt: 2.5 }}>
          <Typography variant="body2" color="error">
            {error}
          </Typography>
        </SectionCard>
      )}

      {showNoData && (
        <SectionCard sx={{ mt: 2.5 }}>
          <Typography variant="body2" color="text.secondary">
            Load your data first — visit your dashboard or profile.
          </Typography>
        </SectionCard>
      )}

      {/* Main content shown only when data is ready and no error */}
      {showContent && scanResult && (
        <Box sx={{ mt: 2.5 }}>
          {/* --- Completeness Score --- */}
          <SectionCard title={`Completeness — ${scanResult.completenessScore}%`}>
            <LinearProgress variant="determinate" value={scanResult.completenessScore} />
            <Typography variant="body2" color="text.secondary">
              Based on {scanResult.skills.length} skills evaluated.
            </Typography>
          </SectionCard>

          {/* --- Skill Evaluations --- */}
          {scanResult.skills.length > 0 && (
            <SectionCard title={`Skill evaluations (${scanResult.skills.length})`}>
              <TableContainer component={Table}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Skill</TableCell>
                      <TableCell>Class.</TableCell>
                      <TableCell>Level</TableCell>
                      <TableCell>Evidence</TableCell>
                      <TableCell>Note</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {scanResult.skills.map((s) => (
                      <TableRow key={s.skill}>
                        <TableCell component="td">{s.skill}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={s.evidenceClass}
                            color={
                              s.evidenceClass === "demonstrated"
                                ? "success"
                                : s.evidenceClass === "self-reported"
                                  ? "warning"
                                  : "error"
                            }
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>
                          {s.level > 0
                            ? [
                                "New",
                                "Beginner",
                                "Developing",
                                "Comfortable",
                                "Strong",
                                "Advanced",
                              ][Math.min(5, Math.max(0, s.level))]
                            : "—"}
                        </TableCell>
                        <TableCell>
                          {s.evidenceCount > 0
                            ? `${s.evidenceCount} piece${s.evidenceCount > 1 ? "s" : ""}`
                            : "None"}
                        </TableCell>
                        <TableCell>{s.gapNote || ""}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </SectionCard>
          )}

          {/* --- Role Readiness --- */}
          {scanResult && (
            <SectionCard title={`Role readiness — ${scanResult.roleReadiness}%`}>
              <LinearProgress variant="determinate" value={scanResult.roleReadiness} />
              <Typography variant="body2" color="text.secondary">
                Weighted estimate against your target role's requirement library.
              </Typography>
              {roleAssessment && (
                <Typography variant="caption" color="text.secondary">
                  Biggest gaps:{" "}
                  {roleAssessment.readinessExplainer?.slice(1, 3).join(". ") || "No gaps detected."}
                </Typography>
              )}
            </SectionCard>
          )}

          {/* --- Missing Skills --- */}
          {scanResult.missingSkills.length > 0 && (
            <SectionCard title={`Missing skills (${scanResult.missingSkills.length})`}>
              <List>
                {scanResult.missingSkills.map((skill: string, i: number) => (
                  <ListItem key={i} disableGutters>
                    <ListItemText primary={skill} />
                    <Typography variant="caption" color="text.secondary">
                      {i + 1}/{scanResult.missingSkills.length} — add a project or certificate to
                      demonstrate this skill.
                    </Typography>
                  </ListItem>
                ))}
              </List>
            </SectionCard>
          )}

          {/* --- Missing Certificates --- */}
          {scanResult.missingCertificates.length > 0 && (
            <SectionCard title={`Missing certificates (${scanResult.missingCertificates.length})`}>
              <List>
                {scanResult.missingCertificates.map((name: string, i: number) => (
                  <ListItem key={i} disableGutters>
                    <ListItemText primary={name} />
                    <Typography variant="caption" color="text.secondary">
                      Consider earning this certification or a related one.
                    </Typography>
                  </ListItem>
                ))}
              </List>
            </SectionCard>
          )}

          {/* --- Project Recommendations --- */}
          {scanResult.projectRecommendations.length > 0 && (
            <SectionCard
              title={`Project recommendations (${scanResult.projectRecommendations.length})`}
            >
              <List>
                {scanResult.projectRecommendations.map((rec: string, i: number) => (
                  <ListItem key={i} disableGutters>
                    <ListItemText primary={rec} />
                  </ListItem>
                ))}
              </List>
            </SectionCard>
          )}

          {/* --- Evidence Improvements --- */}
          {scanResult.evidenceImprovements.length > 0 && (
            <SectionCard title="Evidence improvements">
              <List>
                {scanResult.evidenceImprovements.map((imp: string, i: number) => (
                  <ListItem key={i} disableGutters>
                    <ListItemText primary={imp} />
                  </ListItem>
                ))}
              </List>
            </SectionCard>
          )}

          {/* --- Resume Suggestions --- */}
          {scanResult.resumeSuggestions.length > 0 && (
            <SectionCard title="Resume suggestions">
              <List>
                {scanResult.resumeSuggestions.map((sug: string, i: number) => (
                  <ListItem key={i} disableGutters>
                    <ListItemText primary={sug} />
                  </ListItem>
                ))}
              </List>
            </SectionCard>
          )}

          {/* --- Role Assessment Details --- */}
          {roleAssessment && (
            <SectionCard title="Role assessment details">
              <Typography variant="body2" color="text.secondary">
                {roleAssessment.readinessExplainer.join(". ")}.
              </Typography>
              <List>
                {roleAssessment.items.map((item: any, i: number) => (
                  <ListItem key={i} disableGutters>
                    <ListItemText
                      primary={item.skill}
                      secondary={
                        item.gap === 0
                          ? "Meets requirement"
                          : `Needs level ${item.required} (you're at ${item.current})`
                      }
                    />
                  </ListItem>
                ))}
              </List>
            </SectionCard>
          )}
        </Box>
      )}
    </Box>
  );
}
