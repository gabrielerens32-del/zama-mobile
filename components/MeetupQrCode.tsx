import { View } from "react-native";
import QRCode from "react-native-qrcode-svg";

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
        backgroundColor: "#ffffff",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#e5e7eb",
      }}
    >
      <QRCode value={value} size={size} color="#000000" backgroundColor="#ffffff" ecl="M" />
    </View>
  );
}
