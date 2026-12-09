import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { Brand } from "../constants/brand";

// Shown on listings that passed a Zama inspection.
export default function InspectionBadge({ small = false }: { small?: boolean }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 4,
        backgroundColor: "#e8f5e9",
        borderRadius: Brand.radius.full,
        paddingHorizontal: small ? 8 : 10,
        paddingVertical: small ? 2 : 4,
      }}
    >
      <Ionicons name="shield-checkmark" size={small ? 12 : 14} color="#2e7d32" />
      <Text style={{ fontSize: small ? 11 : 12, fontWeight: "800", color: "#2e7d32" }}>INSPECTED</Text>
    </View>
  );
}
