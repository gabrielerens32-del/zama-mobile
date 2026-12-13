import { View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Brand } from "../constants/brand";

type Props = {
  value: string;
  size?: number;
};

// The QR sits on a white card with a quiet zone so it scans reliably from
// another phone, even when the app is in dark mode.
export default function MeetupQrCode({ value, size = 220 }: Props) {
  return (
    <View
      style={{
        alignSelf: "center",
        padding: 14,
        backgroundColor: Brand.color.surfaceContainerLowest,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: Brand.color.outlineVariant,
      }}
    >
      <QRCode value={value} size={size} color={Brand.color.onSurface} backgroundColor={Brand.color.surfaceContainerLowest} ecl="M" />
    </View>
  );
}
