import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, doc, getCountFromServer, getDoc, query, where } from "firebase/firestore";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

type Stats = {
  users: number;
  activeListings: number;
  availableFood: number;
  openReports: number;
  pendingEft: number;
  openInspections: number;
  pendingPayouts: number;
};

const EMPTY: Stats = { users: 0, activeListings: 0, availableFood: 0, openReports: 0, pendingEft: 0, openInspections: 0, pendingPayouts: 0 };

function StatCard({ label, value, icon }: { label: string; value: number; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={{ flex: 1, minWidth: "46%", padding: 15, borderRadius: 16, borderWidth: 1, borderColor: Brand.color.outlineVariant, backgroundColor: Brand.color.surfaceContainerLowest }}>
      <Ionicons name={icon} size={20} color={Brand.color.primary} />
      <Text style={{ marginTop: 12, fontSize: 26, fontWeight: "900", color: Brand.color.onSurface }}>{value}</Text>
      <Text style={{ marginTop: 3, color: Brand.color.onSurfaceVariant, fontSize: 12, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}

function AdminLink({ title, subtitle, route, icon }: { title: string; subtitle: string; route: string; icon: keyof typeof Ionicons.glyphMap }) {
  const router = useRouter();
  return (
    <TouchableOpacity onPress={() => router.push(route as any)} style={{ flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: Brand.color.outlineVariant }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.surfaceContainer }}>
        <Ionicons name={icon} size={19} color={Brand.color.primary} />
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ fontWeight: "800", color: Brand.color.onSurface }}>{title}</Text>
        <Text style={{ marginTop: 2, fontSize: 12, color: Brand.color.onSurfaceVariant }}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
    </TouchableOpacity>
  );
}

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<Stats>(EMPTY);

  const loadStats = useCallback(async () => {
    if (!user || user.isAnonymous) return;
    try {
      setLoading(true);
      const [users, activeListings, availableFood, openReports, pendingEft, openInspections, pendingPayouts] = await Promise.all([
        getCountFromServer(collection(db, "users")),
        getCountFromServer(query(collection(db, "products"), where("status", "==", "active"))),
        getCountFromServer(query(collection(db, "foods"), where("available", "==", true))),
        getCountFromServer(query(collection(db, "reports"), where("status", "==", "open"))),
        getCountFromServer(query(collection(db, "transactions"), where("status", "==", "payment_submitted"), where("paymentMethod", "==", "eft"))),
        getCountFromServer(query(collection(db, "inspections"), where("status", "in", ["INSPECTION_REQUESTED", "AGENT_ASSIGNED", "INSPECTION_IN_PROGRESS"]))),
        getCountFromServer(query(collection(db, "sellerWallets"), where("pendingCents", ">", 0))),
      ]);
      setStats({
        users: users.data().count,
        activeListings: activeListings.data().count,
        availableFood: availableFood.data().count,
        openReports: openReports.data().count,
        pendingEft: pendingEft.data().count,
        openInspections: openInspections.data().count,
        pendingPayouts: pendingPayouts.data().count,
      });
    } catch (error: any) {
      Alert.alert("Could not load admin overview", error?.message || "Please try again.");
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      if (!user || user.isAnonymous) {
        setAuthorized(false);
        setChecking(false);
        return;
      }
      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        if (!active) return;
        const isAdmin = profile.exists() && profile.data().isAdmin === true;
        setAuthorized(isAdmin);
        setChecking(false);
        if (isAdmin) void loadStats();
      } catch {
        if (active) {
          setAuthorized(false);
          setChecking(false);
        }
      }
    };
    void verify();
    return () => { active = false; };
  }, [user?.uid, loadStats]);

  if (checking || loading && !authorized) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}><ActivityIndicator size="large" color={Brand.color.primary} /></View>;
  }
  if (!authorized) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: Brand.color.background }}><Text style={{ color: Brand.color.onSurface, fontWeight: "800", fontSize: 18 }}>Admin access required</Text><TouchableOpacity onPress={() => router.back()} style={{ marginTop: 14 }}><Text style={{ color: Brand.color.primary, fontWeight: "800" }}>Go back</Text></TouchableOpacity></View>;
  }

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 16, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}><Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} /></TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 23, fontWeight: "900", color: Brand.color.onSurface }}>Admin Dashboard</Text>
          <Text style={{ marginTop: 3, color: Brand.color.onSurfaceVariant }}>Marketplace operations overview</Text>
        </View>
        <TouchableOpacity onPress={loadStats} disabled={loading}><Ionicons name="refresh" size={21} color={Brand.color.primary} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <StatCard label="Registered users" value={stats.users} icon="people-outline" />
          <StatCard label="Active listings" value={stats.activeListings} icon="pricetags-outline" />
          <StatCard label="Available food listings" value={stats.availableFood} icon="restaurant-outline" />
          <StatCard label="Open reports" value={stats.openReports} icon="flag-outline" />
          <StatCard label="EFTs awaiting review" value={stats.pendingEft} icon="card-outline" />
          <StatCard label="Open inspections" value={stats.openInspections} icon="search-outline" />
          <StatCard label="Pending payouts" value={stats.pendingPayouts} icon="wallet-outline" />
        </View>

        <Text style={{ marginTop: 24, marginBottom: 10, fontSize: 16, fontWeight: "900", color: Brand.color.onSurface }}>Marketplace management</Text>
        <View style={{ borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 16, backgroundColor: Brand.color.surfaceContainerLowest, overflow: "hidden" }}>
          <AdminLink title="Reports" subtitle="Review reports submitted by marketplace users" route="/admin/reports" icon="flag-outline" />
          <AdminLink title="Moderation history" subtitle="Review the latest 100 recorded admin actions" route="/admin/moderation-history" icon="time-outline" />
          <AdminLink title="Users" subtitle="View registered marketplace accounts" route="/admin/users" icon="people-outline" />
          <AdminLink title="Listings" subtitle="Review active and inactive product listings" route="/admin/listings" icon="pricetags-outline" />
          <AdminLink title="EFT payments & refunds" subtitle="Review proof of payment and refund requests" route="/admin/eft-review" icon="card-outline" />
          <AdminLink title="Wallets & payouts" subtitle="Review balances, commission and seller payouts" route="/admin/wallets" icon="wallet-outline" />
          <AdminLink title="Inspections" subtitle="Manage inspection requests and assignments" route="/admin/inspections" icon="clipboard-outline" />
          <AdminLink title="Zama Agents" subtitle="Manage agents and town assignments" route="/admin/agents" icon="shield-checkmark-outline" />
        </View>
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant, fontSize: 12, lineHeight: 18 }}>
          Moderation actions require an administrator account and a reason. User suspension disables Firebase Authentication and registered-user access; listing visibility and report status changes are recorded in the moderation log.
        </Text>
      </ScrollView>
    </View>
  );
}
