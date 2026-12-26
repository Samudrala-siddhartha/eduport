import { createTheme } from "@mui/material/styles";
import createCache from "@emotion/cache";

/**
 * EduPort design system — "Academic & calm".
 * Deep teal-navy primary, brass secondary used sparingly, warm paper background,
 * serif display type (Source Serif 4) over a clean sans body (Inter).
 * All presentation color decisions live here — components reference theme tokens.
 */

export const createAppCache = () => createCache({ key: "eduport-mui", prepend: true });

export const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: {
      main: "#1F5C66",
      light: "#2E7D82",
      dark: "#143D44",
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: "#8A6D3B",
      light: "#A88A50",
      dark: "#6B5230",
      contrastText: "#FFFFFF",
    },
    background: { default: "#F7F5F0", paper: "#FFFFFF" },
    text: { primary: "#1B2A32", secondary: "#5A6B74" },
    divider: "#E4E0D5",
    success: { main: "#2E7D4F" },
    warning: { main: "#B26A00" },
    error: { main: "#B3402E" },
    info: { main: "#3E5C76" },
  },
  shape: { borderRadius: 10 },
  spacing: 8,
  typography: {
    fontFamily: '"Inter", "Helvetica Neue", Arial, sans-serif',
    h1: {
      fontFamily: '"Source Serif 4", Georgia, serif',
      fontWeight: 600,
      fontSize: "2.75rem",
      lineHeight: 1.15,
      letterSpacing: "-0.01em",
    },
    h2: {
      fontFamily: '"Source Serif 4", Georgia, serif',
      fontWeight: 600,
      fontSize: "2rem",
      lineHeight: 1.2,
      letterSpacing: "-0.01em",
    },
    h3: {
      fontFamily: '"Source Serif 4", Georgia, serif',
      fontWeight: 600,
      fontSize: "1.5rem",
      lineHeight: 1.25,
    },
    h4: {
      fontWeight: 600,
      fontSize: "1.25rem",
      lineHeight: 1.3,
    },
    h5: { fontWeight: 600, fontSize: "1.05rem" },
    h6: { fontWeight: 600, fontSize: "0.95rem" },
    subtitle1: { fontSize: "1.05rem", lineHeight: 1.6 },
    body1: { fontSize: "1rem", lineHeight: 1.7 },
    body2: { fontSize: "0.875rem", lineHeight: 1.6 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 10,
          paddingLeft: 20,
          paddingRight: 20,
          paddingTop: 9,
          paddingBottom: 9,
        },
        sizeLarge: { paddingLeft: 26, paddingRight: 26, paddingTop: 11, paddingBottom: 11 },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          border: "1px solid #E4E0D5",
          boxShadow: "0 1px 2px rgba(27,42,50,0.04), 0 10px 28px -16px rgba(27,42,50,0.12)",
          backgroundImage: "none",
        },
      },
    },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 500, borderRadius: 6 } },
    },
    MuiTextField: {
      defaultProps: { variant: "outlined", fullWidth: true },
    },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 600, color: "#5A6B74", fontSize: "0.8rem", letterSpacing: "0.02em" },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: "#14303A", color: "#E8ECEC" },
      },
    },
  },
});
