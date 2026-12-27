import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../constants/brand";
import { LOCATION_OPTIONS } from "../constants/locations";
import { useAuth } from "../context/AuthContext";
import { createLookingForRequest } from "../lib/lookingForActions";
import { db } from "../lib/firebase";

const CATEGORIES = ["Electronics", "Books", "Clothing", "Furniture", "Phones", "Laptops", "Accessories", "Food", "Other"];

type LookingForRequest = {
  id: string;
  requesterId: string;
  requesterName?: string;
  title: string;
  description: string;
  category: string;
  location: string;
  university?: string | null;
  maxPrice?: number | null;
  status: "open" | "closed";
  createdAt?: any;
};

const money = (value: unknown) => `N$ ${Number(value || 0).toFixed(2)}`;

export default function LookingForScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [requests, setRequests] = useState<LookingForRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [formVisible, setFormVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [location, setLocation] = useState(LOCATION_OPTIONS[0]);
  const [university, setUniversity] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  useEffect(() => {
    if (!user || user.isAnonymous) {
      setRequests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let openRequests: LookingForRequest[] = [];
    let ownRequests: LookingForRequest[] = [];
    const publish = () => {
      const merged = new Map<string, LookingForRequest>();
      [...openRequests, ...ownRequests].forEach((item) => merged.set(item.id, item));
      const timestamp = (value: any) =>
        typeof value?.toMillis === "function" ? value.toMillis() :
        typeof value === "number" ? value : 0;
      setRequests(Array.from(merged.values()).sort(
        (a, b) => timestamp(b.createdAt) - timestamp(a.createdAt)
      ));
      setLoading(false);
    };
    const stopOpen = onSnapshot(
      query(collection(db, "lookingForRequests"), where("status", "==", "open"), orderBy("createdAt", "desc")),
      (snapshot) => {
        openRequests = snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<LookingForRequest, "id">) }));
        publish();
      },
      () => setLoading(false)
    );
    const stopOwn = onSnapshot(
      query(collection(db, "lookingForRequests"), where("requesterId", "==", user.uid), orderBy("createdAt", "desc")),
      (snapshot) => {
        ownRequests = snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<LookingForRequest, "id">) }));
        publish();
      },
      () => setLoading(false)
    );
    return () => {
      stopOpen();
      stopOwn();
    };
  }, [user?.uid]);

  const submitRequest = async () => {
    if (!user || user.isAnonymous) {
      Alert.alert("Account required", "Sign in or create an account to post a Looking For request.", [
        { text: "Not now", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/auth/login") },
      ]);
      return;
    }
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const budget = maxPrice.trim() ? Number(maxPrice) : null;
    if (!cleanTitle || !cleanDescription) {
      Alert.alert("Missing details", "Add a title and describe what you are looking for.");
      return;
    }
    if (cleanTitle.length > 100 || cleanDescription.length > 1000) {
      Alert.alert("Too much text", "Keep the title under 100 characters and description under 1,000 characters.");
      return;
    }
    if (budget !== null && (!Number.isFinite(budget) || budget <= 0)) {
      Alert.alert("Invalid budget", "Enter a valid maximum budget or leave it blank.");
      return;
    }

    try {
      setSaving(true);
      await createLookingForRequest({
        title: cleanTitle,
        description: cleanDescription,
        category,
        location,
        university: university.trim(),
        maxPrice: budget,
      });
      setTitle("");
      setDescription("");
      setCategory(CATEGORIES[0]);
      setLocation(LOCATION_OPTIONS[0]);
      setUniversity("");
      setMaxPrice("");
      setFormVisible(false);
      Alert.alert("Request posted", "Sellers can now see what you are looking for and respond through Zama.");
    } catch (error: any) {
      Alert.alert("Could not post request", error?.message || "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const closeRequest = (item: LookingForRequest) => {
    Alert.alert("Close this request?", "It will no longer appear in the open requests list or accept new responses.", [
      { text: "Keep open", style: "cancel" },
      {
        text: "Close request",
        onPress: async () => {
          try {
            await updateDoc(doc(db, "lookingForRequests", item.id), { status: "closed", updatedAt: serverTimestamp() });
          } catch (error: any) {
            Alert.alert("Could not close request", error?.message || "Please try again.");
          }
        },
      },
    ]);
  };

  const removeRequest = (item: LookingForRequest) => {
    Alert.alert("Delete this request?", "This permanently removes your Looking For post.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteDoc(doc(db, "lookingForRequests", item.id));
          } catch (error: any) {
            Alert.alert("Could not delete request", error?.message || "Please try again.");
          }
        },
      },
    ]);
  };

  const field = { borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, color: Brand.color.onSurface, backgroundColor: Brand.color.surfaceContainerLowest } as const;

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 16, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 23, fontWeight: "900", color: Brand.color.onSurface }}>Looking For</Text>
          <Text style={{ marginTop: 3, color: Brand.color.onSurfaceVariant }}>Tell Namibia what you want to find.</Text>
        </View>
        <TouchableOpacity onPress={() => setFormVisible((value) => !value)} style={{ backgroundColor: Brand.color.primary, borderRadius: Brand.radius.full, paddingHorizontal: 14, paddingVertical: 10 }}>
          <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>{formVisible ? "Close" : "Post request"}</Text>
        </TouchableOpacity>
      </View>

      {formVisible && (
        <ScrollView style={{ maxHeight: "62%" }} contentContainerStyle={{ padding: 18, paddingBottom: 22 }}>
          <View style={{ backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 18, borderWidth: 1, borderColor: Brand.color.outlineVariant, padding: 15 }}>
            <Text style={{ fontSize: 17, fontWeight: "800", color: Brand.color.onSurface }}>What are you looking for?</Text>
            <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Used iPhone 13" maxLength={100} style={[field, { marginTop: 12 }]} />
            <TextInput value={description} onChangeText={setDescription} placeholder="Describe the item, condition or details you need" multiline maxLength={1000} style={[field, { marginTop: 10, minHeight: 90, textAlignVertical: "top" }]} />
            <Text style={{ marginTop: 12, marginBottom: 5, color: Brand.color.onSurface, fontWeight: "700" }}>Category</Text>
            <View style={{ borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, overflow: "hidden" }}>
              <Picker selectedValue={category} onValueChange={setCategory}>{CATEGORIES.map((item) => <Picker.Item key={item} label={item} value={item} />)}</Picker>
            </View>
            <Text style={{ marginTop: 12, marginBottom: 5, color: Brand.color.onSurface, fontWeight: "700" }}>Town</Text>
            <View style={{ borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 12, overflow: "hidden" }}>
              <Picker selectedValue={location} onValueChange={setLocation}>{LOCATION_OPTIONS.map((item) => <Picker.Item key={item} label={item} value={item} />)}</Picker>
            </View>
            <TextInput value={university} onChangeText={setUniversity} placeholder="University (optional)" maxLength={100} style={[field, { marginTop: 10 }]} />
            <TextInput value={maxPrice} onChangeText={setMaxPrice} placeholder="Maximum budget in N$ (optional)" keyboardType="decimal-pad" style={[field, { marginTop: 10 }]} />
            <TouchableOpacity onPress={submitRequest} disabled={saving} style={{ marginTop: 14, padding: 15, borderRadius: Brand.radius.full, backgroundColor: Brand.color.primary, alignItems: "center", opacity: saving ? 0.6 : 1 }}>
              {saving ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Publish request</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color={Brand.color.primary} /></View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 60, flexGrow: 1 }}
          ListHeaderComponent={<Text style={{ marginBottom: 12, fontSize: 16, fontWeight: "800", color: Brand.color.onSurface }}>Open requests · {requests.length}</Text>}
          ListEmptyComponent={<View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 30 }}><Ionicons name="search-outline" size={42} color={Brand.color.outline} /><Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant, textAlign: "center" }}>No open requests yet. Post what you are looking for to get started.</Text></View>}
          renderItem={({ item }) => {
            const own = item.requesterId === user?.uid;
            return (
              <View style={{ backgroundColor: Brand.color.surfaceContainerLowest, borderWidth: 1, borderColor: Brand.color.outlineVariant, borderRadius: 18, padding: 15, marginBottom: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
                  <Text style={{ flex: 1, fontSize: 17, fontWeight: "800", color: Brand.color.onSurface }}>{item.title}</Text>
                  {own && <Text style={{ color: Brand.color.success, fontWeight: "800", fontSize: 11 }}>YOUR REQUEST</Text>}
                </View>
                <Text style={{ marginTop: 7, color: Brand.color.onSurfaceVariant, lineHeight: 20 }}>{item.description}</Text>
                <Text style={{ marginTop: 9, color: Brand.color.onSurface, fontWeight: "700" }}>{item.category} · {item.location}</Text>
                {item.university ? <Text style={{ marginTop: 3, color: Brand.color.onSurfaceVariant }}>{item.university}</Text> : null}
                {item.maxPrice ? <Text style={{ marginTop: 5, color: Brand.color.primary, fontWeight: "900" }}>Budget up to {money(item.maxPrice)}</Text> : null}
                <Text style={{ marginTop: 6, color: Brand.color.outline, fontSize: 12 }}>Posted by {own ? "you" : item.requesterName || "Zama buyer"}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                  <TouchableOpacity onPress={() => router.push(`/looking-for/${item.id}` as any)} style={{ backgroundColor: Brand.color.primary, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 9 }}>
                    <Text style={{ color: Brand.color.onPrimary, fontWeight: "800", fontSize: 12 }}>{own ? "View responses" : "View / respond"}</Text>
                  </TouchableOpacity>
                  {own && (
                    <>
                      {item.status === "open" && (
                        <TouchableOpacity onPress={() => closeRequest(item)} style={{ borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 9 }}>
                          <Text style={{ color: Brand.color.onSurfaceVariant, fontWeight: "700", fontSize: 12 }}>Close</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity onPress={() => removeRequest(item)} style={{ borderWidth: 1, borderColor: Brand.color.error, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 9 }}>
                        <Text style={{ color: Brand.color.error, fontWeight: "700", fontSize: 12 }}>Delete</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
