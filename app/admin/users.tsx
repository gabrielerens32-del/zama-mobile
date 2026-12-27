import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db, functions } from "../../lib/firebase";

type UserItem = { id: string; fullName?: string; location?: string; town?: string; verified?: boolean; isAdmin?: boolean; accountStatus?: string; createdAt?: any };

export default function AdminUsersScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const moderate = async (item: UserItem) => {
    const action = item.accountStatus === "suspended" ? "restore" : "suspend";
    if (!reason.trim()) { Alert.alert("Reason required", "Enter a moderation reason before continuing."); return; }
    Alert.alert(action === "suspend" ? "Suspend this account?" : "Restore this account?", `${action === "suspend" ? "The user will be blocked from registered account actions." : "The user will regain account access."} Continue?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Continue", style: action === "suspend" ? "destructive" : "default", onPress: async () => {
        try { setBusyId(item.id); await httpsCallable(functions, "moderateUser")({ userId: item.id, action, reason: reason.trim() }); setReason(""); }
        catch (error: any) { Alert.alert("Moderation failed", error?.message || "Please try again."); }
        finally { setBusyId(null); }
      } },
    ]);
  };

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
      <TextInput value={reason} onChangeText={setReason} placeholder="Reason for suspension or restoration" multiline style={{ marginHorizontal: 16, marginBottom: 12, padding: 12, minHeight: 48, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, color: Brand.color.onSurface }} />
      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={Brand.color.primary} /> : (
        <FlatList data={filtered} keyExtractor={(item) => item.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} ListEmptyComponent={<Text style={{ textAlign: "center", color: Brand.color.onSurfaceVariant, marginTop: 30 }}>No users found.</Text>} renderItem={({ item }) => (
          <View style={{ padding: 14, marginBottom: 9, borderRadius: 14, borderWidth: 1, borderColor: Brand.color.outlineVariant, backgroundColor: Brand.color.surfaceContainerLowest }}>
            <Text style={{ fontWeight: "800", color: Brand.color.onSurface }}>{item.fullName || "Unnamed user"}</Text>
            <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.town || item.location || "Location not set"} · {item.id}</Text>
            <Text style={{ marginTop: 7, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>{item.verified ? "Verified" : "Not verified"} · {item.accountStatus === "suspended" ? "SUSPENDED" : "Active"}{item.isAdmin ? " · Administrator" : ""}</Text>
            {!item.isAdmin ? <TouchableOpacity disabled={busyId === item.id} onPress={() => moderate(item)} style={{ alignSelf: "flex-start", marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: item.accountStatus === "suspended" ? Brand.color.primary : "#9B3434" }}><Text style={{ color: "#FFFFFF", fontWeight: "800" }}>{busyId === item.id ? "Saving..." : item.accountStatus === "suspended" ? "Restore account" : "Suspend account"}</Text></TouchableOpacity> : null}
          </View>
        )} />
      )}
    </View>
  );
}
