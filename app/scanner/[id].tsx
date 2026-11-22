import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { db } from "../../lib/firebase";

type TransactionLike = {
  id: string;
  productId?: string;
  qrCodeValue?: string | null;
  qrExpiresAt?: number | null;
  status?: string;
  meetupStatus?: string;
};

export default function ScannerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; expected?: string }>();

  const transactionId = useMemo(() => String(params.id || ""), [params.id]);
  const expectedValue = useMemo(
    () => (params.expected ? String(params.expected) : ""),
    [params.expected]
  );

  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const completeMeetupLocally = async (scannedValue: string) => {
    if (!transactionId) {
      Alert.alert("Error", "Missing transaction ID.");
      return;
    }

    if (!expectedValue) {
      Alert.alert(
        "Missing QR value",
        "No expected QR value was provided for this scanner session."
      );
      return;
    }

    if (scannedValue.trim() !== expectedValue.trim()) {
      Alert.alert("Invalid QR", "This QR does not match the expected meetup code.");
      return;
    }

    try {
      setSubmitting(true);

      const transactionRef = doc(db, "transactions", transactionId);

      await updateDoc(transactionRef, {
        status: "completed",
        meetupStatus: "done",
        escrowStatus: "ready_to_release",
        lastActionBy: "buyer",
        updatedAt: serverTimestamp(),
      });

      Alert.alert("Success", "Meetup completed successfully.", [
        {
          text: "OK",
          onPress: () => {
            router.replace({
              pathname: "/transaction/[id]",
              params: { id: transactionId },
            });
          },
        },
      ]);
    } catch {
      Alert.alert("Error", "Could not complete meetup.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBarcodeScanned = async ({
    data,
  }: {
    data: string;
    type?: string;
  }) => {
    if (scanned || submitting) return;

    setScanned(true);

    if (!data?.trim()) {
      Alert.alert("Invalid scan", "No QR data was found.", [
        { text: "Try Again", onPress: () => setScanned(false) },
      ]);
      return;
    }

    if (data.trim() !== expectedValue.trim()) {
      Alert.alert("Invalid QR", "This QR does not match the expected meetup code.", [
        { text: "Try Again", onPress: () => setScanned(false) },
      ]);
      return;
    }

    await completeMeetupLocally(data.trim());
  };

  const handleManualComplete = async () => {
    if (!manualValue.trim()) {
      Alert.alert("Missing value", "Please enter the seller QR value.");
      return;
    }

    await completeMeetupLocally(manualValue.trim());
  };

  if (!permission) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#0f172a",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <ActivityIndicator size="large" color="#fff" />
        <Text style={{ color: "#fff", marginTop: 12 }}>
          Checking camera permission...
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#0f172a",
          padding: 24,
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            color: "#fff",
            fontSize: 28,
            fontWeight: "800",
            textAlign: "center",
          }}
        >
          Camera Access Needed
        </Text>

        <Text
          style={{
            color: "#cbd5e1",
            marginTop: 12,
            textAlign: "center",
            lineHeight: 22,
          }}
        >
          Allow camera access so the buyer can scan the seller meetup QR code.
        </Text>

        <TouchableOpacity
          onPress={requestPermission}
          style={{
            marginTop: 24,
            height: 54,
            borderRadius: 16,
            backgroundColor: "#2563eb",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
            Grant Camera Permission
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            marginTop: 12,
            height: 50,
            borderRadius: 16,
            backgroundColor: "#1e293b",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
            Go Back
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#0f172a" }}>
      <View
        style={{
          paddingTop: 60,
          paddingHorizontal: 20,
          paddingBottom: 18,
        }}
      >
        <Text
          style={{
            color: "#fff",
            fontSize: 28,
            fontWeight: "800",
          }}
        >
          Scan Meetup QR
        </Text>

        <Text
          style={{
            color: "#cbd5e1",
            marginTop: 8,
            lineHeight: 20,
          }}
        >
          Buyer should scan the seller QR code in person to complete the deal.
        </Text>
      </View>

      <View
        style={{
          marginHorizontal: 20,
          borderRadius: 24,
          overflow: "hidden",
          borderWidth: 2,
          borderColor: "#334155",
          height: 340,
          backgroundColor: "#000",
        }}
      >
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{
            barcodeTypes: ["qr"],
          }}
          onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
        />
      </View>

      <View
        style={{
          marginTop: 18,
          marginHorizontal: 20,
          backgroundColor: "#111827",
          borderRadius: 20,
          padding: 16,
          borderWidth: 1,
          borderColor: "#1f2937",
        }}
      >
        <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700" }}>
          Manual fallback
        </Text>

        <Text
          style={{
            color: "#94a3b8",
            marginTop: 8,
            lineHeight: 20,
          }}
        >
          If the camera cannot scan, paste or type the seller QR value below.
        </Text>

        <TextInput
          value={manualValue}
          onChangeText={setManualValue}
          placeholder="Enter seller QR value"
          placeholderTextColor="#64748b"
          style={{
            marginTop: 14,
            height: 52,
            borderRadius: 14,
            backgroundColor: "#fff",
            paddingHorizontal: 14,
            color: "#0f172a",
          }}
        />

        <TouchableOpacity
          onPress={handleManualComplete}
          disabled={submitting}
          style={{
            marginTop: 14,
            height: 52,
            borderRadius: 14,
            backgroundColor: "#16a34a",
            alignItems: "center",
            justifyContent: "center",
            opacity: submitting ? 0.7 : 1,
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>
            {submitting ? "Completing..." : "Complete Meetup"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setScanned(false)}
          style={{
            marginTop: 12,
            height: 48,
            borderRadius: 14,
            backgroundColor: "#2563eb",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
            Scan Again
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            marginTop: 12,
            height: 48,
            borderRadius: 14,
            backgroundColor: "#1f2937",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
            Back to Transaction
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}