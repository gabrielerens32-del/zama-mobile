/**
 * ZAMA brand theme.
 * Colors pulled directly from the approved Tailwind design tokens.
 * Use these everywhere instead of hardcoded hex values so the whole
 * app re-themes from one place.
 */

export const Brand = {
  color: {
    onPrimary: "#ffffff",
    primaryContainer: "#f97316", // bright orange accent
    surfaceVariant: "#f6ded3",
    onPrimaryFixed: "#341100",
    error: "#ba1a1a",
    surfaceContainerHighest: "#f6ded3",
    surfaceContainer: "#ffeae0",
    tertiaryFixedDim: "#93ccff",
    onSecondaryContainer: "#785c38",
    onSecondaryFixed: "#2a1800",
    tertiaryFixed: "#cde5ff",
    tertiary: "#006398",
    inverseOnSurface: "#ffede6",
    surfaceContainerHigh: "#fce3d9",
    surfaceContainerLow: "#fff1eb",
    surfaceBright: "#fff8f6",
    onTertiaryFixedVariant: "#004b74",
    background: "#fff8f6",
    secondaryContainer: "#fdd6a9",
    onTertiary: "#ffffff",
    tertiaryContainer: "#00a2f4",
    secondary: "#755935",
    secondaryFixed: "#ffddb7",
    onErrorContainer: "#93000a",
    primaryFixedDim: "#ffb690",
    inverseSurface: "#3c2d26",
    onTertiaryFixed: "#001d32",
    onPrimaryContainer: "#582200",
    outline: "#8c7164",
    surfaceDim: "#edd5cb",
    surfaceTint: "#9d4300",
    onPrimaryFixedVariant: "#783200",
    surface: "#fff8f6",
    onSecondaryFixedVariant: "#5b4220",
    inversePrimary: "#ffb690",
    onBackground: "#251913",
    onTertiaryContainer: "#003554",
    outlineVariant: "#e0c0b1",
    primaryFixed: "#ffdbca",
    secondaryFixedDim: "#e6c095",
    onSecondary: "#ffffff",
    primary: "#9d4300", // brand orange, matches logo mark
    surfaceContainerLowest: "#ffffff",
    onError: "#ffffff",
    errorContainer: "#ffdad6",
    onSurface: "#251913",
    onSurfaceVariant: "#584237",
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