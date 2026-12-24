import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { useRoles } from "../../hooks/useRoles";
import { db, functions } from "../../lib/firebase";
import { uploadImageAsync } from "../../lib/uploadImage";

type UserProfile = {
  fullName: string;
  location: string;
  profileImage: string | null;
  verified: boolean;
};

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { isAdmin, isAgent } = useRoles();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editImage, setEditImage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      if (!user || user.isAnonymous) {
        setProfile(null);
        setLoading(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          setEditName(data.fullName || "");
          setEditLocation(data.location || "");
          setEditImage(data.profileImage || null);
        }
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [user?.uid]);

  const pickNewPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });

    if (!result.canceled && result.assets?.length) {
      setEditImage(result.assets[0].uri);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;

    if (!editName.trim() || !editLocation.trim()) {
      Alert.alert("Missing details", "Please fill in your name and location.");
      return;
    }

    try {
      setSaving(true);

      let profileImageUrl = profile?.profileImage || null;

      if (editImage && editImage !== profile?.profileImage) {
        profileImageUrl = await uploadImageAsync(
          editImage,
          `profile-images/${user.uid}/photo.jpg`
        );
      }

      // Only the public profile fields are written. verified/isAdmin are
      // left untouched (merge) and the phone number is never stored here.
      const updated = {
        fullName: editName.trim(),
        location: editLocation.trim(),
        profileImage: profileImageUrl,
      };

      await setDoc(doc(db, "users", user.uid), updated, { merge: true });

      setProfile({
        ...updated,
        verified: profile?.verified || false,
      });
      setEditing(false);
      Alert.alert("Saved", "Your profile has been updated.");
    } catch (error: any) {
      Alert.alert("Error", error.message || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      Alert.alert("Error", "Could not log out. Please try again.");
    }
  };

  const showComingSoon = (feature: string) => {
    Alert.alert("Coming soon", `${feature} isn't available yet.`);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your profile and active listings. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Account",
          style: "destructive",
          onPress: confirmDeleteAccount,
        },
      ]
    );
  };

  const confirmDeleteAccount = async () => {
    try {
      setDeleting(true);

      const deleteAccountFn = httpsCallable(functions, "deleteAccount");
      await deleteAccountFn();

      await logout();
      router.replace("/auth/login");
    } catch (error: any) {
      Alert.alert(
        "Could not delete account",
        error.message || "Something went wrong. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={Brand.color.primary} />
      </View>
    );
  }

  if (user?.isAnonymous) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 60 }}>
        <Text style={styles.title}>Your Zama Profile</Text>
        <View style={styles.card}>
          <View style={{ alignItems: "center" }}>
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Ionicons name="person-outline" size={36} color={Brand.color.onSurfaceVariant} />
            </View>
            <Text style={styles.name}>Browsing as a guest</Text>
            <Text style={[styles.subtle, { textAlign: "center", marginTop: 8 }]}>
              You can explore listings without an account. Sign in with your Namibian phone number to sell, make offers, manage transactions and use your profile.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.push("/auth/login")}
          >
            <Text style={styles.primaryButtonText}>Sign in or create account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 60 }}>
      <Text style={styles.title}>Profile</Text>

      {/* Profile card */}
      <View style={styles.card}>
        <View style={{ alignItems: "center" }}>
          <TouchableOpacity
            onPress={editing ? pickNewPhoto : undefined}
            style={styles.avatarWrapper}
          >
            {editImage ? (
              <Image source={{ uri: editImage }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons
                  name="person"
                  size={36}
                  color={Brand.color.onSurfaceVariant}
                />
              </View>
            )}
            {editing && (
              <View style={styles.avatarEditBadge}>
                <Ionicons name="camera" size={14} color={Brand.color.onPrimary} />
              </View>
            )}
          </TouchableOpacity>

          {!editing ? (
            <>
              <Text style={styles.name}>{profile?.fullName || "-"}</Text>
              <Text style={styles.subtle}>{user?.phoneNumber || "-"}</Text>
              <View style={styles.locationRow}>
                <Ionicons
                  name="location-outline"
                  size={14}
                  color={Brand.color.onSurfaceVariant}
                />
                <Text style={styles.subtle}>{profile?.location || "-"}</Text>
              </View>
            </>
          ) : (
            <View style={{ width: "100%", marginTop: 16 }}>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                style={styles.input}
              />

              <Text style={styles.label}>City / Town</Text>
              <TextInput
                value={editLocation}
                onChangeText={setEditLocation}
                style={styles.input}
              />
            </View>
          )}
        </View>

        {!editing ? (
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => setEditing(true)}
          >
            <Text style={styles.primaryButtonText}>Edit Profile</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
            <TouchableOpacity
              style={[styles.primaryButton, { flex: 1, backgroundColor: Brand.color.surfaceContainer }]}
              onPress={() => {
                setEditing(false);
                setEditName(profile?.fullName || "");
                setEditLocation(profile?.location || "");
                setEditImage(profile?.profileImage || null);
              }}
              disabled={saving}
            >
              <Text style={[styles.primaryButtonText, { color: Brand.color.onSurface }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.primaryButton, { flex: 1 }]}
              onPress={handleSaveProfile}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={Brand.color.onPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Save</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* App preferences — honestly labeled, not fake toggles */}
      <Text style={styles.sectionHeader}>App Preferences</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View>
            <Text style={styles.rowLabel}>Push Notifications</Text>
            <Text style={styles.rowSublabel}>Coming soon</Text>
          </View>
          <Ionicons name="notifications-off-outline" size={20} color={Brand.color.outline} />
        </View>

        <View style={styles.divider} />

        <View style={styles.row}>
          <View>
            <Text style={styles.rowLabel}>Dark Mode</Text>
            <Text style={styles.rowSublabel}>Coming soon</Text>
          </View>
          <Ionicons name="moon-outline" size={20} color={Brand.color.outline} />
        </View>
      </View>

      {/* Wallet, plus agent and admin tools for those who have them */}
      <Text style={styles.sectionHeader}>Zama tools</Text>
      <View style={styles.card}>
        {[
          { label: "My wallet", route: "/seller-wallet", show: true },
          { label: "Agent dashboard", route: "/agent", show: isAgent },
          { label: "Admin Dashboard", route: "/admin", show: isAdmin },
          { label: "Admin: Reports", route: "/admin/reports", show: isAdmin },
          { label: "Admin: Users", route: "/admin/users", show: isAdmin },
          { label: "Admin: Listings", route: "/admin/listings", show: isAdmin },
          { label: "Admin: EFT payments & refunds", route: "/admin/eft-review", show: isAdmin },
          { label: "Admin: Wallets & payouts", route: "/admin/wallets", show: isAdmin },
          { label: "Admin: Inspections", route: "/admin/inspections", show: isAdmin },
          { label: "Admin: Zama Agents", route: "/admin/agents", show: isAdmin },
        ]
          .filter((item) => item.show)
          .map((item, index) => (
            <View key={item.route}>
              {index > 0 && <View style={styles.divider} />}
              <TouchableOpacity
                style={styles.row}
                onPress={() => router.push(item.route as any)}
              >
                <Text style={styles.rowLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
              </TouchableOpacity>
            </View>
          ))}
      </View>

      {/* Support & legal */}
      <Text style={styles.sectionHeader}>About Zama</Text>
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => showComingSoon("Help & Support")}
        >
          <Text style={styles.rowLabel}>Help & Support</Text>
          <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.row}
          onPress={() =>
            router.push("/legal/terms" as any)
          }
        >
          <Text style={styles.rowLabel}>Terms & Conditions</Text>
          <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.row}
          onPress={() =>
            router.push("/legal/privacy" as any)
          }
        >
          <Text style={styles.rowLabel}>Privacy Policy</Text>
          <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.row}
          onPress={() =>
            router.push("/legal/prohibited-items" as any)
          }
        >
          <Text style={styles.rowLabel}>Prohibited Items Policy</Text>
          <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.row}
          onPress={() => router.push("/legal/refund-dispute" as any)}
        >
          <Text style={styles.rowLabel}>Refund & Dispute Policy</Text>
          <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity
          style={styles.row}
          onPress={() => router.push("/legal/community-guidelines" as any)}
        >
          <Text style={styles.rowLabel}>Community Guidelines</Text>
          <Ionicons name="chevron-forward" size={18} color={Brand.color.outline} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logout} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.deleteAccount}
        onPress={handleDeleteAccount}
        disabled={deleting}
      >
        {deleting ? (
          <ActivityIndicator color={Brand.color.error} />
        ) : (
          <Text style={styles.deleteAccountText}>Delete Account</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Brand.color.background,
    paddingHorizontal: Brand.spacing.containerMargin,
    paddingTop: 55,
  },
  centered: {
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: Brand.color.onSurface,
    marginBottom: 18,
  },
  card: {
    backgroundColor: Brand.color.surfaceContainerLowest,
    padding: 18,
    borderRadius: Brand.radius.xxl,
    marginBottom: 20,
    shadowColor: Brand.color.onSurface,
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  avatarWrapper: {
    position: "relative",
    marginBottom: 12,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  avatarPlaceholder: {
    backgroundColor: Brand.color.surfaceContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarEditBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Brand.color.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Brand.color.surfaceContainerLowest,
  },
  name: {
    fontSize: 20,
    fontWeight: "700",
    color: Brand.color.onSurface,
  },
  subtle: {
    fontSize: 13,
    color: Brand.color.onSurfaceVariant,
    marginTop: 2,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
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
    backgroundColor: Brand.color.background,
    padding: 12,
    marginBottom: 14,
    borderRadius: Brand.radius.xl,
    color: Brand.color.onSurface,
  },
  primaryButton: {
    marginTop: 18,
    height: 50,
    borderRadius: Brand.radius.full,
    backgroundColor: Brand.color.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: Brand.color.onPrimary,
    fontWeight: "700",
    fontSize: 15,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: "700",
    color: Brand.color.primary,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  rowLabel: {
    fontSize: 15,
    color: Brand.color.onSurface,
    fontWeight: "500",
  },
  rowSublabel: {
    fontSize: 12,
    color: Brand.color.outline,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Brand.color.outlineVariant,
  },
  logout: {
    marginTop: 8,
    backgroundColor: Brand.color.error,
    padding: 16,
    borderRadius: Brand.radius.full,
    alignItems: "center",
  },
  logoutText: {
    color: Brand.color.onError,
    fontWeight: "700",
    fontSize: 15,
  },
  deleteAccount: {
    marginTop: 14,
    padding: 16,
    borderRadius: Brand.radius.full,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Brand.color.error,
  },
  deleteAccountText: {
    color: Brand.color.error,
    fontWeight: "700",
    fontSize: 15,
  },
});