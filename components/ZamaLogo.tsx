import { Image, type ImageStyle, type StyleProp } from "react-native";

const SOURCES = {
  black: require("../assets/images/zama-logo.png"),
  white: require("../assets/images/zama-logo-white.png"),
};

// Width divided by height of the logo artwork, so it is never stretched.
const ASPECT_RATIO = 1005 / 396;

type Props = {
  width?: number;
  // Use "white" on dark backgrounds (the splash screen).
  variant?: "black" | "white";
  style?: StyleProp<ImageStyle>;
};

export default function ZamaLogo({ width = 160, variant = "black", style }: Props) {
  return (
    <Image
      source={SOURCES[variant]}
      accessibilityRole="image"
      accessibilityLabel="Zama"
      style={[{ width, height: width / ASPECT_RATIO, resizeMode: "contain" }, style]}
    />
  );
}
