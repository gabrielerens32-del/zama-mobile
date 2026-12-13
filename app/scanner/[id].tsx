import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { runTransactionAction } from "../../lib/transactionActions";
import { Brand } from "../../constants/brand";

export default function ScannerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();

  const transactionId = useMemo(() => String(params.id || ""), [params.id]);
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const completeMeetupLocally = async (scannedValue: string) => {
    if (!transactionId) {
      Alert.alert("Error", "Missing transaction ID.");
      return;
    }

    if (!scannedValue.trim()) {
      Alert.alert("Invalid QR", "No meetup QR value was provided.");
      return;
    }

    try {
      setSubmitting(true);

      // A scanned QR starts with ZAMAQR-; anything else is a typed PIN.
      const code = scannedValue.trim();
      await runTransactionAction(
        "completeMeetup",
        transactionId,
        code.startsWith("ZAMAQR-") ? { qrValue: code } : { pin: code }
      );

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
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Could not complete meetup.");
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

    await completeMeetupLocally(data.trim());
  };

  const handleManualComplete = async () => {
    if (!manualValue.trim()) {
      Alert.alert("Missing value", "Please enter the buyer's PIN or QR value.");
      return;
    }

    await completeMeetupLocally(manualValue.trim());
  };

  if (!permission) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Brand.color.onSurface,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <ActivityIndicator size="large" color={Brand.color.surfaceContainerLowest} />
        <Text style={{ color: Brand.color.surfaceContainerLowest, marginTop: 12 }}>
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
          backgroundColor: Brand.color.onSurface,
          padding: 24,
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            color: Brand.color.surfaceContainerLowest,
            fontSize: 28,
            fontWeight: "800",
            textAlign: "center",
          }}
        >
          Camera Access Needed
        </Text>

        <Text
          style={{
            color: Brand.color.outlineVariant,
            marginTop: 12,
            textAlign: "center",
            lineHeight: 22,
          }}
        >
          Allow camera access so you can scan the QR code on the buyer's phone.
        </Text>

        <TouchableOpacity
          onPress={requestPermission}
          style={{
            marginTop: 24,
            height: 54,
            borderRadius: 16,
            backgroundColor: Brand.color.primary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: Brand.color.surfaceContainerLowest, fontWeight: "800", fontSize: 16 }}>
            Grant Camera Permission
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            marginTop: 12,
            height: 50,
            borderRadius: 16,
            backgroundColor: Brand.color.onSurface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: Brand.color.surfaceContainerLowest, fontWeight: "700", fontSize: 15 }}>
            Go Back
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.onSurface }}>
      <View
        style={{
          paddingTop: 60,
          paddingHorizontal: 20,
          paddingBottom: 18,
        }}
      >
        <Text
          style={{
            color: Brand.color.surfaceContainerLowest,
            fontSize: 28,
            fontWeight: "800",
          }}
        >
          Scan Meetup QR
        </Text>

        <Text
          style={{
            color: Brand.color.outlineVariant,
            marginTop: 8,
            lineHeight: 20,
          }}
        >
          Scan the QR code on the buyer's phone to complete the deal. Only ask for it once you have handed over the item.
        </Text>
      </View>

      <View
        style={{
          marginHorizontal: 20,
          borderRadius: 24,
          overflow: "hidden",
          borderWidth: 2,
          borderColor: Brand.color.onSurfaceVariant,
          height: 340,
          backgroundColor: Brand.color.onSurface,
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
          backgroundColor: Brand.color.onSurface,
          borderRadius: 20,
          padding: 16,
          borderWidth: 1,
          borderColor: Brand.color.onSurface,
        }}
      >
        <Text style={{ color: Brand.color.surfaceContainerLowest, fontSize: 18, fontWeight: "700" }}>
          Manual fallback
        </Text>

        <Text
          style={{
            color: Brand.color.outline,
            marginTop: 8,
            lineHeight: 20,
          }}
        >
          If the camera cannot scan, type the buyer's 4-digit PIN below.
        </Text>

        <TextInput
          value={manualValue}
          onChangeText={setManualValue}
          placeholder="Buyer PIN or QR value"
          placeholderTextColor={Brand.color.onSurfaceVariant}
          style={{
            marginTop: 14,
            height: 52,
            borderRadius: 14,
            backgroundColor: Brand.color.surfaceContainerLowest,
            paddingHorizontal: 14,
            color: Brand.color.onSurface,
          }}
        />

        <TouchableOpacity
          onPress={handleManualComplete}
          disabled={submitting}
          style={{
            marginTop: 14,
            height: 52,
            borderRadius: 14,
            backgroundColor: Brand.color.success,
            alignItems: "center",
            justifyContent: "center",
            opacity: submitting ? 0.7 : 1,
          }}
        >
          <Text style={{ color: Brand.color.surfaceContainerLowest, fontWeight: "800", fontSize: 16 }}>
            {submitting ? "Completing..." : "Complete Meetup"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setScanned(false)}
          style={{
            marginTop: 12,
            height: 48,
            borderRadius: 14,
            backgroundColor: Brand.color.primary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: Brand.color.surfaceContainerLowest, fontWeight: "700", fontSize: 15 }}>
            Scan Again
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            marginTop: 12,
            height: 48,
            borderRadius: 14,
            backgroundColor: Brand.color.onSurface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: Brand.color.surfaceContainerLowest, fontWeight: "700", fontSize: 15 }}>
            Back to Transaction
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}