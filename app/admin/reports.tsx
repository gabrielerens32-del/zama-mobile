import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

type Report = { id: string; targetTitle?: string; targetType?: string; targetId?: string; reporterId?: string; reason?: string; details?: string; status?: string; createdAt?: any };

export default function AdminReportsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!user || user.isAnonymous) { setLoading(false); return; }
    return onSnapshot(query(collection(db, "reports"), orderBy("createdAt", "desc")), (snapshot) => {
      setItems(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<Report, "id">) })));
      setLoading(false);
    }, () => setLoading(false));
  }, [user?.uid]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => !q || item.targetTitle?.toLowerCase().includes(q) || item.reason?.toLowerCase().includes(q) || item.reporterId?.toLowerCase().includes(q));
  }, [items, search]);

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}><Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} /></TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: "900", color: Brand.color.onSurface }}>Reports</Text>
      </View>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search report, listing or reporter ID" style={{ margin: 16, padding: 12, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, color: Brand.color.onSurface }} />
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={Brand.color.primary} /> : (
        <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} ListEmptyComponent={<Text style={{ textAlign: "center", color: Brand.color.onSurfaceVariant, marginTop: 30 }}>No reports found.</Text>} renderItem={({ item }) => (
          <View style={{ padding: 14, marginBottom: 9, borderRadius: 14, borderWidth: 1, borderColor: Brand.color.outlineVariant, backgroundColor: Brand.color.surfaceContainerLowest }}>
            <Text style={{ fontWeight: "800", color: Brand.color.onSurface }}>{item.targetTitle || "Reported content"}</Text>
            <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.targetType || "Unknown"} · {item.reason || "No reason"} · {item.status || "open"}</Text>
            {item.details ? <Text style={{ marginTop: 7, color: Brand.color.onSurfaceVariant, lineHeight: 19 }}>{item.details}</Text> : null}
            <Text style={{ marginTop: 7, color: Brand.color.outline, fontSize: 11 }}>Report ID: {item.id} · Reporter: {item.reporterId || "Unknown"}</Text>
            {item.targetType === "product" && item.targetId ? <TouchableOpacity onPress={() => router.push(`/product/${item.targetId}` as any)} style={{ alignSelf: "flex-start", marginTop: 8 }}><Text style={{ color: Brand.color.primary, fontWeight: "800" }}>View reported listing</Text></TouchableOpacity> : null}
          </View>
        )} />
      )}
    </View>
  );
}
