import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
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

export default function AdminEftReviewScreen() {
  const router = useRouter();

  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [transactions, setTransactions] = useState<PendingEftTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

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

  const handleApprove = async (transactionId: string) => {
    try {
      setProcessingId(transactionId);
      await updateDoc(doc(db, "transactions", transactionId), {
        status: "paid_secure",
        paymentStatus: "paid",
        escrowStatus: "held",
        lastActionBy: "admin",
        updatedAt: serverTimestamp(),
      });
    } catch (error: any) {
      Alert.alert("Error", error.message || "Could not approve this payment.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (transactionId: string) => {
    try {
      setProcessingId(transactionId);
      await updateDoc(doc(db, "transactions", transactionId), {
        status: "awaiting_payment",
        paymentStatus: "failed",
        escrowStatus: "not_funded",
        lastActionBy: "admin",
        updatedAt: serverTimestamp(),
      });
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
                  shadowColor: "#000",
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