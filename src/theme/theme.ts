"use client";

import { createTheme } from "@mui/material/styles";
import { designTokens } from "./tokens";

export const appTheme = createTheme({
  palette: {
    mode: "light",
    primary: { main: designTokens.colors.green, dark: designTokens.colors.greenDark },
    secondary: { main: designTokens.colors.orange },
    background: { default: designTokens.colors.paper, paper: designTokens.colors.card },
    text: { primary: designTokens.colors.ink, secondary: designTokens.colors.muted },
    divider: designTokens.colors.line,
  },
  shape: { borderRadius: designTokens.shape.controlRadius },
  typography: {
    fontFamily: designTokens.typography.fontFamily,
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 999, paddingInline: 20, minHeight: 44, boxShadow: "none" },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: { borderRadius: designTokens.shape.cardRadius, boxShadow: "none" },
      },
    },
    MuiTextField: {
      defaultProps: { size: "small", fullWidth: true },
    },
  },
});
