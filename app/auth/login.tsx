import { useRouter } from "expo-router";
import { signInWithCustomToken } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import ZamaLogo from "../../components/ZamaLogo";
import { Brand } from "../../constants/brand";
import { auth, db, functions } from "../../lib/firebase";

const COUNTRY_CODE = "+264";

export default function Login() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");

  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [developerCode, setDeveloperCode] = useState("");
  const [developerLoading, setDeveloperLoading] = useState(false);

  const fullPhoneNumber = `${COUNTRY_CODE}${phone.replace(/^0+/, "").trim()}`;

  const handleDeveloperMode = async () => {
    if (!developerCode.trim()) { alert("Enter the developer access code."); return; }
    try {
      setDeveloperLoading(true);
      const activate = httpsCallable(functions, "activateDeveloperMode");
      const result: any = await activate({ accessCode: developerCode.trim() });
      await signInWithCustomToken(auth, result.data.token);
      router.replace("/(tabs)");
    } catch (error: any) { alert(error.message || "Could not activate Developer Mode."); }
    finally { setDeveloperLoading(false); }
  };

  const handleGetOtp = async () => {
    if (!phone.trim()) {
      alert("Enter your phone number");
      return;
    }

    try {
      setSending(true);
      const sendOtp = httpsCallable(functions, "sendOtp");
      await sendOtp({ phoneNumber: fullPhoneNumber });
      setOtpSent(true);
    } catch (error: any) {
      alert(error.message);
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    if (!otp.trim()) {
      alert("Enter the code sent to your phone");
      return;
    }

    try {
      setVerifying(true);

      const verifyOtp = httpsCallable(functions, "verifyOtp");
      const result: any = await verifyOtp({
        phoneNumber: fullPhoneNumber,
        code: otp.trim(),
      });

      const { token } = result.data;
      await signInWithCustomToken(auth, token);

      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error("Sign-in failed, please try again.");

      const profileSnap = await getDoc(doc(db, "users", uid));
      router.replace(profileSnap.exists() ? "/(tabs)" : "/auth/register");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.container}>
        <ZamaLogo width={180} style={styles.logo} />

        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>
          Sign in to continue to Namibia's marketplace.
        </Text>

        <View style={{ marginTop: 22, marginBottom: 18 }}>
          <Text style={styles.label}>Developer Mode</Text>
          <TextInput value={developerCode} onChangeText={setDeveloperCode} secureTextEntry placeholder="Developer access code" placeholderTextColor={Brand.color.outline} style={styles.otpInput} />
          <TouchableOpacity onPress={handleDeveloperMode} disabled={developerLoading} style={[styles.button, developerLoading && { opacity: 0.7 }]}>
            {developerLoading ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={styles.buttonText}>Enter Developer Mode</Text>}
          </TouchableOpacity>
        </View>
        {!otpSent ? (
          <>
            <Text style={styles.label}>Phone Number</Text>
            <View style={styles.phoneRow}>
              <View style={styles.countryCode}>
                <Text style={{ fontSize: 18 }}>🇳🇦</Text>
                <Text style={styles.countryCodeText}>{COUNTRY_CODE}</Text>
              </View>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="81 000 0000"
                placeholderTextColor={Brand.color.outline}
                style={styles.phoneInput}
              />
            </View>

            <TouchableOpacity
              onPress={handleGetOtp}
              disabled={sending}
              style={[styles.button, sending && { opacity: 0.7 }]}
            >
              {sending ? (
                <ActivityIndicator color={Brand.color.onPrimary} />
              ) : (
                <Text style={styles.buttonText}>Get OTP</Text>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.otpHint}>
              Enter the code sent to {fullPhoneNumber}
            </Text>

            <TextInput
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              maxLength={10}
              placeholder="Verification code"
              placeholderTextColor={Brand.color.outline}
              style={styles.otpInput}
            />

            <TouchableOpacity
              onPress={handleVerify}
              disabled={verifying}
              style={[styles.button, verifying && { opacity: 0.7 }]}
            >
              {verifying ? (
                <ActivityIndicator color={Brand.color.onPrimary} />
              ) : (
                <Text style={styles.buttonText}>Verify & Continue</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setOtpSent(false);
                setOtp("");
              }}
              style={{ marginTop: 16 }}
            >
              <Text style={styles.resend}>Use a different number</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 25,
    backgroundColor: Brand.color.background,
  },
  logo: {
    marginBottom: 24,
    alignSelf: "center",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: Brand.color.onBackground,
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: Brand.color.onSurfaceVariant,
    textAlign: "center",
    marginBottom: 28,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: Brand.color.onSurfaceVariant,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Brand.color.outlineVariant,
    backgroundColor: Brand.color.surfaceContainerLowest,
    borderRadius: Brand.radius.xl,
    marginBottom: 20,
  },
  countryCode: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRightWidth: 1,
    borderRightColor: Brand.color.outlineVariant,
  },
  countryCodeText: {
    fontWeight: "600",
    color: Brand.color.onBackground,
  },
  phoneInput: {
    flex: 1,
    padding: 14,
    color: Brand.color.onSurface,
  },
  otpHint: {
    textAlign: "center",
    color: Brand.color.onSurfaceVariant,
    marginBottom: 20,
  },
  otpInput: {
    borderWidth: 1,
    borderColor: Brand.color.outlineVariant,
    backgroundColor: Brand.color.surfaceContainerLowest,
    padding: 16,
    marginBottom: 24,
    borderRadius: Brand.radius.xl,
    textAlign: "center",
    fontSize: 20,
    fontWeight: "700",
    color: Brand.color.primary,
    letterSpacing: 4,
  },
  resend: {
    textAlign: "center",
    color: Brand.color.primary,
    fontWeight: "600",
  },
  button: {
    backgroundColor: Brand.color.primary,
    padding: 16,
    borderRadius: Brand.radius.full,
    shadowColor: Brand.color.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  buttonText: {
    color: Brand.color.onPrimary,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
  },
});