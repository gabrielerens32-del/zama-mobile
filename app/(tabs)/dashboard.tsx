import { useRouter } from "expo-router";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

type ProductItem = {
  id: string;
  status?: string;
};

type TransactionItem = {
  id: string;
  sellerId?: string;
  buyerId?: string;
  amount?: number;
  sellerGets?: number;
  status?: string;
};

const formatMoney = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return `N$${parsed.toFixed(2)}`;
};

export default function DashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid || user.isAnonymous) {
      setLoading(false);
      return;
    }

    const unsubProducts = onSnapshot(
      query(collection(db, "products"), where("sellerId", "==", user.uid)),
      (snapshot) => {
        const items = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<ProductItem, "id">),
        }));
        setProducts(items);
      }
    );

    const unsubTransactions = onSnapshot(
      query(collection(db, "transactions"), where("participants", "array-contains", user.uid)),
      (snapshot) => {
        const items = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<TransactionItem, "id">),
        }));
        setTransactions(items);
        setLoading(false);
      }
    );

    return () => {
      unsubProducts();
      unsubTransactions();
    };
  }, [user?.uid]);

  const stats = useMemo(() => {
    const mySales = transactions.filter((t) => t.sellerId === user?.uid);
    const activeListings = products.filter((p) => p.status === "active").length;
    const offers = transactions.filter((t) => t.status === "offer_sent").length;
    const pending = transactions.filter((t) => t.status === "payment_pending").length;
    const escrow = transactions.filter((t) => t.status === "in_escrow").length;
    const completed = mySales
      .filter((t) => t.status === "completed")
      .reduce((sum, t) => sum + Number(t.sellerGets ?? 0), 0);

    return {
      activeListings,
      offers,
      pending,
      escrow,
      completed,
    };
  }, [products, transactions, user?.uid]);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#f4f7fb",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={{ marginTop: 12, color: "#475569" }}>Loading dashboard...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => {}} />}
      contentContainerStyle={{
        padding: 16,
        paddingBottom: 40,
        backgroundColor: "#f4f7fb",
      }}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{
          backgroundColor: "#0f172a",
          borderRadius: 24,
          padding: 20,
          marginBottom: 18,
        }}
      >
        <Text style={{ color: "#fff", fontSize: 28, fontWeight: "900" }}>
          Dashboard
        </Text>
        <Text style={{ color: "#cbd5e1", marginTop: 8, lineHeight: 20 }}>
          Control your business, offers, transactions, and profile.
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <DashCard label="Active Listings" value={String(stats.activeListings)} />
        <DashCard label="Offers" value={String(stats.offers)} />
        <DashCard label="Pending" value={String(stats.pending)} />
        <DashCard label="In Escrow" value={String(stats.escrow)} />
      </View>

      <View
        style={{
          backgroundColor: "#fff",
          borderRadius: 20,
          padding: 16,
          borderWidth: 1,
          borderColor: "#e2e8f0",
          marginBottom: 18,
        }}
      >
        <Text style={{ color: "#64748b", fontWeight: "700", marginBottom: 6 }}>
          Completed Earnings
        </Text>
        <Text style={{ color: "#16a34a", fontSize: 28, fontWeight: "900" }}>
          {formatMoney(stats.completed)}
        </Text>
      </View>

      {!user?.isAnonymous && (
        <>
          <ActionButton
            title="Sell Product"
            subtitle="Create a new listing"
            onPress={() => router.push("/sell-product")}
          />
          <ActionButton
            title="Transactions"
            subtitle="Manage offers, payments, escrow, and completion"
            onPress={() => router.push("/transactions")}
          />
        </>
      )}
      {user?.isAnonymous && (
        <Text style={{ color: "#475569", lineHeight: 21, marginBottom: 18 }}>
          You are browsing as a guest. Selling and transaction tools are temporarily unavailable while sign-in is disabled.
        </Text>
      )}

      <ActionButton
        title="Marketplace"
        subtitle="Browse current listings"
        onPress={() => router.push("/(tabs)")}
      />

      <ActionButton
        title="Settings / Profile"
        subtitle="Open account settings and sign out"
        onPress={() => router.push("/(tabs)/profile")}
      />
    </ScrollView>
  );
}

function DashCard({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        backgroundColor: "#fff",
        width: "48%",
        borderRadius: 20,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: "#e2e8f0",
      }}
    >
      <Text style={{ color: "#64748b", marginBottom: 6 }}>{label}</Text>
      <Text style={{ color: "#0f172a", fontSize: 24, fontWeight: "900" }}>{value}</Text>
    </View>
  );
}

function ActionButton({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        backgroundColor: "#fff",
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: "#e2e8f0",
        marginBottom: 14,
      }}
    >
      <Text style={{ color: "#0f172a", fontSize: 17, fontWeight: "900" }}>{title}</Text>
      <Text style={{ color: "#64748b", marginTop: 6 }}>{subtitle}</Text>
    </TouchableOpacity>
  );
}