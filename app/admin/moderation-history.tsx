import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Text, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

type ModerationLog = {
  id: string;
  action?: string;
  targetType?: string;
  targetId?: string;
  actorId?: string;
  reason?: string;
  createdAt?: { toDate?: () => Date } | Date | null;
};

const ACTION_LABELS: Record<string, string> = {
  user_suspended: "Account suspended",
  user_restored: "Account restored",
  listing_hidden: "Listing hidden",
  listing_restored: "Listing restored",
  report_resolved: "Report resolved",
  report_reopened: "Report reopened",
};

function formatDate(value: ModerationLog["createdAt"]): string {
  if (!value) return "Date unavailable";
  try {
    const date = value instanceof Date ? value : value.toDate?.();
    return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Date unavailable";
  } catch {
    return "Date unavailable";
  }
}

export default function AdminModerationHistoryScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<ModerationLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || user.isAnonymous) {
      setItems([]);
      setLoading(false);
      return;
    }
    const logsQuery = query(collection(db, "adminModerationLogs"), orderBy("createdAt", "desc"), limit(100));
    return onSnapshot(logsQuery, (snapshot) => {
      setItems(snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<ModerationLog, "id">) })));
      setLoading(false);
    }, (error) => {
      setLoading(false);
      Alert.alert("Could not load moderation history", error.message || "Administrator access is required.");
    });
  }, [user?.uid]);

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: "900", color: Brand.color.onSurface }}>Moderation history</Text>
          <Text style={{ marginTop: 3, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Latest 100 administrator actions</Text>
        </View>
      </View>
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={Brand.color.primary} /> : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 40, flexGrow: 1 }}
          ListEmptyComponent={<Text style={{ textAlign: "center", color: Brand.color.onSurfaceVariant, marginTop: 30 }}>No moderation actions recorded yet.</Text>}
          renderItem={({ item }) => (
            <View style={{ padding: 14, marginBottom: 9, borderRadius: 14, borderWidth: 1, borderColor: Brand.color.outlineVariant, backgroundColor: Brand.color.surfaceContainerLowest }}>
              <Text style={{ fontWeight: "900", color: Brand.color.onSurface }}>{ACTION_LABELS[item.action || ""] || item.action || "Moderation action"}</Text>
              <Text style={{ marginTop: 5, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.targetType || "Target"} · {item.targetId || "ID unavailable"}</Text>
              <Text style={{ marginTop: 5, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>By: {item.actorId || "Administrator ID unavailable"}</Text>
              <Text style={{ marginTop: 8, color: Brand.color.onSurface, lineHeight: 19 }}>{item.reason || "No reason recorded"}</Text>
              <Text style={{ marginTop: 8, color: Brand.color.outline, fontSize: 11 }}>{formatDate(item.createdAt)}</Text>
            </View>
          )}
        />
      )}
    </View>
  );
}
