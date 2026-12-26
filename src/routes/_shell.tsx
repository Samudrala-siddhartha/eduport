import { useCallback, useState } from "react";
import {
  createFileRoute,
  Link,
  Outlet,
  useHydrated,
  useRouterState,
  useNavigate,
} from "@tanstack/react-router";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Drawer from "@mui/material/Drawer";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Badge from "@mui/material/Badge";
import Avatar from "@mui/material/Avatar";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import {
  LayoutDashboard,
  User,
  BrainCircuit,
  BarChart3,
  Map,
  PlusCircle,
  FolderArchive,
  Globe,
  FileText,
  Award,
  BadgeCheck,
  Briefcase,
  BookOpen,
  Share2,
  Bell,
  Settings,
  Users,
  ShieldCheck,
  Link2,
  Activity,
  CalendarCheck2,
  ScanSearch,
  FileBox,
  ArrowLeft,
  Home,
  Wifi,
  WifiOff,
  RefreshCw,
} from "lucide-react";

import {
  clearEduError,
  markNotificationRead,
  signOutRemote,
  syncUserOfflineOperations,
  useAuthUser,
  useEduData,
  useEduError,
} from "@/lib/store";
import {
  useOfflineSyncState,
  useOnlineConnectivityListener,
} from "@/lib/offline-db";

export const Route = createFileRoute("/_shell")({
  head: () => ({
    meta: [
      { title: "Workspace — EduPort" },
      {
        name: "description",
        content:
          "Your private EduPort workspace for learning plans, portfolio evidence, and career preparation.",
      },
    ],
  }),
  component: ShellLayout,
});

const DRAWER_WIDTH = 256;
const COLLAPSED_WIDTH = 72;

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  group: string;
  roles: string[];
}

const NAV: NavItem[] = [
  // ---------- Student (only existing enabled routes) ----------
  { to: "/dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} />, group: "Journey", roles: ["student"] },
  { to: "/profile", label: "My Profile", icon: <User size={18} />, group: "Journey", roles: ["student"] },
  { to: "/skills", label: "Skills", icon: <BrainCircuit size={18} />, group: "Journey", roles: ["student"] },
  { to: "/skill-gap", label: "Skill Gap", icon: <BarChart3 size={18} />, group: "Journey", roles: ["student"] },
  { to: "/roadmap", label: "Learning Roadmap", icon: <Map size={18} />, group: "Journey", roles: ["student"] },
  { to: "/roadmap/new", label: "Build Roadmap", icon: <PlusCircle size={18} />, group: "Journey", roles: ["student"] },
  { to: "/portfolio", label: "Portfolio", icon: <Globe size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/portfolio-scanner", label: "Portfolio Scanner", icon: <ScanSearch size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/resume", label: "Resume Versions", icon: <FileText size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/documents", label: "Document Store", icon: <FileBox size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/evidence", label: "Evidence Vault", icon: <FolderArchive size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/certificates", label: "Certifications", icon: <Award size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/credentials", label: "Credentials", icon: <BadgeCheck size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/share", label: "Share Portfolio", icon: <Share2 size={18} />, group: "Prove it", roles: ["student"] },
  { to: "/opportunities", label: "Internships & Jobs", icon: <Briefcase size={18} />, group: "Career", roles: ["student"] },
  { to: "/resources", label: "Resources", icon: <BookOpen size={18} />, group: "Career", roles: ["student"] },
  { to: "/notifications", label: "Notifications", icon: <Bell size={18} />, group: "More", roles: ["student", "hod", "hr", "admin"] },
  { to: "/settings", label: "Settings", icon: <Settings size={18} />, group: "More", roles: ["student", "hod", "hr", "admin"] },

  // ---------- HOD ----------
  { to: "/hod", label: "Dashboard", icon: <LayoutDashboard size={18} />, group: "Department", roles: ["hod"] },
  { to: "/hod/students", label: "Student Management", icon: <Users size={18} />, group: "Department", roles: ["hod"] },
  { to: "/hod/monitoring", label: "Academic Monitoring", icon: <Activity size={18} />, group: "Department", roles: ["hod"] },
  { to: "/hod/workshops", label: "Workshop Requests", icon: <CalendarCheck2 size={18} />, group: "Department", roles: ["hod"] },
  { to: "/received-links", label: "Student Portfolios", icon: <Link2 size={18} />, group: "Department", roles: ["hod"] },

  // ---------- HR ----------
  { to: "/hr", label: "Dashboard", icon: <LayoutDashboard size={18} />, group: "Recruiting", roles: ["hr"] },
  { to: "/hr/shared-profiles", label: "Authorized Profiles", icon: <Users size={18} />, group: "Recruiting", roles: ["hr"] },
  { to: "/received-links", label: "Portfolio Review", icon: <Link2 size={18} />, group: "Recruiting", roles: ["hr"] },

  // ---------- Admin ----------
  { to: "/admin", label: "Dashboard", icon: <LayoutDashboard size={18} />, group: "Administration", roles: ["admin"] },
  { to: "/admin/users", label: "Account Directory", icon: <Users size={18} />, group: "Administration", roles: ["admin"] },
  { to: "/admin/hod-verification", label: "HOD Approvals", icon: <BadgeCheck size={18} />, group: "Administration", roles: ["admin"] },
  { to: "/admin/two-factor", label: "Security & 2FA", icon: <ShieldCheck size={18} />, group: "Administration", roles: ["admin"] },
  { to: "/received-links", label: "Received Links", icon: <Link2 size={18} />, group: "Administration", roles: ["admin"] },
];

const GROUPS_BY_ROLE: Record<string, string[]> = {
  student: ["Journey", "Prove it", "Career", "More"],
  hod: ["Department", "More"],
  hr: ["Recruiting", "More"],
  admin: ["Administration", "More"],
};

const ROLE_LABELS: Record<string, { label: string; description: string }> = {
  student: { label: "Student workspace", description: "Build your portfolio and track your learning." },
  hod: { label: "HOD workspace", description: "Manage your department and review student progress." },
  hr: { label: "HR workspace", description: "Review shared student profiles and applications." },
  admin: { label: "Admin workspace", description: "System administration and account management." },
};

const ROUTE_TITLES: Record<string, { title: string; parent?: { to: string; label: string } }> = {
  "/profile": { title: "My Profile" },
  "/skills": { title: "Skills" },
  "/skill-gap": { title: "Skill Gap" },
  "/roadmap": { title: "Learning Roadmap" },
  "/roadmap/new": { title: "Build Roadmap", parent: { to: "/roadmap", label: "Learning Roadmap" } },
  "/portfolio": { title: "Portfolio" },
  "/portfolio-scanner": { title: "Portfolio Scanner", parent: { to: "/portfolio", label: "Portfolio" } },
  "/resume": { title: "Resume Versions" },
  "/documents": { title: "Document Store" },
  "/evidence": { title: "Evidence Vault" },
  "/certificates": { title: "Certifications" },
  "/credentials": { title: "Credentials" },
  "/share": { title: "Share Portfolio", parent: { to: "/portfolio", label: "Portfolio" } },
  "/opportunities": { title: "Internships & Jobs" },
  "/resources": { title: "Resources" },
  "/notifications": { title: "Notifications" },
  "/settings": { title: "Settings" },
  "/received-links": { title: "Received Portfolio Links" },
  "/onboarding": { title: "Onboarding" },
  "/hod/students": { title: "Student Management", parent: { to: "/hod", label: "HOD Dashboard" } },
  "/hod/monitoring": { title: "Academic Monitoring", parent: { to: "/hod", label: "HOD Dashboard" } },
  "/hod/workshops": { title: "Workshop Requests", parent: { to: "/hod", label: "HOD Dashboard" } },
  "/hr/shared-profiles": { title: "Authorized Profiles", parent: { to: "/hr", label: "HR Dashboard" } },
  "/admin/users": { title: "Account Directory", parent: { to: "/admin", label: "Admin Dashboard" } },
  "/admin/hod-verification": { title: "HOD Approvals", parent: { to: "/admin", label: "Admin Dashboard" } },
  "/admin/two-factor": { title: "Security & 2FA", parent: { to: "/admin", label: "Admin Dashboard" } },
};

const PRIMARY_DASHBOARDS = new Set(["/dashboard", "/hod", "/hr", "/admin"]);

function AnimatedHamburgerIcon({ open }: { open: boolean }) {
  const barSx = {
    position: "absolute" as const,
    left: 2,
    width: 20,
    height: 2,
    borderRadius: 1,
    bgcolor: "currentColor",
    transition: "transform 220ms cubic-bezier(0.4, 0, 0.2, 1), opacity 180ms ease",
  };
  return (
    <Box sx={{ position: "relative", width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Box
        sx={{
          ...barSx,
          top: 5,
          transform: open ? "translateY(6px) rotate(45deg)" : "none",
        }}
      />
      <Box
        sx={{
          ...barSx,
          top: 11,
          opacity: open ? 0 : 1,
        }}
      />
      <Box
        sx={{
          ...barSx,
          top: 17,
          transform: open ? "translateY(-6px) rotate(-45deg)" : "none",
        }}
      />
    </Box>
  );
}

function NavList({
  pathname,
  roles,
  collapsed,
  onNavigate,
}: {
  pathname: string;
  roles: string[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const userGroups = roles
    .flatMap((r) => GROUPS_BY_ROLE[r] ?? [])
    .filter((g, i, arr) => arr.indexOf(g) === i);

  return (
    <List sx={{ px: 1.25, pt: 0 }} dense>
      {userGroups.map((group) => (
        <Box key={group} component="section">
          {!collapsed ? (
            <Typography
              variant="overline"
              sx={{
                px: 1.5,
                pt: 2,
                pb: 0.5,
                display: "block",
                color: "rgba(255,255,255,0.55)",
                letterSpacing: 1,
              }}
            >
              {group}
            </Typography>
          ) : (
            <Divider sx={{ my: 1, borderColor: "rgba(255,255,255,0.12)" }} />
          )}
          {NAV.filter((n) => n.group === group && n.roles.some((r) => roles.includes(r))).map((item) => {
            const selected =
              pathname === item.to ||
              (item.to !== "/roadmap" && pathname.startsWith(`${item.to}/`));
            const button = (
              <ListItemButton
                key={item.to}
                component={Link}
                to={item.to}
                selected={selected}
                onClick={onNavigate}
                sx={{
                  borderRadius: 1.5,
                  mb: 0.35,
                  justifyContent: collapsed ? "center" : "flex-start",
                  px: collapsed ? 1 : 1.5,
                  color: "rgba(255,255,255,0.82)",
                  transition: "background-color 160ms ease, color 160ms ease",
                  "&.Mui-selected": { bgcolor: "rgba(255,255,255,0.15)", color: "#fff" },
                  "&.Mui-selected:hover": { bgcolor: "rgba(255,255,255,0.2)" },
                  "&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: collapsed ? 0 : 34,
                    color: "inherit",
                    justifyContent: "center",
                  }}
                >
                  {item.icon}
                </ListItemIcon>
                {!collapsed ? (
                  <ListItemText
                    primary={item.label}
                    slotProps={{
                      primary: { sx: { fontSize: 13.5, fontWeight: selected ? 600 : 500 } },
                    }}
                  />
                ) : null}
              </ListItemButton>
            );

            return collapsed ? (
              <Tooltip key={item.to} title={item.label} placement="right">
                {button}
              </Tooltip>
            ) : (
              button
            );
          })}
        </Box>
      ))}
    </List>
  );
}

function GlobalBackNav({ pathname, dashboardPath }: { pathname: string; dashboardPath: string }) {
  const navigate = useNavigate();
  if (PRIMARY_DASHBOARDS.has(pathname)) return null;

  const meta = ROUTE_TITLES[pathname];
  const fallbackTo = meta?.parent?.to ?? dashboardPath;

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }
    void navigate({ to: fallbackTo as never });
  };

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 1.5,
        mb: 2.5,
        pb: 1.5,
        borderBottom: "1px solid",
        borderColor: "divider",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<ArrowLeft size={15} />}
          onClick={handleBack}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          Back
        </Button>
        <Breadcrumbs aria-label="Breadcrumb" sx={{ fontSize: 13 }}>
          <Link to={dashboardPath} style={{ color: "inherit", textDecoration: "none" }}>
            Dashboard
          </Link>
          {meta?.parent ? (
            <Link to={meta.parent.to} style={{ color: "inherit", textDecoration: "none" }}>
              {meta.parent.label}
            </Link>
          ) : null}
          <Typography variant="body2" color="text.primary" sx={{ fontWeight: 600 }}>
            {meta?.title ?? pathname.split("/").filter(Boolean).pop()}
          </Typography>
        </Breadcrumbs>
      </Box>
      <Button
        size="small"
        variant="text"
        component={Link}
        to={dashboardPath}
        startIcon={<Home size={15} />}
        sx={{ textTransform: "none", fontWeight: 600 }}
      >
        Dashboard
      </Button>
    </Box>
  );
}

function ShellLayout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));
  const hydrated = useHydrated();
  const { ready: authReady, user: session } = useAuthUser();
  const data = useEduData();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopExpanded, setDesktopExpanded] = useState(true);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const offlineState = useOfflineSyncState();
  const handleOnlineReconnect = useCallback(() => {
    void syncUserOfflineOperations();
  }, []);
  useOnlineConnectivityListener(handleOnlineReconnect);

  const roles = session?.roles ?? [];
  const primaryRole = roles.find((r) => ["admin", "hr", "hod", "student"].includes(r)) ?? "student";
  const dashboardPath = primaryRole === "student" ? "/dashboard" : `/${primaryRole}`;
  const roleInfo = ROLE_LABELS[primaryRole] ?? {
    label: "Workspace",
    description: "Your EduPort workspace.",
  };

  if (!hydrated || !authReady) {
    return (
      <Box sx={{ minHeight: "100vh", bgcolor: "background.default", p: { xs: 2, md: 4 } }}>
        <Skeleton variant="rectangular" height={56} sx={{ mb: 3, borderRadius: 2 }} />
        <Skeleton variant="text" width="35%" height={40} sx={{ mb: 2 }} />
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr)" }, gap: 2 }}>
          <Skeleton variant="rectangular" height={110} sx={{ borderRadius: 2 }} />
          <Skeleton variant="rectangular" height={110} sx={{ borderRadius: 2 }} />
          <Skeleton variant="rectangular" height={110} sx={{ borderRadius: 2 }} />
          <Skeleton variant="rectangular" height={110} sx={{ borderRadius: 2 }} />
        </Box>
      </Box>
    );
  }

  if (!session) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          bgcolor: "background.default",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          px: 2,
        }}
      >
        <Paper variant="outlined" sx={{ p: 5, maxWidth: 420, textAlign: "center" }}>
          <Typography variant="h3" component="h1" sx={{ fontSize: "1.5rem" }}>
            You're signed out
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Sign in to open your dashboard, roadmap, and portfolio.
          </Typography>
          <Button
            component={Link}
            to="/auth"
            variant="contained"
            sx={{ mt: 3, textTransform: "none", fontWeight: 600 }}
          >
            Go to sign in
          </Button>
        </Paper>
      </Box>
    );
  }

  if (pathname === "/_shell") {
    void navigate({ to: dashboardPath as never });
  }

  const sidebarWidth = desktopExpanded ? DRAWER_WIDTH : COLLAPSED_WIDTH;
  const unread = data.notifications.filter((n) => !n.read).length;

  const syncChipLabel = !offlineState.isOnline
    ? offlineState.pendingCount > 0
      ? `Offline · ${offlineState.pendingCount} saved locally`
      : "Offline"
    : offlineState.syncStatus === "syncing"
      ? "Synchronizing…"
      : offlineState.syncStatus === "failed"
        ? "Sync failed"
        : offlineState.syncStatus === "conflict"
          ? "Sync conflict"
          : offlineState.pendingCount > 0
            ? `Waiting to sync (${offlineState.pendingCount})`
            : offlineState.syncStatus === "synced"
              ? "Synced"
              : "Online";

  const drawerContent = (collapsed: boolean) => (
    <Box
      sx={{
        height: "100%",
        bgcolor: "#14303A",
        display: "flex",
        flexDirection: "column",
        overflowX: "hidden",
      }}
    >
      <Box
        component={Link}
        to={dashboardPath}
        onClick={() => setMobileOpen(false)}
        sx={{
          px: collapsed ? 1.5 : 2.5,
          py: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "flex-start",
          gap: 1.5,
          color: "#fff",
          textDecoration: "none",
        }}
      >
        <Box component="img" src="/favicon.svg" alt="EduPort" sx={{ width: 34, height: 34, flexShrink: 0 }} />
        {!collapsed ? (
          <Typography variant="h5" sx={{ fontFamily: (t) => t.typography.h1.fontFamily }}>
            EduPort
          </Typography>
        ) : null}
      </Box>
      <Box sx={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
        <NavList
          pathname={pathname}
          roles={roles}
          collapsed={collapsed}
          onNavigate={() => setMobileOpen(false)}
        />
      </Box>
      {!collapsed ? (
        <>
          <Divider sx={{ borderColor: "rgba(255,255,255,0.12)" }} />
          <Box sx={{ p: 2 }}>
            <Chip
              size="small"
              label={roleInfo.label}
              sx={{
                color: "rgba(255,255,255,0.8)",
                borderColor: "rgba(255,255,255,0.3)",
                border: "1px solid",
              }}
            />
            <Typography variant="caption" sx={{ mt: 0.75, display: "block", color: "rgba(255,255,255,0.6)" }}>
              {roleInfo.description}
            </Typography>
          </Box>
        </>
      ) : null}
    </Box>
  );

  const hamburgerOpen = isDesktop ? desktopExpanded : mobileOpen;

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", overflowX: "hidden" }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          bgcolor: "rgba(255,255,255,0.92)",
          backdropFilter: "blur(8px)",
          borderBottom: "1px solid",
          borderColor: "divider",
          left: { md: sidebarWidth },
          width: { md: `calc(100% - ${sidebarWidth}px)` },
          transition: "left 220ms cubic-bezier(0.4, 0, 0.2, 1), width 220ms cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <Toolbar sx={{ gap: 1 }}>
          <IconButton
            aria-label={hamburgerOpen ? "Collapse navigation" : "Expand navigation"}
            onClick={() => {
              if (isDesktop) {
                setDesktopExpanded((prev) => !prev);
              } else {
                setMobileOpen((prev) => !prev);
              }
            }}
            sx={{ color: "text.primary" }}
          >
            <AnimatedHamburgerIcon open={hamburgerOpen} />
          </IconButton>

          <Box sx={{ mr: "auto" }} />

          <Tooltip title={offlineState.isOnline ? "Click to synchronize pending changes" : "Offline mode active"}>
            <Chip
              size="small"
              icon={
                !offlineState.isOnline ? (
                  <WifiOff size={14} />
                ) : offlineState.syncStatus === "syncing" ? (
                  <RefreshCw size={14} />
                ) : (
                  <Wifi size={14} />
                )
              }
              label={syncChipLabel}
              color={
                !offlineState.isOnline
                  ? "warning"
                  : offlineState.syncStatus === "failed" || offlineState.syncStatus === "conflict"
                    ? "error"
                    : offlineState.syncStatus === "synced"
                      ? "success"
                      : "default"
              }
              variant="outlined"
              onClick={() => {
                if (offlineState.isOnline) void syncUserOfflineOperations();
              }}
              sx={{ cursor: offlineState.isOnline ? "pointer" : "default" }}
            />
          </Tooltip>

          <IconButton
            aria-label="Notifications"
            component={Link}
            to="/notifications"
            sx={{ color: "text.primary" }}
            onClick={() =>
              data.notifications.filter((n) => !n.read).forEach((n) => markNotificationRead(n.id))
            }
          >
            <Badge badgeContent={unread} color="primary">
              <Bell size={19} />
            </Badge>
          </IconButton>

          <IconButton
            onClick={(e) => setAnchorEl(e.currentTarget)}
            size="small"
            sx={{ ml: 0.5 }}
            aria-label="Account menu"
          >
            <Avatar sx={{ width: 34, height: 34, bgcolor: "primary.main", fontSize: 14 }}>
              {session.name ? session.name.slice(0, 1).toUpperCase() : "U"}
            </Avatar>
            <Typography
              variant="caption"
              sx={{ ml: 1, color: "text.secondary", display: { xs: "none", sm: "inline" } }}
            >
              {primaryRole.toUpperCase()}
            </Typography>
          </IconButton>

          <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
            <Box sx={{ px: 2, py: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {session.name}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                {session.email}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ textTransform: "uppercase", fontSize: 11 }}>
                Roles: {roles.join(", ")}
              </Typography>
            </Box>
            <Divider />
            <MenuItem
              onClick={() => {
                setAnchorEl(null);
                void navigate({ to: "/settings" });
              }}
            >
              Settings
            </MenuItem>
            <MenuItem
              onClick={() => {
                setAnchorEl(null);
                void signOutRemote().then(() => navigate({ to: "/auth" }));
              }}
            >
              Sign out
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", md: "none" },
          "& .MuiDrawer-paper": { width: DRAWER_WIDTH, boxSizing: "border-box" },
        }}
      >
        {drawerContent(false)}
      </Drawer>

      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", md: "block" },
          "& .MuiDrawer-paper": {
            width: sidebarWidth,
            boxSizing: "border-box",
            bgcolor: "#14303A",
            transition: "width 220ms cubic-bezier(0.4, 0, 0.2, 1)",
            overflowX: "hidden",
          },
        }}
        open
      >
        {drawerContent(!desktopExpanded)}
      </Drawer>

      <Box
        component="main"
        sx={{
          pl: { md: `${sidebarWidth}px` },
          transition: "padding-left 220ms cubic-bezier(0.4, 0, 0.2, 1)",
          minWidth: 0,
        }}
      >
        <Toolbar />
        <Box
          sx={{
            maxWidth: 1080,
            mx: "auto",
            px: { xs: 2, sm: 3 },
            py: { xs: 2.5, md: 3.5 },
            width: "100%",
            minWidth: 0,
          }}
        >
          <GlobalBackNav pathname={pathname} dashboardPath={dashboardPath} />
          <Outlet />
        </Box>
      </Box>

      <SaveErrorSnackbar />
    </Box>
  );
}

function SaveErrorSnackbar() {
  const message = useEduError();
  return (
    <Snackbar
      open={Boolean(message)}
      autoHideDuration={6000}
      onClose={clearEduError}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
    >
      <Alert severity="error" variant="filled" onClose={clearEduError} sx={{ width: "100%" }}>
        {message}
      </Alert>
    </Snackbar>
  );
}
