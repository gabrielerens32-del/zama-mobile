import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

type UserItem = { id: string; fullName?: string; location?: string; town?: string; verified?: boolean; isAdmin?: boolean; createdAt?: any };

export default function AdminUsersScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!user || user.isAnonymous) { setLoading(false); return; }
    return onSnapshot(collection(db, "users"), (snapshot) => {
      setItems(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<UserItem, "id">) })));
      setLoading(false);
    }, () => setLoading(false));
  }, [user?.uid]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => !q || item.fullName?.toLowerCase().includes(q) || item.id.toLowerCase().includes(q));
  }, [items, search]);

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}><Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} /></TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: "900", color: Brand.color.onSurface }}>Users</Text>
      </View>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search name or user ID" style={{ margin: 16, padding: 12, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, color: Brand.color.onSurface }} />
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={Brand.color.primary} /> : (
        <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} ListEmptyComponent={<Text style={{ textAlign: "center", color: Brand.color.onSurfaceVariant, marginTop: 30 }}>No users found.</Text>} renderItem={({ item }) => (
          <View style={{ padding: 14, marginBottom: 9, borderRadius: 14, borderWidth: 1, borderColor: Brand.color.outlineVariant, backgroundColor: Brand.color.surfaceContainerLowest }}>
            <Text style={{ fontWeight: "800", color: Brand.color.onSurface }}>{item.fullName || "Unnamed user"}</Text>
            <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.town || item.location || "Location not set"} · {item.id}</Text>
            <Text style={{ marginTop: 7, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.verified ? "Verified" : "Not verified"}{item.isAdmin ? " · Administrator" : ""}</Text>
          </View>
        )} />
      )}
    </View>
  );
}
