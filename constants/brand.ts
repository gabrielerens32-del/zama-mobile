/**
 * ZAMA brand theme: black and white, taken from the Zama logo (a leaping black
 * panther, bold angular lettering and speed lines).
 *
 * Use these tokens everywhere instead of hard-coded hex values, so the whole
 * app re-themes from this one file.
 *
 * ACCENT COLOUR: not decided yet. The identity is strictly black and white for
 * now. When an accent is chosen, set `accent` below and use Brand.color.accent
 * for highlights (prices, badges, selected states). Nothing needs to change
 * anywhere else. Until then it deliberately equals `primary`.
 */

export const Brand = {
  color: {
    // ---- the identity: black on white ----
    primary: "#0a0a0a",
    onPrimary: "#ffffff",
    primaryContainer: "#262626",
    onPrimaryContainer: "#ffffff",

    // Placeholder for the accent colour that is still to be chosen.
    accent: "#0a0a0a",
    onAccent: "#ffffff",

    background: "#ffffff",
    onBackground: "#0a0a0a",
    surface: "#ffffff",
    surfaceBright: "#ffffff",
    surfaceDim: "#dadada",
    surfaceContainerLowest: "#ffffff",
    surfaceContainerLow: "#f7f7f7",
    surfaceContainer: "#f1f1f1",
    surfaceContainerHigh: "#ebebeb",
    surfaceContainerHighest: "#e4e4e4",
    surfaceVariant: "#e4e4e4",
    surfaceTint: "#0a0a0a",
    onSurface: "#0a0a0a",
    onSurfaceVariant: "#4a4a4a",
    outline: "#8a8a8a",
    outlineVariant: "#d6d6d6",
    inverseSurface: "#121212",
    inverseOnSurface: "#f5f5f5",
    inversePrimary: "#ffffff",

    secondary: "#4a4a4a",
    onSecondary: "#ffffff",
    secondaryContainer: "#e4e4e4",
    onSecondaryContainer: "#1a1a1a",
    tertiary: "#2b2b2b",
    onTertiary: "#ffffff",
    tertiaryContainer: "#d0d0d0",
    onTertiaryContainer: "#121212",

    primaryFixed: "#e8e8e8",
    primaryFixedDim: "#bdbdbd",
    onPrimaryFixed: "#0a0a0a",
    onPrimaryFixedVariant: "#333333",
    secondaryFixed: "#e4e4e4",
    secondaryFixedDim: "#c4c4c4",
    onSecondaryFixed: "#121212",
    onSecondaryFixedVariant: "#3a3a3a",
    tertiaryFixed: "#dcdcdc",
    tertiaryFixedDim: "#b8b8b8",
    onTertiaryFixed: "#0a0a0a",
    onTertiaryFixedVariant: "#2e2e2e",

    // ---- status colours: these carry meaning, so they stay colour ----
    error: "#ba1a1a",
    onError: "#ffffff",
    errorContainer: "#ffdad6",
    onErrorContainer: "#93000a",
    success: "#2e7d32",
    successContainer: "#e8f5e9",
    warning: "#b26a00",
    warningContainer: "#fff4d6",
    onWarningContainer: "#7a4b00",
  },

  radius: {
    default: 4,
    lg: 8,
    xl: 12,
    xxl: 24,
    full: 9999,
  },

  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
    gutter: 16,
    containerMargin: 20,
  },

  // Be Vietnam Pro is the brand typeface (loaded via @expo-google-fonts/be-vietnam-pro
  // in app/_layout.tsx). These exact string names must match the font keys passed
  // to useFonts() there, or React Native will silently fall back to the system font.
  font: {
    family: "BeVietnamPro_400Regular",
    familySemiBold: "BeVietnamPro_600SemiBold",
    familyBold: "BeVietnamPro_700Bold",
  },

  type: {
    bodySm: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
    bodyMd: { fontSize: 16, lineHeight: 24, fontWeight: "400" as const },
    bodyLg: { fontSize: 18, lineHeight: 28, fontWeight: "400" as const },
    labelMd: { fontSize: 14, lineHeight: 16, fontWeight: "600" as const, letterSpacing: 0.7 },
    headlineMd: { fontSize: 20, lineHeight: 28, fontWeight: "600" as const },
    headlineLg: { fontSize: 24, lineHeight: 32, fontWeight: "700" as const, letterSpacing: -0.2 },
    headlineXlMobile: { fontSize: 28, lineHeight: 36, fontWeight: "700" as const },
    headlineXl: { fontSize: 32, lineHeight: 40, fontWeight: "700" as const, letterSpacing: -0.4 },
  },
};

export default Brand;