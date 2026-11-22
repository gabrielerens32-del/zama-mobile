import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { doc, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity
} from "react-native";
import { Brand } from "../../constants/brand";
import { auth, db } from "../../lib/firebase";
import { uploadImageAsync } from "../../lib/uploadImage";

// Reached only right after a successful phone + OTP verification in
// login.tsx, when no /users/{uid} profile exists yet. auth.currentUser
// is already set at this point — this screen just fills in the profile.
// The phone number stays in Firebase Auth only; it is deliberately NOT
// copied into this publicly readable profile document.
export default function Register() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) {
      router.replace("/auth/login");
    }
  }, []);

  const pickProfileImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setProfileImage(result.assets[0].uri);
    }
  };

  const handleRegister = async () => {
    if (!auth.currentUser) {
      alert("Session expired, please verify your phone again");
      router.replace("/auth/login");
      return;
    }

    if (!name.trim() || !location.trim()) {
      alert("Please fill in your name and location");
      return;
    }

    try {
      setLoading(true);

      const uid = auth.currentUser.uid;

      let profileImageUrl: string | null = null;
      if (profileImage) {
        profileImageUrl = await uploadImageAsync(
          profileImage,
          `profile-images/${uid}/photo.jpg`
        );
      }

      await setDoc(doc(db, "users", uid), {
        fullName: name.trim(),
        location: location.trim(),
        profileImage: profileImageUrl,
        verified: false,
        isAdmin: false,
        createdAt: new Date().toISOString(),
      });

      router.replace("/(tabs)");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Image
        source={require("../../assets/images/zama-logo.png")}
        style={styles.logo}
      />

      <Text style={styles.title}>Complete Your Profile</Text>
      <Text style={styles.subtitle}>
        Phone verified{auth.currentUser?.phoneNumber ? ` — ${auth.currentUser.phoneNumber}` : ""}.
        Just a couple more details.
      </Text>

      <Text style={styles.label}>Full Name</Text>
      <TextInput value={name} onChangeText={setName} style={styles.input} />

      <Text style={styles.label}>City / Town</Text>
      <TextInput
        placeholder="e.g. Windhoek, Swakopmund, Walvis Bay"
        placeholderTextColor={Brand.color.outline}
        value={location}
        onChangeText={setLocation}
        style={styles.input}
      />

      <TouchableOpacity onPress={pickProfileImage} style={styles.uploadButton}>
        <Text style={styles.uploadButtonText}>Upload Profile Picture</Text>
      </TouchableOpacity>

      {profileImage && (
        <Image source={{ uri: profileImage }} style={styles.avatar} />
      )}

      <TouchableOpacity
        onPress={handleRegister}
        disabled={loading}
        style={[styles.button, loading && { opacity: 0.7 }]}
      >
        {loading ? (
          <ActivityIndicator color={Brand.color.onPrimary} />
        ) : (
          <Text style={styles.buttonText}>Finish</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 25,
    paddingBottom: 50,
    backgroundColor: Brand.color.background,
    flexGrow: 1,
    justifyContent: "center",
  },
  logo: {
    width: 160,
    height: 64,
    resizeMode: "contain",
    marginBottom: 16,
    alignSelf: "center",
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: Brand.color.onBackground,
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: Brand.color.onSurfaceVariant,
    textAlign: "center",
    marginBottom: 26,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: Brand.color.onSurfaceVariant,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  input: {
    borderWidth: 1,
    borderColor: Brand.color.outlineVariant,
    backgroundColor: Brand.color.surfaceContainerLowest,
    padding: 14,
    marginBottom: 15,
    borderRadius: Brand.radius.xl,
    color: Brand.color.onSurface,
  },
  uploadButton: {
    backgroundColor: Brand.color.surfaceContainer,
    padding: 15,
    borderRadius: Brand.radius.xl,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Brand.color.outlineVariant,
    borderStyle: "dashed",
  },
  uploadButtonText: {
    textAlign: "center",
    color: Brand.color.onSecondaryContainer,
    fontWeight: "600",
  },
  avatar: {
    width: 80,
    height: 80,
    marginBottom: 20,
    borderRadius: 40,
    alignSelf: "center",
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