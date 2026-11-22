import { useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useRef } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { Brand } from "../constants/brand";
import { useAuth } from "../context/AuthContext";
import { db } from "../lib/firebase";

// This screen is a branded transition, not a fake timer. It waits for
// AuthContext to resolve the real Firebase auth state, then:
//   - no user            -> /auth/login
//   - user, no profile   -> /auth/register  (phone verified, profile incomplete)
//   - user, has profile  -> /(tabs)
export default function Splash() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const hasNavigated = useRef(false);

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, []);

  useEffect(() => {
    if (loading || hasNavigated.current) return;

    const route = async () => {
      hasNavigated.current = true;

      if (!user) {
        router.replace("/auth/login");
        return;
      }

      try {
        const profileSnap = await getDoc(doc(db, "users", user.uid));
        router.replace(profileSnap.exists() ? "/(tabs)" : "/auth/register");
      } catch {
        // If the profile lookup fails (offline, rules, etc.) don't strand
        // a signed-in user on the splash screen — send them to complete
        // their profile; that screen re-checks auth.currentUser itself.
        router.replace("/auth/register");
      }
    };

    route();
  }, [loading, user]);

  return (
    <View style={styles.container}>
      <Animated.View style={{ opacity: fadeAnim, alignItems: "center" }}>
        <Image
          source={require("../assets/images/zama-logo.png")}
          style={styles.logo}
        />
        <Text style={styles.slogan}>Buy. Sell. Discover.</Text>
        <Text style={styles.calm}>Namibia's marketplace for everyone</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Brand.color.background,
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
  },
  logo: {
    width: 220,
    height: 90,
    resizeMode: "contain",
    marginBottom: 18,
  },
  slogan: {
    fontSize: 18,
    color: Brand.color.primary,
    fontFamily: Brand.font.familyBold,
    marginBottom: 8,
  },
  calm: {
    fontSize: 14,
    color: Brand.color.onSurfaceVariant,
    fontFamily: Brand.font.family,
    textAlign: "center",
  },
});