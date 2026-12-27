import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db, functions } from "../../lib/firebase";

type Listing = { id: string; kind: "product" | "food"; title?: string; name?: string; category?: string; location?: string; price?: number | string; status?: string; available?: boolean; moderationStatus?: string; sellerId?: string; sellerName?: string };

export default function AdminListingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [products, setProducts] = useState<Listing[]>([]);
  const [foods, setFoods] = useState<Listing[]>([]);
  const items = useMemo(() => [...products, ...foods], [products, foods]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const moderate = async (item: Listing) => {
    const action = item.moderationStatus === "hidden" ? "restore" : "hide";
    if (!reason.trim()) { Alert.alert("Reason required", "Enter a moderation reason before continuing."); return; }
    Alert.alert(action === "hide" ? "Hide this listing?" : "Restore this listing?", "This action will be recorded in the admin moderation log.", [
      { text: "Cancel", style: "cancel" },
      { text: "Continue", style: action === "hide" ? "destructive" : "default", onPress: async () => {
        const key = item.kind + ":" + item.id;
        try { setBusyId(key); await httpsCallable(functions, "moderateListing")({ listingId: item.id, kind: item.kind, action, reason: reason.trim() }); setReason(""); }
        catch (error: any) { Alert.alert("Moderation failed", error?.message || "Please try again."); }
        finally { setBusyId(null); }
      } },
    ]);
  };

  useEffect(() => {
    if (!user || user.isAnonymous) { setLoading(false); return; }
    const stopProducts = onSnapshot(query(collection(db, "products"), orderBy("createdAt", "desc")), (snapshot) => {
      setProducts(snapshot.docs.map((item) => ({ id: item.id, kind: "product" as const, ...(item.data() as Omit<Listing, "id" | "kind">) })));
      setLoading(false);
    }, () => setLoading(false));
    const stopFoods = onSnapshot(query(collection(db, "foods"), orderBy("createdAt", "desc")), (snapshot) => {
      setFoods(snapshot.docs.map((item) => ({ id: item.id, kind: "food" as const, ...(item.data() as Omit<Listing, "id" | "kind">) })));
      setLoading(false);
    }, () => setLoading(false));
    return () => { stopProducts(); stopFoods(); };
  }, [user?.uid]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => !q || item.title?.toLowerCase().includes(q) || item.name?.toLowerCase().includes(q) || item.location?.toLowerCase().includes(q) || item.sellerId?.toLowerCase().includes(q) || item.sellerName?.toLowerCase().includes(q));
  }, [items, search]);

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}><Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} /></TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: "900", color: Brand.color.onSurface }}>Listings</Text>
      </View>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search title, town or seller ID" style={{ margin: 16, padding: 12, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, color: Brand.color.onSurface }} />
      <TextInput value={reason} onChangeText={setReason} placeholder="Reason for hiding or restoring a listing" multiline style={{ marginHorizontal: 16, marginBottom: 12, padding: 12, minHeight: 48, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, color: Brand.color.onSurface }} />
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={Brand.color.primary} /> : (
        <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} ListEmptyComponent={<Text style={{ textAlign: "center", color: Brand.color.onSurfaceVariant, marginTop: 30 }}>No listings found.</Text>} renderItem={({ item }) => (
          <View style={{ padding: 14, marginBottom: 9, borderRadius: 14, borderWidth: 1, borderColor: Brand.color.outlineVariant, backgroundColor: Brand.color.surfaceContainerLowest }}>
            <Text style={{ fontWeight: "800", color: Brand.color.onSurface }}>{item.title || item.name || "Untitled listing"}</Text>
            <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.kind === "food" ? "Food" : item.category || "Other"} · {item.location || item.sellerName || "No location"}</Text>
            <Text style={{ marginTop: 7, color: Brand.color.onSurface, fontWeight: "800" }}>N$ {Number(item.price || 0).toFixed(2)} · {item.kind === "food" ? (item.available ? "Available" : "Unavailable") : item.status || "Unknown"} · {item.moderationStatus === "hidden" ? "HIDDEN BY ADMIN" : "Visible"}</Text>
            <Text style={{ marginTop: 4, color: Brand.color.outline, fontSize: 11 }}>Seller: {item.sellerName || item.sellerId || "Unknown"}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginTop: 10 }}>
            <TouchableOpacity disabled={busyId === item.kind + ":" + item.id} onPress={() => moderate(item)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: item.moderationStatus === "hidden" ? Brand.color.primary : "#9B3434" }}><Text style={{ color: "#FFFFFF", fontWeight: "800" }}>{busyId === item.kind + ":" + item.id ? "Saving..." : item.moderationStatus === "hidden" ? "Restore listing" : "Hide listing"}</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => router.push(`${item.kind === "food" ? "/food" : "/product"}/${item.id}` as any)} style={{ alignSelf: "flex-start", paddingVertical: 8 }}>
              <Text style={{ color: Brand.color.primary, fontWeight: "800" }}>View listing</Text>
            </TouchableOpacity>
          </View>
          </View>
        )} />
      )}
    </View>
  );
}
