import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ZAMA_BANK_ACCOUNTS,
  ZAMA_PAYMENTS_WHATSAPP_NUMBER,
} from "../../constants/paymentDetails";
import MeetupQrCode from "../../components/MeetupQrCode";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";
import { fetchMeetupCredentials, runTransactionAction } from "../../lib/transactionActions";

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

  paymentMethod?: "cash" | "eft" | null;
  deliveryMethod?: "pickup" | "delivery" | null;

  canCounter: boolean;
  canBuyerRespondToCounter: boolean;

  paymentProvider?: "cash" | "eft" | null;
  paymentReference?: string | null;
  paymentSubmittedAt?: any;
  devPaymentNote?: string | null;

  qrExpiresAt?: number | null;
};

const MIN_COUNTER_PERCENT = 0.5;

function generatePaymentReference(transactionId: string): string {
  return `ZAMA-${transactionId.slice(-6).toUpperCase()}`;
}

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [meetupLoading, setMeetupLoading] = useState(false);

  const [counterAmount, setCounterAmount] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [manualQrValue, setManualQrValue] = useState("");
  const [meetupCredentials, setMeetupCredentials] = useState<{ qrCodeValue: string; meetupPin: string; qrExpiresAt: number } | null>(null);
  const [meetupCredentialsUnavailable, setMeetupCredentialsUnavailable] = useState(false);

  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<"cash" | "eft" | null>(null);
  const [selectedDeliveryMethod, setSelectedDeliveryMethod] =
    useState<"pickup" | "delivery" | null>(null);
  const [whatsappOpened, setWhatsappOpened] = useState(false);

  useEffect(() => {
    if (!id) return;

    const ref = doc(db, "transactions", String(id));
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setTransaction({
            id: snap.id,
            ...(snap.data() as Omit<Transaction, "id">),
          });
        } else {
          setTransaction(null);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [id]);

  const isSeller = !!user && !!transaction && user.uid === transaction.sellerId;
  const isBuyer = !!user && !!transaction && user.uid === transaction.buyerId;

  useEffect(() => {
    let active = true;

    if (!transaction || !isBuyer || transaction.status !== "meetup_ready") {
      setMeetupCredentials(null);
      setMeetupCredentialsUnavailable(false);
      return () => {
        active = false;
      };
    }

    setMeetupCredentialsUnavailable(false);
    fetchMeetupCredentials(transaction.id)
      .then((credentials) => {
        if (active) setMeetupCredentials(credentials);
      })
      .catch(() => {
        if (active) {
          setMeetupCredentials(null);
          setMeetupCredentialsUnavailable(true);
        }
      });

    return () => {
      active = false;
    };
  }, [transaction?.id, transaction?.status, isBuyer]);

  const statusLabel = useMemo(() => {
    switch (transaction?.status) {
      case "awaiting_seller_response":
        return "Waiting for seller response";
      case "countered":
      case "awaiting_buyer_response":
        return "Counter-offer sent";
      case "awaiting_payment":
        return "Agreed — waiting for payment";
      case "payment_submitted":
        return "Payment submitted — awaiting confirmation";
      case "paid_secure":
        return "Payment secured";
      case "meetup_ready":
        return "Ready for meetup";
      case "completed":
        return "Completed";
      case "cancelled":
        return "Cancelled";
      case "rejected":
        return "Rejected";
      case "refund_pending":
        return "Cancelled — refund pending";
      case "refunded":
        return "Refunded";
      default:
        return "Loading";
    }
  }, [transaction?.status]);

  const getMinimumCounter = () => {
    if (!transaction) return 0;
    return Number(transaction.listedPrice) * MIN_COUNTER_PERCENT;
  };

  const amountDue =
    transaction?.acceptedAmount ??
    transaction?.currentAmount ??
    transaction?.listedPrice ??
    0;

  const paymentReference = transaction
    ? generatePaymentReference(transaction.id)
    : "";

  const runAction = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!transaction) return;
    await runTransactionAction(action, transaction.id, extra);
  };

  const handleAcceptOffer = async () => {
    if (!transaction || !isSeller) return;

    try {
      setActionLoading(true);

      await runAction("acceptOffer");

      Alert.alert("Offer accepted", "The deal is now waiting for buyer payment.");
    } catch {
      Alert.alert("Error", "Could not accept the offer.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectOffer = async () => {
    if (!transaction || !isSeller) return;

    try {
      setActionLoading(true);

      await runAction("rejectOffer");

      Alert.alert("Offer rejected", "The buyer's offer was rejected.");
    } catch {
      Alert.alert("Error", "Could not reject the offer.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCounterOffer = async () => {
    if (!transaction || !isSeller) return;

    const parsed = Number(counterAmount);

    if (!counterAmount.trim() || Number.isNaN(parsed)) {
      Alert.alert("Invalid amount", "Enter a valid counter-offer amount.");
      return;
    }

    if (parsed <= 0) {
      Alert.alert("Invalid amount", "Counter-offer must be greater than zero.");
      return;
    }

    if (parsed > Number(transaction.listedPrice)) {
      Alert.alert("Invalid amount", "Counter-offer cannot be above the listed price.");
      return;
    }

    if (parsed < getMinimumCounter()) {
      Alert.alert(
        "Counter too low",
        `Lowest allowed counter for now is N$ ${getMinimumCounter().toFixed(2)}`
      );
      return;
    }

    try {
      setActionLoading(true);

      await runAction("counterOffer", { amount: parsed });

      setCounterAmount("");
      Alert.alert("Counter-offer sent", "The buyer can now accept or reject it.");
    } catch {
      Alert.alert("Error", "Could not send counter-offer.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBuyerAcceptCounter = async () => {
    if (!transaction || !isBuyer) return;

    try {
      setActionLoading(true);

      await runAction("acceptCounter");

      Alert.alert("Counter accepted", "The deal is now waiting for payment.");
    } catch {
      Alert.alert("Error", "Could not accept counter-offer.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBuyerRejectCounter = async () => {
    if (!transaction || !isBuyer) return;

    try {
      setActionLoading(true);

      await runAction("rejectCounter");

      Alert.alert("Counter rejected", "This negotiation has been cancelled.");
    } catch {
      Alert.alert("Error", "Could not reject counter-offer.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelBuyNow = async () => {
    if (!transaction || !isBuyer) return;

    try {
      setActionLoading(true);

      await runAction("cancelBuyNow");

      Alert.alert("Cancelled", "This purchase request has been cancelled.");
    } catch {
      Alert.alert("Error", "Could not cancel this request.");
    } finally {
      setActionLoading(false);
    }
  };

  const openWhatsAppProof = async () => {
    if (!transaction) return;

    const message = encodeURIComponent(
      `Hi Zama, I've made an EFT payment.\n\n` +
        `Reference: ${paymentReference}\n` +
        `Product: ${transaction.productTitle}\n` +
        `Amount: N$ ${Number(amountDue).toFixed(2)}\n\n` +
        `Attaching my proof of payment below.`
    );

    const url = `https://wa.me/${ZAMA_PAYMENTS_WHATSAPP_NUMBER}?text=${message}`;

    try {
      await Linking.openURL(url);
      setWhatsappOpened(true);
    } catch {
      Alert.alert(
        "Could not open WhatsApp",
        "Please make sure WhatsApp is installed on this device."
      );
    }
  };

  const handleSubmitPayment = async () => {
    if (!transaction || !isBuyer) return;

    if (transaction.status !== "awaiting_payment") {
      Alert.alert("Not ready", "This transaction is not ready for payment yet.");
      return;
    }

    if (!selectedPaymentMethod) {
      Alert.alert("Choose a payment method", "Select Cash or EFT to continue.");
      return;
    }

    if (!selectedDeliveryMethod) {
      Alert.alert("Choose a delivery method", "Select Pickup or Delivery to continue.");
      return;
    }

    if (selectedDeliveryMethod === "delivery") {
      Alert.alert(
        "Delivery coming soon",
        "Courier delivery isn't available yet — please choose In-Person Pickup for now."
      );
      return;
    }

    if (selectedPaymentMethod === "eft" && !whatsappOpened) {
      Alert.alert(
        "Send proof of payment first",
        "Please tap \"Send Proof of Payment via WhatsApp\" before confirming."
      );
      return;
    }

    try {
      setPaymentLoading(true);

      if (selectedPaymentMethod === "cash") {
        await runAction("submitPayment", {
          paymentMethod: selectedPaymentMethod,
          deliveryMethod: "pickup",
          paymentNote: paymentNote.trim(),
        });

        Alert.alert(
          "Confirmed",
          "Seller can now confirm the cash payment once you meet up."
        );
      } else {
        await runAction("submitPayment", {
          paymentMethod: "eft",
          deliveryMethod: "pickup",
          paymentNote: paymentNote.trim(),
        });

        Alert.alert(
          "Submitted",
          "Zama will confirm your EFT payment once it's verified against our bank account. This usually happens during business hours."
        );
      }

      setPaymentNote("");
    } catch {
      Alert.alert("Error", "Could not submit payment confirmation.");
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleSellerConfirmCashPayment = async () => {
    if (!transaction || !isSeller) return;

    if (transaction.status !== "payment_submitted" || transaction.paymentMethod !== "cash") {
      Alert.alert("Not ready", "There is no cash payment awaiting your confirmation.");
      return;
    }

    try {
      setPaymentLoading(true);

      await runAction("confirmCashPayment");

      Alert.alert("Payment confirmed", "This deal is now payment secured.");
    } catch {
      Alert.alert("Error", "Could not confirm payment.");
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleSellerRejectCashPayment = async () => {
    if (!transaction || !isSeller) return;

    if (transaction.status !== "payment_submitted" || transaction.paymentMethod !== "cash") {
      Alert.alert("Not ready", "There is no cash payment to review.");
      return;
    }

    try {
      setPaymentLoading(true);

      await runAction("rejectCashPayment");

      Alert.alert("Payment rejected", "Buyer must submit payment again.");
    } catch {
      Alert.alert("Error", "Could not reject payment.");
    } finally {
      setPaymentLoading(false);
    }
  };

  const handlePrepareMeetup = async () => {
    if (!transaction || !isBuyer) return;

    const expiredMeetup =
      transaction.status === "meetup_ready" &&
      (meetupCredentialsUnavailable ||
        !transaction.qrExpiresAt ||
        Date.now() > transaction.qrExpiresAt);

    if (transaction.status !== "paid_secure" && !expiredMeetup) {
      Alert.alert("Not ready", "Payment must be secured before meetup can be prepared.");
      return;
    }

    try {
      setMeetupLoading(true);

      const credentials = await runTransactionAction("prepareMeetup", transaction.id);
      if (!credentials.qrCodeValue || !credentials.meetupPin || !credentials.qrExpiresAt) {
        throw new Error("Meetup credentials were not returned.");
      }
      setMeetupCredentials({
        qrCodeValue: credentials.qrCodeValue,
        meetupPin: credentials.meetupPin,
        qrExpiresAt: credentials.qrExpiresAt,
      });

      Alert.alert("Meetup ready", `PIN: ${credentials.meetupPin}`);
    } catch {
      Alert.alert("Error", "Could not prepare meetup.");
    } finally {
      setMeetupLoading(false);
    }
  };

  const canCancelPaid =
    (isBuyer || isSeller) &&
    (transaction?.status === "paid_secure" || transaction?.status === "meetup_ready");

  const handleCancelPaid = () => {
    if (!transaction || !canCancelPaid) return;

    const isCash = transaction.paymentMethod === "cash";
    Alert.alert(
      "Cancel this purchase?",
      isCash
        ? "The deal will be cancelled and the listing will become available again."
        : "The deal will be cancelled. Zama will review and return the buyer's payment.",
      [
        { text: "Keep deal", style: "cancel" },
        {
          text: "Cancel purchase",
          style: "destructive",
          onPress: async () => {
            try {
              setActionLoading(true);
              await runAction("cancelPaidTransaction");
              Alert.alert(
                isCash ? "Purchase cancelled" : "Refund requested",
                isCash
                  ? "The deal has been cancelled."
                  : "Zama will review the refund and contact you."
              );
            } catch (error: any) {
              Alert.alert("Error", error?.message || "Could not cancel this purchase.");
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleCompleteMeetupManually = async () => {
    if (!transaction || !isSeller) return;

    if (!manualQrValue.trim()) {
      Alert.alert("Missing code", "Enter the buyer's PIN or QR value.");
      return;
    }

    if (transaction.status !== "meetup_ready") {
      Alert.alert("Not ready", "Meetup has not been prepared yet.");
      return;
    }

    try {
      setMeetupLoading(true);

      const code = manualQrValue.trim();
      await runAction(
        "completeMeetup",
        code.startsWith("ZAMAQR-") ? { qrValue: code } : { pin: code }
      );

      setManualQrValue("");
      Alert.alert("Success", "Transaction completed successfully.");
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Could not complete meetup.");
    } finally {
      setMeetupLoading(false);
    }
  };

  const handleOpenScanner = () => {
    if (!transaction) return;

    router.push({
      pathname: "/scanner/[id]",
      params: { id: transaction.id },
    });
  };

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#f8fafc",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!transaction) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#f8fafc",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <Text style={{ color: "#64748b" }}>Transaction not found.</Text>
      </View>
    );
  }

  const sellerCanRespond =
    isSeller &&
    transaction.status === "awaiting_seller_response" &&
    transaction.mode === "offer";

  const buyerCanRespondToCounter =
    isBuyer &&
    transaction.status === "awaiting_buyer_response" &&
    transaction.canBuyerRespondToCounter;

  const buyerCanCancelBuyNow =
    isBuyer &&
    transaction.mode === "buy_now" &&
    transaction.status === "awaiting_payment";

  const buyerCanSubmitPayment =
    isBuyer &&
    transaction.status === "awaiting_payment" &&
    transaction.paymentStatus !== "paid";

  const sellerCanReviewCashPayment =
    isSeller &&
    transaction.status === "payment_submitted" &&
    transaction.paymentStatus === "submitted" &&
    transaction.paymentMethod === "cash";

  const waitingOnAdminEftReview =
    transaction.status === "payment_submitted" &&
    transaction.paymentStatus === "submitted" &&
    transaction.paymentMethod === "eft";

  const buyerCanPrepareMeetup =
    isBuyer &&
    transaction.paymentStatus === "paid" &&
    (transaction.escrowStatus === "held" ||
      (transaction.paymentMethod === "cash" &&
        transaction.escrowStatus === "not_applicable")) &&
    (transaction.status === "paid_secure" ||
      (transaction.status === "meetup_ready" &&
        (meetupCredentialsUnavailable ||
          !transaction.qrExpiresAt ||
          Date.now() > transaction.qrExpiresAt)));

  const meetupPrepared =
    transaction.status === "meetup_ready" &&
    transaction.meetupStatus === "ready";

  const sellerCanCompleteMeetup = isSeller && meetupPrepared;

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 18,
        paddingBottom: 40,
        backgroundColor: "#f8fafc",
      }}
    >
      <View
        style={{
          backgroundColor: "#0f172a",
          borderRadius: 20,
          padding: 20,
        }}
      >
        <Text style={{ color: "#cbd5e1", fontSize: 13 }}>Transaction Status</Text>
        <Text
          style={{
            color: "#fff",
            fontSize: 28,
            fontWeight: "800",
            marginTop: 8,
          }}
        >
          {statusLabel}
        </Text>
        <Text style={{ color: "#94a3b8", marginTop: 10, lineHeight: 20 }}>
          Pay by Cash on pickup, or by EFT with proof sent via WhatsApp —
          both are real, working options today.
        </Text>
      </View>

      <View
        style={{
          marginTop: 18,
          backgroundColor: "#fff",
          borderRadius: 18,
          padding: 16,
          borderWidth: 1,
          borderColor: "#e5e7eb",
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
          Product
        </Text>
        <Text style={{ marginTop: 12, color: "#0f172a", fontSize: 16 }}>
          {transaction.productTitle}
        </Text>
        <Text style={{ marginTop: 8, color: "#64748b" }}>
          {transaction.location || "-"}
        </Text>
      </View>

      <View
        style={{
          marginTop: 18,
          backgroundColor: "#fff",
          borderRadius: 18,
          padding: 16,
          borderWidth: 1,
          borderColor: "#e5e7eb",
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
          Deal Amounts
        </Text>

        <Text style={{ marginTop: 12, color: "#64748b" }}>
          Listed Price:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            N$ {Number(transaction.listedPrice).toFixed(2)}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Buyer Offer:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.buyerOfferAmount !== null
              ? `N$ ${Number(transaction.buyerOfferAmount).toFixed(2)}`
              : "-"}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Counter Offer:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.counterOfferAmount !== null
              ? `N$ ${Number(transaction.counterOfferAmount).toFixed(2)}`
              : "-"}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Accepted Amount:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.acceptedAmount !== null
              ? `N$ ${Number(transaction.acceptedAmount).toFixed(2)}`
              : "-"}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Current Amount:{" "}
          <Text style={{ color: "#2563eb", fontWeight: "800" }}>
            N$ {Number(transaction.currentAmount).toFixed(2)}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Amount Due:{" "}
          <Text style={{ color: "#16a34a", fontWeight: "800" }}>
            N$ {Number(amountDue).toFixed(2)}
          </Text>
        </Text>
      </View>

      <View
        style={{
          marginTop: 18,
          backgroundColor: "#fff",
          borderRadius: 18,
          padding: 16,
          borderWidth: 1,
          borderColor: "#e5e7eb",
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
          Secure Flow
        </Text>

        <Text style={{ marginTop: 12, color: "#64748b" }}>
          Payment:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.paymentStatus}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Escrow:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.escrowStatus === "not_applicable"
              ? "n/a (cash)"
              : transaction.escrowStatus}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Meetup:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.meetupStatus}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Payment Method:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.paymentMethod || "-"}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Delivery Method:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.deliveryMethod || "-"}
          </Text>
        </Text>

        <Text style={{ marginTop: 8, color: "#64748b" }}>
          Reference:{" "}
          <Text style={{ color: "#0f172a", fontWeight: "700" }}>
            {transaction.paymentReference || "-"}
          </Text>
        </Text>

        {transaction.devPaymentNote ? (
          <Text style={{ marginTop: 8, color: "#64748b" }}>
            Note:{" "}
            <Text style={{ color: "#0f172a", fontWeight: "700" }}>
              {transaction.devPaymentNote}
            </Text>
          </Text>
        ) : null}
      </View>

      {sellerCanRespond && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Seller Actions
          </Text>

          <TouchableOpacity
            onPress={handleAcceptOffer}
            disabled={actionLoading}
            style={{
              marginTop: 16,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#16a34a",
              alignItems: "center",
              justifyContent: "center",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Accept Offer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleRejectOffer}
            disabled={actionLoading}
            style={{
              marginTop: 12,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#dc2626",
              alignItems: "center",
              justifyContent: "center",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Reject Offer
            </Text>
          </TouchableOpacity>

          <Text style={{ marginTop: 18, color: "#0f172a", fontWeight: "700" }}>
            Or send a counter-offer
          </Text>

          <TextInput
            value={counterAmount}
            onChangeText={setCounterAmount}
            placeholder="Enter counter-offer in N$"
            keyboardType="numeric"
            style={{
              marginTop: 12,
              borderWidth: 1,
              borderColor: "#cbd5e1",
              borderRadius: 14,
              paddingHorizontal: 14,
              height: 52,
              color: "#0f172a",
              backgroundColor: "#fff",
            }}
          />

          <Text style={{ marginTop: 8, color: "#94a3b8", fontSize: 12 }}>
            Lowest allowed counter for now: N$ {getMinimumCounter().toFixed(2)}
          </Text>

          <TouchableOpacity
            onPress={handleCounterOffer}
            disabled={actionLoading}
            style={{
              marginTop: 14,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#2563eb",
              alignItems: "center",
              justifyContent: "center",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Send Counter-Offer
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {buyerCanRespondToCounter && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Buyer Actions
          </Text>

          <TouchableOpacity
            onPress={handleBuyerAcceptCounter}
            disabled={actionLoading}
            style={{
              marginTop: 16,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#16a34a",
              alignItems: "center",
              justifyContent: "center",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Accept Counter-Offer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleBuyerRejectCounter}
            disabled={actionLoading}
            style={{
              marginTop: 12,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#dc2626",
              alignItems: "center",
              justifyContent: "center",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Reject Counter-Offer
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {buyerCanSubmitPayment && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Choose Payment Method
          </Text>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity
              onPress={() => setSelectedPaymentMethod("cash")}
              style={{
                flex: 1,
                height: 56,
                borderRadius: 14,
                borderWidth: 2,
                borderColor:
                  selectedPaymentMethod === "cash" ? "#0f172a" : "#e5e7eb",
                backgroundColor:
                  selectedPaymentMethod === "cash" ? "#0f172a" : "#fff",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontWeight: "700",
                  color: selectedPaymentMethod === "cash" ? "#fff" : "#0f172a",
                }}
              >
                Cash
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setSelectedPaymentMethod("eft")}
              style={{
                flex: 1,
                height: 56,
                borderRadius: 14,
                borderWidth: 2,
                borderColor:
                  selectedPaymentMethod === "eft" ? "#0f172a" : "#e5e7eb",
                backgroundColor:
                  selectedPaymentMethod === "eft" ? "#0f172a" : "#fff",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontWeight: "700",
                  color: selectedPaymentMethod === "eft" ? "#fff" : "#0f172a",
                }}
              >
                EFT (Bank Transfer)
              </Text>
            </TouchableOpacity>
          </View>

          {selectedPaymentMethod === "eft" && (
            <View
              style={{
                marginTop: 16,
                backgroundColor: "#f8fafc",
                borderRadius: 14,
                padding: 14,
              }}
            >
              <Text style={{ fontWeight: "700", color: "#0f172a", marginBottom: 8 }}>
                Pay N$ {Number(amountDue).toFixed(2)} to one of these accounts:
              </Text>

              {ZAMA_BANK_ACCOUNTS.map((account) => (
                <View
                  key={account.bankName}
                  style={{
                    backgroundColor: "#fff",
                    borderRadius: 12,
                    padding: 12,
                    marginBottom: 10,
                    borderWidth: 1,
                    borderColor: "#e5e7eb",
                  }}
                >
                  <Text style={{ fontWeight: "800", color: "#0f172a" }}>
                    {account.bankName}
                  </Text>
                  <Text style={{ marginTop: 4, color: "#64748b" }}>
                    Account Holder: {account.accountHolder}
                  </Text>
                  <Text style={{ marginTop: 2, color: "#64748b" }}>
                    Account Number: {account.accountNumber}
                  </Text>
                  <Text style={{ marginTop: 2, color: "#64748b" }}>
                    Branch Code: {account.branchCode}
                  </Text>
                </View>
              ))}

              <Text style={{ color: "#0f172a", fontWeight: "700" }}>
                Use this as your payment reference:
              </Text>
              <Text
                style={{
                  marginTop: 4,
                  fontSize: 18,
                  fontWeight: "900",
                  color: "#2563eb",
                }}
              >
                {paymentReference}
              </Text>

              <TouchableOpacity
                onPress={openWhatsAppProof}
                style={{
                  marginTop: 14,
                  height: 52,
                  borderRadius: 14,
                  backgroundColor: "#16a34a",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 8,
                }}
              >
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
                  {whatsappOpened
                    ? "WhatsApp Opened ✓ — Send Again"
                    : "Already Paid? Send Proof via WhatsApp"}
                </Text>
              </TouchableOpacity>

              <Text style={{ marginTop: 10, color: "#94a3b8", fontSize: 12, lineHeight: 17 }}>
                This opens WhatsApp with your reference pre-filled. Attach a
                screenshot of your payment there, then come back and tap
                Confirm below.
              </Text>
            </View>
          )}

          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a", marginTop: 20 }}>
            Choose Delivery Method
          </Text>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity
              onPress={() => setSelectedDeliveryMethod("pickup")}
              style={{
                flex: 1,
                height: 56,
                borderRadius: 14,
                borderWidth: 2,
                borderColor:
                  selectedDeliveryMethod === "pickup" ? "#0f172a" : "#e5e7eb",
                backgroundColor:
                  selectedDeliveryMethod === "pickup" ? "#0f172a" : "#fff",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontWeight: "700",
                  color: selectedDeliveryMethod === "pickup" ? "#fff" : "#0f172a",
                }}
              >
                In-Person Pickup
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() =>
                Alert.alert(
                  "Coming soon",
                  "Delivery isn't available yet — planning NamPost for long-distance and Yango for local delivery."
                )
              }
              style={{
                flex: 1,
                height: 56,
                borderRadius: 14,
                borderWidth: 2,
                borderColor: "#e5e7eb",
                backgroundColor: "#f3f4f6",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontWeight: "700", color: "#9ca3af" }}>
                Delivery (Coming Soon)
              </Text>
            </TouchableOpacity>
          </View>

          <TextInput
            value={paymentNote}
            onChangeText={setPaymentNote}
            placeholder="Optional note for the seller"
            style={{
              marginTop: 16,
              borderWidth: 1,
              borderColor: "#cbd5e1",
              borderRadius: 14,
              paddingHorizontal: 14,
              height: 52,
              color: "#0f172a",
              backgroundColor: "#fff",
            }}
          />

          <TouchableOpacity
            onPress={handleSubmitPayment}
            disabled={paymentLoading}
            style={{
              marginTop: 16,
              height: 52,
              borderRadius: 14,
              backgroundColor: "#0f172a",
              alignItems: "center",
              justifyContent: "center",
              opacity: paymentLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>
              {paymentLoading ? "Confirming..." : "Confirm Payment"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {sellerCanReviewCashPayment && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Seller Payment Review
          </Text>

          <Text style={{ marginTop: 8, color: "#64748b", lineHeight: 20 }}>
            Buyer has confirmed cash payment. Confirm it once received to continue to meetup.
          </Text>

          <TouchableOpacity
            onPress={handleSellerConfirmCashPayment}
            disabled={paymentLoading}
            style={{
              marginTop: 16,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#16a34a",
              alignItems: "center",
              justifyContent: "center",
              opacity: paymentLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Confirm Payment
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSellerRejectCashPayment}
            disabled={paymentLoading}
            style={{
              marginTop: 12,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#dc2626",
              alignItems: "center",
              justifyContent: "center",
              opacity: paymentLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Reject Payment
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {waitingOnAdminEftReview && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fffbeb",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#fde68a",
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#92400e" }}>
            Waiting for Zama to confirm this EFT payment
          </Text>
          <Text style={{ marginTop: 8, color: "#92400e", lineHeight: 20 }}>
            Zama checks the bank account and will confirm shortly. Neither
            the buyer nor the seller needs to do anything else right now.
          </Text>
        </View>
      )}

      {canCancelPaid && (
        <TouchableOpacity
          onPress={handleCancelPaid}
          disabled={actionLoading}
          style={{
            marginTop: 18,
            height: 48,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: "#dc2626",
            alignItems: "center",
            justifyContent: "center",
            opacity: actionLoading ? 0.6 : 1,
          }}
        >
          <Text style={{ color: "#dc2626", fontWeight: "700" }}>Cancel purchase</Text>
        </TouchableOpacity>
      )}

      {buyerCanPrepareMeetup && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Meetup Handover
          </Text>

          <Text style={{ marginTop: 8, color: "#64748b", lineHeight: 20 }}>
            Generate your meetup code only when you are with the seller and happy with the item. You will give the code to the seller, which completes the deal.
          </Text>

          <TouchableOpacity
            onPress={handlePrepareMeetup}
            disabled={meetupLoading}
            style={{
              marginTop: 16,
              height: 52,
              borderRadius: 14,
              backgroundColor: "#7c3aed",
              alignItems: "center",
              justifyContent: "center",
              opacity: meetupLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>
              {meetupLoading ? "Generating..." : "Generate Meetup Code"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {meetupPrepared && isBuyer && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Your Meetup Code
          </Text>

          <Text style={{ marginTop: 8, color: "#64748b", lineHeight: 20 }}>
            Give this code to the seller only when you are happy with the item.
            Do not share it before.
          </Text>

          <View style={{ marginTop: 14 }}>
            {meetupCredentials?.qrCodeValue ? (
              <MeetupQrCode value={meetupCredentials.qrCodeValue} />
            ) : (
              <Text style={{ textAlign: "center", color: "#64748b" }}>Loading code...</Text>
            )}
          </View>

          <Text style={{ marginTop: 14, color: "#64748b", textAlign: "center" }}>
            Or tell the seller this PIN
          </Text>

          <Text
            style={{
              marginTop: 4,
              fontSize: 32,
              fontWeight: "800",
              letterSpacing: 8,
              textAlign: "center",
              color: "#0f172a",
            }}
          >
            {meetupCredentials?.meetupPin || "----"}
          </Text>

          <Text style={{ marginTop: 14, color: "#64748b" }}>
            Expires At:{" "}
            <Text style={{ color: "#0f172a", fontWeight: "700" }}>
              {transaction.qrExpiresAt
                ? new Date(transaction.qrExpiresAt).toLocaleString()
                : "-"}
            </Text>
          </Text>
        </View>
      )}

      {sellerCanCompleteMeetup && (
        <>
          <View
            style={{
              marginTop: 18,
              backgroundColor: "#fff",
              borderRadius: 18,
              padding: 16,
              borderWidth: 1,
              borderColor: "#e5e7eb",
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
              Scan the Buyer's Code
            </Text>

            <Text style={{ marginTop: 8, color: "#64748b", lineHeight: 20 }}>
              Scan the QR code on the buyer's phone to complete the transaction. Only ask for it once you have handed over the item.
            </Text>

            <TouchableOpacity
              onPress={handleOpenScanner}
              style={{
                marginTop: 16,
                height: 52,
                borderRadius: 14,
                backgroundColor: "#2563eb",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>
                Open QR Scanner
              </Text>
            </TouchableOpacity>
          </View>

          <View
            style={{
              marginTop: 18,
              backgroundColor: "#fff",
              borderRadius: 18,
              padding: 16,
              borderWidth: 1,
              borderColor: "#e5e7eb",
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
              Enter the Buyer's PIN
            </Text>

            <Text style={{ marginTop: 8, color: "#64748b", lineHeight: 20 }}>
              If scanning fails, type the buyer's 4-digit PIN below.
            </Text>

            <TextInput
              value={manualQrValue}
              onChangeText={setManualQrValue}
              placeholder="Buyer PIN or QR value"
              style={{
                marginTop: 14,
                borderWidth: 1,
                borderColor: "#cbd5e1",
                borderRadius: 14,
                paddingHorizontal: 14,
                height: 52,
                color: "#0f172a",
                backgroundColor: "#fff",
              }}
            />

            <TouchableOpacity
              onPress={handleCompleteMeetupManually}
              disabled={meetupLoading}
              style={{
                marginTop: 16,
                height: 52,
                borderRadius: 14,
                backgroundColor: "#16a34a",
                alignItems: "center",
                justifyContent: "center",
                opacity: meetupLoading ? 0.7 : 1,
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>
                {meetupLoading ? "Completing..." : "Complete Transaction"}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {buyerCanCancelBuyNow && (
        <View
          style={{
            marginTop: 18,
            backgroundColor: "#fff",
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: "#e5e7eb",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#0f172a" }}>
            Buyer Control
          </Text>

          <TouchableOpacity
            onPress={handleCancelBuyNow}
            disabled={actionLoading}
            style={{
              marginTop: 16,
              height: 50,
              borderRadius: 14,
              backgroundColor: "#dc2626",
              alignItems: "center",
              justifyContent: "center",
              opacity: actionLoading ? 0.7 : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
              Cancel Purchase Request
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}