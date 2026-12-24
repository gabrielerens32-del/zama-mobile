import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { Brand } from "../constants/brand";

// Shown on listings that a Zama Agent has inspected. It means a report exists
// to read, not that the item is guaranteed to be good.
export default function InspectionBadge({ small = false }: { small?: boolean }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 4,
        backgroundColor: Brand.color.successContainer,
        borderRadius: Brand.radius.full,
        paddingHorizontal: small ? 8 : 10,
        paddingVertical: small ? 2 : 4,
      }}
    >
      <Ionicons name="shield-checkmark" size={small ? 12 : 14} color={Brand.color.success} />
      <Text style={{ fontSize: small ? 11 : 12, fontWeight: "800", color: Brand.color.success }}>INSPECTED</Text>
    </View>
  );
}
