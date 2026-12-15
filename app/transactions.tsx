import { useRouter } from "expo-router";
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { db } from "../lib/firebase";
import { Brand } from "../constants/brand";

type TransactionStatus =
  | "awaiting_seller_response"
  | "countered"
  | "awaiting_buyer_response"
  | "awaiting_payment"
  | "payment_submitted"
  | "paid_secure"
  | "meetup_ready"
  | "completed"
  | "cancelled"
  | "rejected"
  | "refund_pending"
  | "refunded";

type PaymentStatus =
  | "unpaid"
  | "submitted"
  | "paid"
  | "failed"
  | "refunded";

type EscrowStatus =
  | "not_funded"
  | "held"
  | "ready_to_release"
  | "released"
  | "refunded"
  | "not_applicable";

type MeetupStatus = "not_ready" | "ready" | "done";

type Transaction = {
  id: string;
  productId: string;
  productTitle: string;
  productImage?: string | null;

  buyerId: string;
  buyerPhone: string;
  sellerId: string;
  sellerPhone: string;

  listedPrice: number;
  currentAmount: number;
  buyerOfferAmount: number | null;
  counterOfferAmount: number | null;
  acceptedAmount: number | null;

  mode: "buy_now" | "offer";
  negotiationRound: number;
  lastActionBy: "buyer" | "seller" | "admin";

  status: TransactionStatus;
  paymentStatus: PaymentStatus;
  escrowStatus: EscrowStatus;
  meetupStatus: MeetupStatus;

  location?: string;

  paymentProvider?: "cash" | "eft" | "dev_mode" | "paytoday" | "bankwindhoek" | "manual" | null;
  paymentReference?: string | null;
  devPaymentNote?: string | null;

  qrExpiresAt?: number | null;

  createdAt?: any;
  updatedAt?: any;
};

type FilterKey =
  | "all"
  | "action_needed"
  | "payment"
  | "meetup"
  | "completed"
  | "cancelled";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "action_needed", label: "Action Needed" },
  { key: "payment", label: "Payment" },
  { key: "meetup", label: "Meetup" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export default function TransactionsScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [viewMode, setViewMode] = useState<"all" | "buying" | "selling">("all");

  useEffect(() => {
    if (!user || user.isAnonymous) {
      setTransactions([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const transactionsRef = collection(db, "transactions");

    const buyerQuery = query(
      transactionsRef,
      where("buyerId", "==", user.uid),
      orderBy("updatedAt", "desc")
    );

    const sellerQuery = query(
      transactionsRef,
      where("sellerId", "==", user.uid),
      orderBy("updatedAt", "desc")
    );

    let buyerResults: Transaction[] = [];
    let sellerResults: Transaction[] = [];

    let buyerLoaded = false;
    let sellerLoaded = false;

    const mergeAndSet = () => {
      if (!buyerLoaded || !sellerLoaded) return;

      const combinedMap = new Map<string, Transaction>();

      [...buyerResults, ...sellerResults].forEach((item) => {
        combinedMap.set(item.id, item);
      });

      const combined = Array.from(combinedMap.values()).sort((a, b) => {
        const aTime = a.updatedAt?.seconds
          ? a.updatedAt.seconds * 1000
          : a.updatedAt?.toMillis?.() || 0;
        const bTime = b.updatedAt?.seconds
          ? b.updatedAt.seconds * 1000
          : b.updatedAt?.toMillis?.() || 0;

        return bTime - aTime;
      });

      setTransactions(combined);
      setLoading(false);
      setRefreshing(false);
    };

    const unsubBuyer = onSnapshot(
      buyerQuery,
      (snapshot) => {
        buyerResults = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<Transaction, "id">),
        }));
        buyerLoaded = true;
        mergeAndSet();
      },
      () => {
        buyerLoaded = true;
        mergeAndSet();
      }
    );

    const unsubSeller = onSnapshot(
      sellerQuery,
      (snapshot) => {
        sellerResults = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<Transaction, "id">),
        }));
        sellerLoaded = true;
        mergeAndSet();
      },
      () => {
        sellerLoaded = true;
        mergeAndSet();
      }
    );

    return () => {
      unsubBuyer();
      unsubSeller();
    };
  }, [user]);

  const onRefresh = () => {
    setRefreshing(true);
  };

  const isActionNeeded = (item: Transaction) => {
    if (!user) return false;

    const isBuyer = item.buyerId === user.uid;
    const isSeller = item.sellerId === user.uid;

    if (isSeller && item.status === "awaiting_seller_response") return true;
    if (isBuyer && item.status === "awaiting_buyer_response") return true;
    if (isBuyer && item.status === "awaiting_payment") return true;
    if (isSeller && item.status === "payment_submitted") return true;
    if (isSeller && item.status === "paid_secure") return true;
    if (isBuyer && item.status === "meetup_ready") return true;

    return false;
  };

  const filteredTransactions = useMemo(() => {
    let list = [...transactions];

    if (user) {
      if (viewMode === "buying") {
        list = list.filter((item) => item.buyerId === user.uid);
      }

      if (viewMode === "selling") {
        list = list.filter((item) => item.sellerId === user.uid);
      }
    }

    switch (activeFilter) {
      case "action_needed":
        return list.filter(isActionNeeded);

      case "payment":
        return list.filter((item) =>
          ["awaiting_payment", "payment_submitted", "paid_secure"].includes(
            item.status
          )
        );

      case "meetup":
        return list.filter((item) =>
          ["meetup_ready"].includes(item.status)
        );

      case "completed":
        return list.filter((item) => item.status === "completed");

      case "cancelled":
        return list.filter((item) =>
          ["cancelled", "rejected"].includes(item.status)
        );

      case "all":
      default:
        return list;
    }
  }, [transactions, activeFilter, viewMode, user]);

  const getRoleLabel = (item: Transaction) => {
    if (!user) return "";
    if (item.buyerId === user.uid && item.sellerId === user.uid) return "Buyer & Seller";
    if (item.buyerId === user.uid) return "Buying";
    if (item.sellerId === user.uid) return "Selling";
    return "";
  };

  const getStatusColor = (status: TransactionStatus) => {
    switch (status) {
      case "awaiting_seller_response":
      case "awaiting_buyer_response":
      case "awaiting_payment":
      case "payment_submitted":
        return Brand.color.warning;
      case "paid_secure":
      case "meetup_ready":
        return Brand.color.primary;
      case "completed":
        return Brand.color.success;
      case "cancelled":
      case "rejected":
        return Brand.color.error;
      default:
        return Brand.color.onSurfaceVariant;
    }
  };

  const getStatusText = (item: Transaction) => {
    switch (item.status) {
      case "awaiting_seller_response":
        return "Waiting for seller response";
      case "awaiting_buyer_response":
        return "Waiting for buyer response";
      case "awaiting_payment":
        return "Waiting for payment";
      case "payment_submitted":
        return "Payment submitted";
      case "paid_secure":
        return "Payment secured";
      case "meetup_ready":
        return "Meetup ready";
      case "completed":
        return "Completed";
      case "cancelled":
        return "Cancelled";
      case "rejected":
        return "Rejected";
      case "countered":
        return "Countered";
      default:
        return item.status;
    }
  };

  const getAmountText = (item: Transaction) => {
    const amount =
      item.acceptedAmount ?? item.currentAmount ?? item.listedPrice ?? 0;

    return `N$ ${Number(amount).toFixed(2)}`;
  };

  const getNextStepText = (item: Transaction) => {
    if (!user) return "";

    const isBuyer = item.buyerId === user.uid;
    const isSeller = item.sellerId === user.uid;

    if (isSeller && item.status === "awaiting_seller_response") {
      return "Review buyer offer";
    }

    if (isBuyer && item.status === "awaiting_buyer_response") {
      return "Respond to counter-offer";
    }

    if (isBuyer && item.status === "awaiting_payment") {
      return "Submit payment";
    }

    if (isSeller && item.status === "payment_submitted") {
      return "Confirm buyer payment";
    }

    if (isSeller && item.status === "paid_secure") {
      return "Prepare meetup";
    }

    if (isBuyer && item.status === "meetup_ready") {
      return "Complete meetup";
    }

    if (item.status === "completed") {
      return "Deal finished";
    }

    if (item.status === "cancelled" || item.status === "rejected") {
      return "No further action";
    }

    return "Open transaction";
  };

  if (!user) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Brand.color.surfaceContainerLow,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Text style={{ fontSize: 22, fontWeight: "800", color: Brand.color.onSurface }}>
          Transactions
        </Text>
        <Text
          style={{
            marginTop: 12,
            color: Brand.color.onSurfaceVariant,
            textAlign: "center",
            lineHeight: 22,
          }}
        >
          Please log in to view your buying and selling activity.
        </Text>
      </View>
    );
  }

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
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>
          Loading transactions...
        </Text>
      </View>
    );
  }

  if (user?.isAnonymous) {
    return (
      <View style={{ flex: 1, backgroundColor: Brand.color.background, padding: 22, justifyContent: "center" }}>
        <View style={{ backgroundColor: Brand.color.surfaceContainerLowest, padding: 22, borderRadius: 22, borderWidth: 1, borderColor: Brand.color.outlineVariant }}>
          <Text style={{ color: Brand.color.onSurface, fontSize: 24, fontWeight: "800" }}>Your transactions</Text>
          <Text style={{ color: Brand.color.onSurfaceVariant, marginTop: 10, lineHeight: 22 }}>
            Sign in or create an account to view offers, payments, meetups and your purchase history.
          </Text>
          <TouchableOpacity onPress={() => router.push("/auth/login")} style={{ backgroundColor: Brand.color.primary, padding: 16, borderRadius: 18, marginTop: 20, alignItems: "center" }}>
            <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Sign in or create account</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Brand.color.surfaceContainerLow }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={{ fontSize: 28, fontWeight: "800", color: Brand.color.onSurface }}>
        Transactions
      </Text>

      <Text
        style={{
          marginTop: 8,
          color: Brand.color.onSurfaceVariant,
          lineHeight: 21,
        }}
      >
        Track offers, payments, meetup progress, and completed deals.
      </Text>

      <View
        style={{
          flexDirection: "row",
          marginTop: 18,
          backgroundColor: Brand.color.outlineVariant,
          borderRadius: 16,
          padding: 4,
        }}
      >
        {(["all", "buying", "selling"] as const).map((mode) => {
          const active = viewMode === mode;

          return (
            <TouchableOpacity
              key={mode}
              onPress={() => setViewMode(mode)}
              style={{
                flex: 1,
                paddingVertical: 12,
                borderRadius: 12,
                backgroundColor: active ? Brand.color.onSurface : "transparent",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  color: active ? Brand.color.surfaceContainerLowest : Brand.color.onSurface,
                  fontWeight: "700",
                  textTransform: "capitalize",
                }}
              >
                {mode}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 4 }}
      >
        {FILTERS.map((filter) => {
          const active = activeFilter === filter.key;

          return (
            <TouchableOpacity
              key={filter.key}
              onPress={() => setActiveFilter(filter.key)}
              style={{
                marginRight: 10,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 20,
                backgroundColor: active ? Brand.color.primary : Brand.color.surfaceContainerLowest,
                borderWidth: 1,
                borderColor: active ? Brand.color.primary : Brand.color.outlineVariant,
              }}
            >
              <Text
                style={{
                  color: active ? Brand.color.surfaceContainerLowest : Brand.color.onSurface,
                  fontWeight: "700",
                }}
              >
                {filter.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View
        style={{
          marginTop: 18,
          backgroundColor: Brand.color.surfaceContainerLowest,
          borderRadius: 18,
          padding: 16,
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 13 }}>Showing</Text>
          <Text style={{ color: Brand.color.onSurface, fontSize: 20, fontWeight: "800" }}>
            {filteredTransactions.length}
          </Text>
        </View>

        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 13 }}>Need action</Text>
          <Text style={{ color: Brand.color.error, fontSize: 20, fontWeight: "800" }}>
            {filteredTransactions.filter(isActionNeeded).length}
          </Text>
        </View>
      </View>

      {filteredTransactions.length === 0 ? (
        <View
          style={{
            marginTop: 18,
            backgroundColor: Brand.color.surfaceContainerLowest,
            borderRadius: 18,
            padding: 24,
            borderWidth: 1,
            borderColor: Brand.color.outlineVariant,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: Brand.color.onSurface }}>
            No transactions found
          </Text>
          <Text
            style={{
              marginTop: 8,
              color: Brand.color.onSurfaceVariant,
              textAlign: "center",
              lineHeight: 22,
            }}
          >
            Your filtered transactions will appear here once deals start moving.
          </Text>
        </View>
      ) : (
        filteredTransactions.map((item) => {
          const needsAction = isActionNeeded(item);
          const statusColor = getStatusColor(item.status);

          return (
            <TouchableOpacity
              key={item.id}
              onPress={() =>
                router.push({
                  pathname: "/transaction/[id]",
                  params: { id: item.id },
                })
              }
              style={{
                marginTop: 16,
                backgroundColor: Brand.color.surfaceContainerLowest,
                borderRadius: 18,
                padding: 16,
                borderWidth: 1,
                borderColor: Brand.color.outlineVariant,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text
                    style={{
                      fontSize: 18,
                      fontWeight: "800",
                      color: Brand.color.onSurface,
                    }}
                    numberOfLines={1}
                  >
                    {item.productTitle}
                  </Text>

                  <Text
                    style={{
                      marginTop: 6,
                      color: Brand.color.onSurfaceVariant,
                      fontSize: 13,
                    }}
                  >
                    {getRoleLabel(item)} • {item.location || "-"}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor: needsAction ? Brand.color.errorContainer : Brand.color.surfaceContainer,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                  }}
                >
                  <Text
                    style={{
                      color: needsAction ? Brand.color.error : Brand.color.primary,
                      fontWeight: "700",
                      fontSize: 12,
                    }}
                  >
                    {needsAction ? "Action Needed" : "In Progress"}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  marginTop: 14,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View>
                  <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Amount</Text>
                  <Text
                    style={{
                      marginTop: 4,
                      color: Brand.color.success,
                      fontSize: 22,
                      fontWeight: "900",
                    }}
                  >
                    {getAmountText(item)}
                  </Text>
                </View>

                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Status</Text>
                  <Text
                    style={{
                      marginTop: 4,
                      color: statusColor,
                      fontSize: 14,
                      fontWeight: "800",
                    }}
                  >
                    {getStatusText(item)}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  marginTop: 14,
                  backgroundColor: Brand.color.surfaceContainerLow,
                  borderRadius: 14,
                  padding: 12,
                }}
              >
                <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Next step</Text>
                <Text
                  style={{
                    marginTop: 4,
                    color: Brand.color.onSurface,
                    fontWeight: "700",
                    fontSize: 14,
                  }}
                >
                  {getNextStepText(item)}
                </Text>
              </View>

              <View
                style={{
                  marginTop: 14,
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                <View>
                  <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Payment</Text>
                  <Text
                    style={{
                      marginTop: 4,
                      color: Brand.color.onSurface,
                      fontWeight: "700",
                    }}
                  >
                    {item.paymentStatus}
                  </Text>
                </View>

                <View>
                  <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Escrow</Text>
                  <Text
                    style={{
                      marginTop: 4,
                      color: Brand.color.onSurface,
                      fontWeight: "700",
                      textAlign: "center",
                    }}
                  >
                    {item.escrowStatus}
                  </Text>
                </View>

                <View>
                  <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Meetup</Text>
                  <Text
                    style={{
                      marginTop: 4,
                      color: Brand.color.onSurface,
                      fontWeight: "700",
                      textAlign: "right",
                    }}
                  >
                    {item.meetupStatus}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: "/transaction/[id]",
                    params: { id: item.id },
                  })
                }
                style={{
                  marginTop: 16,
                  height: 48,
                  borderRadius: 14,
                  backgroundColor: Brand.color.onSurface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: Brand.color.surfaceContainerLowest, fontWeight: "800", fontSize: 15 }}>
                  Open Transaction
                </Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}