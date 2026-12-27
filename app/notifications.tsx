import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Brand } from "../constants/brand";
import { auth, db } from "../lib/firebase";

type Notification = {
  id: string;
  title: string;
  body: string;
  type: string;
  relatedId: string;
  route?: string;
  read: boolean;
  createdAt: any;
};

export default function NotificationsScreen() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "notifications"),
      where("userId", "==", uid),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...(docItem.data() as Omit<Notification, "id">),
        }));
        setNotifications(list);
        setLoading(false);
      },
      () => setLoading(false)
    );

    return unsubscribe;
  }, []);

  const openNotification = async (item: Notification) => {
    if (!item.read) {
      try {
        await updateDoc(doc(db, "notifications", item.id), { read: true });
      } catch {
        // non-fatal: still navigate even if the read-mark fails
      }
    }

    // The backend stores an internal destination for transaction, food,
    // chat, inspection and wallet notices. Restrict navigation to app-local
    // paths so notification data can never open an external URL.
    if (item.route && item.route.startsWith("/") && !item.route.startsWith("//")) {
      router.push(item.route as any);
      return;
    }

    // Backward compatibility for older transaction notices without a route.
    if (item.type === "transaction" && item.relatedId) {
      router.push({ pathname: "/transaction/[id]", params: { id: item.relatedId } });
    }
  };

  if (loading) {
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
          Notifications
        </Text>
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 40 }}
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingTop: 60 }}>
            <Ionicons name="notifications-off-outline" size={40} color={Brand.color.outline} />
            <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>
              No notifications yet.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => openNotification(item)}
            style={{
              flexDirection: "row",
              backgroundColor: item.read
                ? Brand.color.surfaceContainerLowest
                : Brand.color.secondaryContainer,
              borderRadius: Brand.radius.xl,
              padding: 14,
              marginBottom: 10,
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            {!item.read && (
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: Brand.color.primary,
                  marginTop: 6,
                }}
              />
            )}
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontWeight: "700",
                  color: Brand.color.onSurface,
                  fontSize: 15,
                }}
              >
                {item.title}
              </Text>
              <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, lineHeight: 19 }}>
                {item.body}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}