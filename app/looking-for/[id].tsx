import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { collection, doc, getDoc, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { respondToLookingForRequest } from "../../lib/lookingForActions";
import { db } from "../../lib/firebase";

type RequestItem = {
  requesterId: string;
  requesterName?: string;
  title: string;
  description: string;
  category: string;
  location: string;
  university?: string | null;
  maxPrice?: number | null;
  status: "open" | "closed";
};
type ResponseItem = {
  id: string;
  sellerId: string;
  sellerName: string;
  message: string;
  createdAt?: number;
};

const money = (value: unknown) => `N$ ${Number(value || 0).toFixed(2)}`;

export default function LookingForDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [item, setItem] = useState<RequestItem | null>(null);
  const [responses, setResponses] = useState<ResponseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    if (!id || !user || user.isAnonymous) {
      setLoading(false);
      return;
    }

    const load = async () => {
      try {
        const snap = await getDoc(doc(db, "lookingForRequests", String(id)));
        if (!active) return;
        if (!snap.exists()) {
          setItem(null);
          setLoading(false);
          return;
        }
        const data = snap.data() as RequestItem;
        setItem(data);
        const owner = data.requesterId === user.uid;
        const responseQuery = owner
          ? query(collection(db, "lookingForResponses"), where("requestId", "==", String(id)), where("requesterId", "==", user.uid), orderBy("createdAt", "desc"))
          : query(collection(db, "lookingForResponses"), where("requestId", "==", String(id)), where("sellerId", "==", user.uid), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(responseQuery, (snapshot) => {
          setResponses(snapshot.docs.map((response) => ({ id: response.id, ...(response.data() as Omit<ResponseItem, "id">) })));
        }, () => setResponses([]));
        if (!active) {
          unsubscribe();
          return;
        }
        stop = unsubscribe;
        setLoading(false);
      } catch (error: any) {
        if (active) {
          Alert.alert("Could not load request", error?.message || "Please try again.");
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
      stop?.();
    };
  }, [id, user?.uid]);

  const send = async () => {
    if (!id || !message.trim() || sending) return;
    try {
      setSending(true);
      await respondToLookingForRequest(String(id), message.trim());
      setMessage("");
      Alert.alert("Response sent", "The buyer has been notified. You can only send one response to each request.");
    } catch (error: any) {
      Alert.alert("Could not send response", error?.message || "Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (loading) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}><ActivityIndicator size="large" color={Brand.color.primary} /></View>;
  if (!user || user.isAnonymous) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: Brand.color.background }}><Text style={{ color: Brand.color.onSurfaceVariant, textAlign: "center" }}>Sign in to view and respond to Looking For requests.</Text><TouchableOpacity onPress={() => router.push("/auth/login")} style={{ marginTop: 14, backgroundColor: Brand.color.primary, padding: 14, borderRadius: Brand.radius.full }}><Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Sign in</Text></TouchableOpacity></View>;
  }
  if (!item) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: Brand.color.background }}><Text style={{ color: Brand.color.onSurfaceVariant }}>This request is no longer available.</Text></View>;

  const owner = item.requesterId === user.uid;
  const alreadyResponded = responses.some((response) => response.sellerId === user.uid);
  const canRespond = !owner && item.status === "open" && !alreadyResponded;

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 16, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}><Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} /></TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: "900", color: Brand.color.onSurface }}>Request details</Text>
      </View>
      <View style={{ padding: 16, backgroundColor: Brand.color.surfaceContainerLowest, margin: 16, borderRadius: 18, borderWidth: 1, borderColor: Brand.color.outlineVariant }}>
        <Text style={{ fontSize: 20, fontWeight: "900", color: Brand.color.onSurface }}>{item.title}</Text>
        <Text style={{ marginTop: 8, color: Brand.color.onSurfaceVariant, lineHeight: 21 }}>{item.description}</Text>
        <Text style={{ marginTop: 10, color: Brand.color.onSurface, fontWeight: "700" }}>{item.category} · {item.location}</Text>
        {item.university ? <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant }}>{item.university}</Text> : null}
        {item.maxPrice ? <Text style={{ marginTop: 6, color: Brand.color.primary, fontWeight: "900" }}>Budget up to {money(item.maxPrice)}</Text> : null}
        <Text style={{ marginTop: 8, color: Brand.color.outline, fontSize: 12 }}>{owner ? "Your request" : `Posted by ${item.requesterName || "Zama buyer"}`} · {item.status === "open" ? "Open" : "Closed"}</Text>
      </View>

      {canRespond && (
        <View style={{ marginHorizontal: 16, marginBottom: 12, padding: 14, backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 16, borderWidth: 1, borderColor: Brand.color.outlineVariant }}>
          <Text style={{ color: Brand.color.onSurface, fontWeight: "800" }}>Respond to this request</Text>
          <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>Keep the conversation on Zama. Phone numbers, email addresses and external contact details are blocked.</Text>
          <TextInput value={message} onChangeText={setMessage} maxLength={500} multiline placeholder="Describe what you can offer..." style={{ marginTop: 10, minHeight: 80, textAlignVertical: "top", borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, padding: 12, color: Brand.color.onSurface }} />
          <TouchableOpacity onPress={send} disabled={sending || !message.trim()} style={{ marginTop: 10, backgroundColor: Brand.color.primary, borderRadius: Brand.radius.full, padding: 13, alignItems: "center", opacity: sending || !message.trim() ? 0.6 : 1 }}>
            {sending ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Send response</Text>}
          </TouchableOpacity>
        </View>
      )}

      {!owner && alreadyResponded && <Text style={{ marginHorizontal: 18, marginBottom: 10, color: Brand.color.success, fontWeight: "700" }}>You have already responded to this request.</Text>}
      {!owner && item.status !== "open" && <Text style={{ marginHorizontal: 18, marginBottom: 10, color: Brand.color.outline, fontWeight: "700" }}>This request is closed.</Text>}

      <Text style={{ marginHorizontal: 18, marginBottom: 8, fontSize: 16, fontWeight: "800", color: Brand.color.onSurface }}>{owner ? `Seller responses (${responses.length})` : "Your response"}</Text>
      <FlatList
        data={responses}
        keyExtractor={(response) => response.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, flexGrow: 1 }}
        ListEmptyComponent={<Text style={{ padding: 20, textAlign: "center", color: Brand.color.onSurfaceVariant }}>{owner ? "No one has responded yet." : "You have not responded to this request."}</Text>}
        renderItem={({ item: response }) => (
          <View style={{ backgroundColor: Brand.color.surfaceContainerLowest, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 14, padding: 14, marginBottom: 10 }}>
            <Text style={{ fontWeight: "800", color: Brand.color.onSurface }}>{owner ? response.sellerName || "Zama seller" : "Your response"}</Text>
            <Text style={{ marginTop: 7, lineHeight: 20, color: Brand.color.onSurfaceVariant }}>{response.message}</Text>
          </View>
        )}
      />
    </View>
  );
}
