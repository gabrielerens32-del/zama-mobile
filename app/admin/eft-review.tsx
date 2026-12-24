import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Brand } from "../../constants/brand";
import { auth, db } from "../../lib/firebase";
import { runTransactionAction } from "../../lib/transactionActions";

type PendingEftTransaction = {
  id: string;
  productTitle: string;
  buyerPhone: string;
  sellerPhone: string;
  currentAmount: number;
  acceptedAmount: number | null;
  paymentReference: string | null;
  devPaymentNote: string | null;
};

type RefundTransaction = {
  id: string;
  productTitle: string;
  buyerPhone: string;
  sellerPhone: string;
  amount: number;
  paymentReference: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
};

type OpenPaidDeal = {
  id: string;
  productTitle: string;
  amount: number;
  status: string;
  paymentMethod: string;
  buyerPhone: string;
  sellerPhone: string;
  idleDays: number | null;
};

export default function AdminEftReviewScreen() {
  const router = useRouter();

  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [transactions, setTransactions] = useState<PendingEftTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [refunds, setRefunds] = useState<RefundTransaction[]>([]);
  const [openDeals, setOpenDeals] = useState<OpenPaidDeal[]>([]);

  useEffect(() => {
    const checkAdmin = async () => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        setCheckingAccess(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", uid));
        setIsAdmin(!!snap.exists() && snap.data().isAdmin === true);
      } finally {
        setCheckingAccess(false);
      }
    };

    checkAdmin();
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "transactions"),
      where("status", "==", "payment_submitted"),
      where("paymentMethod", "==", "eft")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((docItem) => {
          const data = docItem.data();
          return {
            id: docItem.id,
            productTitle: data.productTitle,
            buyerPhone: data.buyerPhone,
            sellerPhone: data.sellerPhone,
            currentAmount: data.currentAmount,
            acceptedAmount: data.acceptedAmount,
            paymentReference: data.paymentReference || null,
            devPaymentNote: data.devPaymentNote || null,
          };
        });
        setTransactions(list);
        setLoading(false);
      },
      () => setLoading(false)
    );

    return unsubscribe;
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;

    const q = query(
      collection(db, "transactions"),
      where("status", "==", "refund_pending"),
      where("paymentMethod", "==", "eft")
    );

    return onSnapshot(
      q,
      (snapshot) => {
        setRefunds(
          snapshot.docs.map((docItem) => {
            const data = docItem.data();
            return {
              id: docItem.id,
              productTitle: data.productTitle,
              buyerPhone: data.buyerPhone,
              sellerPhone: data.sellerPhone,
              amount: Number(data.acceptedAmount ?? data.currentAmount ?? 0),
              paymentReference: data.paymentReference || null,
              cancelReason: data.cancelReason || null,
              cancelledBy: data.cancelledBy || null,
            };
          })
        );
      },
      () => setRefunds([])
    );
  }, [isAdmin]);

  // Paid deals still in progress. A deal that has sat idle for days is probably
  // stuck, and while it is open it keeps the listing reserved.
  useEffect(() => {
    if (!isAdmin) return;

    const q = query(
      collection(db, "transactions"),
      where("status", "in", ["paid_secure", "meetup_ready"])
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const now = Date.now();
        const deals = snapshot.docs.map((docItem) => {
          const data = docItem.data();
          const updatedMs =
            typeof data.updatedAt?.toMillis === "function" ? data.updatedAt.toMillis() : null;
          return {
            id: docItem.id,
            productTitle: data.productTitle,
            amount: Number(data.acceptedAmount ?? data.currentAmount ?? 0),
            status: data.status,
            paymentMethod: data.paymentMethod,
            buyerPhone: data.buyerPhone,
            sellerPhone: data.sellerPhone,
            idleDays: updatedMs === null ? null : Math.floor((now - updatedMs) / 86400000),
          } as OpenPaidDeal;
        });
        // Longest idle first, so the most likely stuck deals are at the top.
        deals.sort((a, b) => (b.idleDays ?? -1) - (a.idleDays ?? -1));
        setOpenDeals(deals);
      },
      () => setOpenDeals([])
    );
  }, [isAdmin]);

  const handleAdminCancel = (deal: OpenPaidDeal) => {
    const isEft = deal.paymentMethod === "eft";
    Alert.alert(
      "Cancel this paid deal?",
      isEft
        ? "The listing will be released and the deal will move to refund pending. You will then need to return the buyer's money."
        : "The listing will be released. This was a cash deal, so there is nothing to refund.",
      [
        { text: "Keep deal", style: "cancel" },
        {
          text: "Cancel deal",
          style: "destructive",
          onPress: async () => {
            try {
              setProcessingId(deal.id);
              await runTransactionAction("cancelPaidTransaction", deal.id, {
                reason: "Cancelled by Zama administrator",
              });
            } catch (error: any) {
              Alert.alert("Error", error.message || "Could not cancel this deal.");
            } finally {
              setProcessingId(null);
            }
          },
        },
      ]
    );
  };

  const handleRefund = (transactionId: string) => {
    Alert.alert(
      "Mark as refunded?",
      "Only confirm after you have returned the money to the buyer's bank account.",
      [
        { text: "Not yet", style: "cancel" },
        {
          text: "Mark refunded",
          onPress: async () => {
            try {
              setProcessingId(transactionId);
              await runTransactionAction("approveRefund", transactionId);
            } catch (error: any) {
              Alert.alert("Error", error.message || "Could not record this refund.");
            } finally {
              setProcessingId(null);
            }
          },
        },
      ]
    );
  };

  const handleApprove = async (transactionId: string) => {
    try {
      setProcessingId(transactionId);
      await runTransactionAction("approveEft", transactionId);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Could not approve this payment.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (transactionId: string) => {
    try {
      setProcessingId(transactionId);
      await runTransactionAction("rejectEft", transactionId);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Could not reject this payment.");
    } finally {
      setProcessingId(null);
    }
  };

  if (checkingAccess) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Brand.color.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color={Brand.color.primary} />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Brand.color.background,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Ionicons name="lock-closed-outline" size={40} color={Brand.color.outline} />
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant, textAlign: "center" }}>
          You don't have access to this page.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: 55,
          paddingHorizontal: Brand.spacing.containerMargin,
          paddingBottom: 14,
          backgroundColor: Brand.color.surfaceContainerLowest,
        }}
      >
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={22} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 18, fontWeight: "700", color: Brand.color.onSurface }}>
          EFT Payments — Pending Review
        </Text>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={Brand.color.primary} />
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 40 }}
          ListHeaderComponent={
            refunds.length > 0 || openDeals.length > 0 ? (
              <View style={{ marginBottom: 8 }}>
                {refunds.length > 0 ? (
                  <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginBottom: 10 }}>
                    Refunds waiting ({refunds.length})
                  </Text>
                ) : null}
                {refunds.map((refund) => {
                  const busy = processingId === refund.id;
                  return (
                    <View
                      key={refund.id}
                      style={{
                        backgroundColor: Brand.color.surfaceContainerLowest,
                        borderRadius: Brand.radius.xxl,
                        padding: 16,
                        marginBottom: 14,
                        borderWidth: 1,
                        borderColor: Brand.color.error,
                      }}
                    >
                      <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>
                        {refund.productTitle}
                      </Text>
                      <Text style={{ marginTop: 8, fontWeight: "900", fontSize: 20, color: Brand.color.primary }}>
                        Refund N$ {refund.amount.toFixed(2)}
                      </Text>
                      <Text style={{ marginTop: 6, color: Brand.color.onSurfaceVariant }}>
                        Reference: {refund.paymentReference || "-"}
                      </Text>
                      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
                        Buyer: {refund.buyerPhone}
                      </Text>
                      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
                        Cancelled by: {refund.cancelledBy || "-"}
                      </Text>
                      {refund.cancelReason ? (
                        <Text style={{ marginTop: 6, color: Brand.color.onSurfaceVariant, fontStyle: "italic" }}>
                          "{refund.cancelReason}"
                        </Text>
                      ) : null}
                      <TouchableOpacity
                        onPress={() => handleRefund(refund.id)}
                        disabled={busy}
                        style={{
                          marginTop: 14,
                          height: 46,
                          borderRadius: Brand.radius.full,
                          backgroundColor: Brand.color.primary,
                          alignItems: "center",
                          justifyContent: "center",
                          opacity: busy ? 0.6 : 1,
                        }}
                      >
                        {busy ? (
                          <ActivityIndicator color={Brand.color.onPrimary} />
                        ) : (
                          <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Mark refunded</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
                {openDeals.length > 0 ? (
                  <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginTop: 6, marginBottom: 10 }}>
                    Open paid deals ({openDeals.length})
                  </Text>
                ) : null}
                {openDeals.map((deal) => {
                  const busy = processingId === deal.id;
                  const stale = deal.idleDays !== null && deal.idleDays >= 3;
                  return (
                    <View
                      key={deal.id}
                      style={{
                        backgroundColor: Brand.color.surfaceContainerLowest,
                        borderRadius: Brand.radius.xxl,
                        padding: 16,
                        marginBottom: 14,
                        borderWidth: stale ? 1 : 0,
                        borderColor: Brand.color.error,
                      }}
                    >
                      <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>
                        {deal.productTitle}
                      </Text>
                      <Text style={{ marginTop: 6, fontWeight: "900", fontSize: 18, color: Brand.color.primary }}>
                        N$ {deal.amount.toFixed(2)} ({deal.paymentMethod === "eft" ? "EFT" : "Cash"})
                      </Text>
                      <Text style={{ marginTop: 6, color: Brand.color.onSurfaceVariant }}>
                        {deal.status === "meetup_ready" ? "Meetup code generated" : "Payment secured"}
                        {deal.idleDays !== null
                          ? ` · no activity for ${deal.idleDays} day${deal.idleDays === 1 ? "" : "s"}`
                          : ""}
                      </Text>
                      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
                        Buyer: {deal.buyerPhone}
                      </Text>
                      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
                        Seller: {deal.sellerPhone}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleAdminCancel(deal)}
                        disabled={busy}
                        style={{
                          marginTop: 14,
                          height: 46,
                          borderRadius: Brand.radius.full,
                          borderWidth: 1,
                          borderColor: Brand.color.error,
                          alignItems: "center",
                          justifyContent: "center",
                          opacity: busy ? 0.6 : 1,
                        }}
                      >
                        {busy ? (
                          <ActivityIndicator color={Brand.color.error} />
                        ) : (
                          <Text style={{ color: Brand.color.error, fontWeight: "700" }}>Cancel deal</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
                <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginTop: 6, marginBottom: 10 }}>
                  EFT payments to review
                </Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={{ alignItems: "center", paddingTop: 60 }}>
              <Ionicons name="checkmark-done-circle-outline" size={40} color={Brand.color.outline} />
              <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>
                Nothing waiting on review.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const amount = item.acceptedAmount ?? item.currentAmount;
            const busy = processingId === item.id;

            return (
              <View
                style={{
                  backgroundColor: Brand.color.surfaceContainerLowest,
                  borderRadius: Brand.radius.xxl,
                  padding: 16,
                  marginBottom: 14,
                  shadowColor: Brand.color.onSurface,
                  shadowOpacity: 0.05,
                  shadowRadius: 8,
                }}
              >
                <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>
                  {item.productTitle}
                </Text>

                <Text style={{ marginTop: 8, fontWeight: "900", fontSize: 20, color: Brand.color.primary }}>
                  N$ {Number(amount).toFixed(2)}
                </Text>

                <Text style={{ marginTop: 6, color: Brand.color.onSurfaceVariant }}>
                  Reference: {item.paymentReference || "-"}
                </Text>
                <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
                  Buyer: {item.buyerPhone}
                </Text>
                <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
                  Seller: {item.sellerPhone}
                </Text>
                {item.devPaymentNote ? (
                  <Text style={{ marginTop: 6, color: Brand.color.onSurfaceVariant, fontStyle: "italic" }}>
                    "{item.devPaymentNote}"
                  </Text>
                ) : null}

                <Text style={{ marginTop: 10, fontSize: 12, color: Brand.color.outline }}>
                  Check WhatsApp for the buyer's proof-of-payment screenshot
                  matching this reference before approving.
                </Text>

                <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                  <TouchableOpacity
                    onPress={() => handleReject(item.id)}
                    disabled={busy}
                    style={{
                      flex: 1,
                      height: 46,
                      borderRadius: Brand.radius.full,
                      borderWidth: 1,
                      borderColor: Brand.color.error,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ color: Brand.color.error, fontWeight: "700" }}>Reject</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleApprove(item.id)}
                    disabled={busy}
                    style={{
                      flex: 1,
                      height: 46,
                      borderRadius: Brand.radius.full,
                      backgroundColor: Brand.color.primary,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    {busy ? (
                      <ActivityIndicator color={Brand.color.onPrimary} />
                    ) : (
                      <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Approve</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}