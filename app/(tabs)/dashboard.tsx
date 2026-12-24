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
import { Brand } from "../../constants/brand";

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
      setProducts([]);
      setTransactions([]);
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

    const transactionsRef = collection(db, "transactions");
    const buyerQuery = query(transactionsRef, where("buyerId", "==", user.uid));
    const sellerQuery = query(transactionsRef, where("sellerId", "==", user.uid));

    let buyerResults: TransactionItem[] = [];
    let sellerResults: TransactionItem[] = [];
    let buyerLoaded = false;
    let sellerLoaded = false;

    const mergeTransactions = () => {
      if (!buyerLoaded || !sellerLoaded) return;
      const combined = new Map<string, TransactionItem>();
      [...buyerResults, ...sellerResults].forEach((item) => combined.set(item.id, item));
      setTransactions(Array.from(combined.values()));
      setLoading(false);
    };

    const unsubBuyer = onSnapshot(
      buyerQuery,
      (snapshot) => {
        buyerResults = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<TransactionItem, "id">),
        }));
        buyerLoaded = true;
        mergeTransactions();
      },
      () => {
        buyerLoaded = true;
        mergeTransactions();
      }
    );

    const unsubSeller = onSnapshot(
      sellerQuery,
      (snapshot) => {
        sellerResults = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<TransactionItem, "id">),
        }));
        sellerLoaded = true;
        mergeTransactions();
      },
      () => {
        sellerLoaded = true;
        mergeTransactions();
      }
    );

    return () => {
      unsubProducts();
      unsubBuyer();
      unsubSeller();
    };
  }, [user?.uid]);

  const stats = useMemo(() => {
    const mySales = transactions.filter((t) => t.sellerId === user?.uid);
    const activeListings = products.filter((p) => p.status === "active").length;
    const offers = transactions.filter((t) => ["awaiting_seller_response", "awaiting_buyer_response"].includes(t.status || "")).length;
    const pending = transactions.filter((t) => ["awaiting_payment", "payment_submitted"].includes(t.status || "")).length;
    const escrow = transactions.filter((t) => ["paid_secure", "meetup_ready"].includes(t.status || "")).length;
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
          backgroundColor: Brand.color.surfaceContainerLow,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color={Brand.color.primary} />
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>Loading dashboard...</Text>
      </View>
    );
  }

  if (user?.isAnonymous) {
    return (
      <View style={{ flex: 1, backgroundColor: Brand.color.surfaceContainerLow, padding: 20, justifyContent: "center" }}>
        <View style={{ backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: Brand.color.outlineVariant }}>
          <Text style={{ color: Brand.color.onSurface, fontSize: 26, fontWeight: "900" }}>Welcome to Zama</Text>
          <Text style={{ color: Brand.color.onSurfaceVariant, marginTop: 10, lineHeight: 22 }}>
            You are browsing as a guest. Create an account or sign in with your phone number to sell items, manage listings, view offers and access transactions.
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/auth/login")}
            style={{ backgroundColor: Brand.color.primary, padding: 16, borderRadius: 18, marginTop: 22, alignItems: "center" }}
          >
            <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Sign in or create account</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.replace("/(tabs)")} style={{ padding: 14, marginTop: 8, alignItems: "center" }}>
            <Text style={{ color: Brand.color.primary, fontWeight: "700" }}>Continue browsing</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => {}} />}
      contentContainerStyle={{
        padding: 16,
        paddingBottom: 40,
        backgroundColor: Brand.color.surfaceContainerLow,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{
          backgroundColor: Brand.color.onSurface,
          borderRadius: 24,
          padding: 20,
          marginBottom: 18,
        }}
      >
        <Text style={{ color: Brand.color.surfaceContainerLowest, fontSize: 28, fontWeight: "900" }}>
          Dashboard
        </Text>
        <Text style={{ color: Brand.color.outlineVariant, marginTop: 8, lineHeight: 20 }}>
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
          backgroundColor: Brand.color.surfaceContainerLowest,
          borderRadius: 20,
          padding: 16,
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          marginBottom: 18,
        }}
      >
        <Text style={{ color: Brand.color.onSurfaceVariant, fontWeight: "700", marginBottom: 6 }}>
          Completed Earnings
        </Text>
        <Text style={{ color: Brand.color.success, fontSize: 28, fontWeight: "900" }}>
          {formatMoney(stats.completed)}
        </Text>
      </View>

      <ActionButton
        title="Sell Product"
        subtitle="Create a new listing"
        onPress={() => router.push("/sell-product")}
      />

      <ActionButton
        title="My Listings"
        subtitle="View, edit, mark sold, or remove your items"
        onPress={() => router.push("/my-listings" as any)}
      />

      <ActionButton
        title="Looking For"
        subtitle="Post what you want to find or respond to buyers"
        onPress={() => router.push("/looking-for" as any)}
      />

      <ActionButton
        title="Transactions"
        subtitle="Manage offers, payments, escrow, and completion"
        onPress={() => router.push("/transactions")}
      />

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
        backgroundColor: Brand.color.surfaceContainerLowest,
        width: "48%",
        borderRadius: 20,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: Brand.color.outlineVariant,
      }}
    >
      <Text style={{ color: Brand.color.onSurfaceVariant, marginBottom: 6 }}>{label}</Text>
      <Text style={{ color: Brand.color.onSurface, fontSize: 24, fontWeight: "900" }}>{value}</Text>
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
        backgroundColor: Brand.color.surfaceContainerLowest,
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: Brand.color.outlineVariant,
        marginBottom: 14,
      }}
    >
      <Text style={{ color: Brand.color.onSurface, fontSize: 17, fontWeight: "900" }}>{title}</Text>
      <Text style={{ color: Brand.color.onSurfaceVariant, marginTop: 6 }}>{subtitle}</Text>
    </TouchableOpacity>
  );
}