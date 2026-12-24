import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { Brand } from "../constants/brand";

// A short reminder of how Zama works. The full wording is in the Terms.
export default function MarketplaceNotice() {
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        marginTop: 16,
        padding: 14,
        borderRadius: Brand.radius.xxl,
        backgroundColor: Brand.color.surfaceContainerLow,
      }}
    >
      <Ionicons name="information-circle-outline" size={20} color={Brand.color.onSurfaceVariant} />
      <Text style={{ flex: 1, fontSize: 12, lineHeight: 18, color: Brand.color.onSurfaceVariant }}>
        Zama is a marketplace that connects buyers and sellers. Sellers are responsible for their items and listings. Check
        the item before you authorise payment to be released. Zama cannot release it without your code.
      </Text>
    </View>
  );
}
