import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Brand } from "../../constants/brand";
import { auth, db } from "../../lib/firebase";
import { newRequestId, runWalletAdminAction } from "../../lib/walletActions";

type ReadyToRelease = {
  id: string;
  productTitle: string;
  sellerPhone: string;
  netAmount: number;
};

type WalletRow = {
  sellerId: string;
  sellerPhone: string;
  balance: number;
  pending: number;
  debt: number;
};

const n = (cents: unknown) => Number(cents || 0) / 100;

function WalletCard({ wallet }: { wallet: WalletRow }) {
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  // One id per attempt. It is only replaced after the server accepted the
  // request, so retrying a failed or doubled request can never record it twice.
  const requestId = useRef(newRequestId());

  const submit = (kind: "recordPayout" | "recordDebtPayment") => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      Alert.alert("Enter an amount", "Type the amount in N$, for example 150 or 150.50.");
      return;
    }
    if (!reference.trim()) {
      Alert.alert("Enter a reference", "Add the bank reference so this payment can be traced.");
      return;
    }

    const isPayout = kind === "recordPayout";
    Alert.alert(
      isPayout ? "Record payout?" : "Record commission payment?",
      isPayout
        ? `Only confirm after you have paid N$ ${value.toFixed(2)} to the seller.`
        : `Only confirm after you have received N$ ${value.toFixed(2)} from the seller.`,
      [
        { text: "Not yet", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            try {
              setBusy(true);
              await runWalletAdminAction({
                action: kind,
                sellerId: wallet.sellerId,
                amount: value,
                reference: reference.trim(),
                requestId: requestId.current,
              });
              requestId.current = newRequestId();
              setAmount("");
              setReference("");
            } catch (error: any) {
              Alert.alert("Error", error?.message || "Could not record this.");
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const inputStyle = {
    borderWidth: 1,
    borderColor: Brand.color.outline,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginTop: 10,
    color: Brand.color.onSurface,
  } as const;

  return (
    <View
      style={{
        backgroundColor: Brand.color.surfaceContainerLowest,
        borderRadius: Brand.radius.xxl,
        padding: 16,
        marginBottom: 14,
      }}
    >
      <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>
        {wallet.sellerPhone || `Seller ${wallet.sellerId.slice(-6)}`}
      </Text>
      <Text style={{ marginTop: 8, color: Brand.color.onSurfaceVariant }}>
        Available: N$ {wallet.balance.toFixed(2)}
      </Text>
      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>
        Waiting for release: N$ {wallet.pending.toFixed(2)}
      </Text>
      <Text style={{ marginTop: 2, color: wallet.debt > 0 ? Brand.color.error : Brand.color.onSurfaceVariant }}>
        Owes Zama: N$ {wallet.debt.toFixed(2)}
      </Text>

      {(wallet.balance > 0 || wallet.debt > 0) && (
        <>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="Amount (N$)"
            keyboardType="decimal-pad"
            style={inputStyle}
          />
          <TextInput
            value={reference}
            onChangeText={setReference}
            placeholder="Bank reference"
            style={inputStyle}
          />
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            {wallet.balance > 0 && (
              <TouchableOpacity
                onPress={() => submit("recordPayout")}
                disabled={busy}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: Brand.radius.full,
                  backgroundColor: Brand.color.primary,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: busy ? 0.6 : 1,
                }}
              >
                <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Record payout</Text>
              </TouchableOpacity>
            )}
            {wallet.debt > 0 && (
              <TouchableOpacity
                onPress={() => submit("recordDebtPayment")}
                disabled={busy}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: Brand.radius.full,
                  borderWidth: 1,
                  borderColor: Brand.color.primary,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: busy ? 0.6 : 1,
                }}
              >
                <Text style={{ color: Brand.color.primary, fontWeight: "700" }}>Record commission payment</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
    </View>
  );
}

export default function AdminWalletsScreen() {
  const router = useRouter();

  const [checkingAccess, setCheckingAccess] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ready, setReady] = useState<ReadyToRelease[]>([]);
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [releasingId, setReleasingId] = useState<string | null>(null);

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
    if (!isAdmin) return;

    const unsubReady = onSnapshot(
      query(
        collection(db, "transactions"),
        where("status", "==", "completed"),
        where("escrowStatus", "==", "ready_to_release")
      ),
      (snapshot) =>
        setReady(
          snapshot.docs.map((docItem) => {
            const data = docItem.data();
            return {
              id: docItem.id,
              productTitle: data.productTitle,
              sellerPhone: data.sellerPhone,
              netAmount: n(data.ledgerNetCents),
            };
          })
        ),
      () => setReady([])
    );

    const unsubWallets = onSnapshot(
      collection(db, "sellerWallets"),
      (snapshot) =>
        setWallets(
          snapshot.docs
            .map((docItem) => {
              const data = docItem.data();
              return {
                sellerId: docItem.id,
                sellerPhone: data.sellerPhone || "",
                balance: n(data.balanceCents),
                pending: n(data.pendingCents),
                debt: n(data.debtCents),
              };
            })
            // Sellers we owe money, or who owe us, first.
            .sort((a, b) => b.balance + b.debt - (a.balance + a.debt))
        ),
      () => setWallets([])
    );

    return () => {
      unsubReady();
      unsubWallets();
    };
  }, [isAdmin]);

  const release = (item: ReadyToRelease) => {
    Alert.alert(
      "Release funds?",
      `This moves N$ ${item.netAmount.toFixed(2)} into the seller's available balance (after Zama's commission). Any commission they owe is taken from it first.`,
      [
        { text: "Not yet", style: "cancel" },
        {
          text: "Release",
          onPress: async () => {
            try {
              setReleasingId(item.id);
              await runWalletAdminAction({ action: "releaseEscrow", transactionId: item.id });
            } catch (error: any) {
              Alert.alert("Error", error?.message || "Could not release these funds.");
            } finally {
              setReleasingId(null);
            }
          },
        },
      ]
    );
  };

  if (checkingAccess) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}>
        <ActivityIndicator />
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
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: "800", color: Brand.color.onSurface }}>
          Wallets &amp; payouts
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 60 }}>
        <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginBottom: 10 }}>
          Funds ready to release ({ready.length})
        </Text>
        {ready.length === 0 && (
          <Text style={{ color: Brand.color.onSurfaceVariant, marginBottom: 20 }}>
            Nothing waiting. Completed online sales appear here.
          </Text>
        )}
        {ready.map((item) => {
          const busy = releasingId === item.id;
          return (
            <View
              key={item.id}
              style={{
                backgroundColor: Brand.color.surfaceContainerLowest,
                borderRadius: Brand.radius.xxl,
                padding: 16,
                marginBottom: 14,
              }}
            >
              <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>
                {item.productTitle}
              </Text>
              <Text style={{ marginTop: 6, fontWeight: "900", fontSize: 18, color: Brand.color.primary }}>
                Seller receives N$ {item.netAmount.toFixed(2)}
              </Text>
              <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>Seller: {item.sellerPhone}</Text>
              <TouchableOpacity
                onPress={() => release(item)}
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
                  <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Release funds</Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })}

        <Text
          style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginTop: 10, marginBottom: 10 }}
        >
          Seller wallets ({wallets.length})
        </Text>
        {wallets.length === 0 && (
          <Text style={{ color: Brand.color.onSurfaceVariant }}>No seller wallets yet.</Text>
        )}
        {wallets.map((wallet) => (
          <WalletCard key={wallet.sellerId} wallet={wallet} />
        ))}
      </ScrollView>
    </View>
  );
}
