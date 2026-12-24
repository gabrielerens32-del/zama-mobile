import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { LOCATION_OPTIONS } from "../../constants/locations";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

const CATEGORIES = ["Electronics", "Books", "Clothing", "Furniture", "Phones", "Laptops", "Accessories", "Food", "Other"];

export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [location, setLocation] = useState(LOCATION_OPTIONS[0]);
  const [university, setUniversity] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id || !user || user.isAnonymous) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "products", String(id)));
        if (!active) return;
        if (!snap.exists() || snap.data().sellerId !== user.uid) {
          Alert.alert("Listing unavailable", "You can only edit your own listings.");
          router.back();
          return;
        }
        const data = snap.data();
        if (data.reservedTransactionId || data.isSold === true || data.status !== "active") {
          Alert.alert("Listing cannot be edited", "This listing is reserved or no longer active.");
          router.back();
          return;
        }
        setTitle(String(data.title || ""));
        setDescription(String(data.description || ""));
        setPrice(String(data.price ?? ""));
        setCategory(CATEGORIES.includes(data.category) ? data.category : "Other");
        setLocation(LOCATION_OPTIONS.includes(data.location) ? data.location : LOCATION_OPTIONS[0]);
        setUniversity(String(data.university || ""));
      } catch (error: any) {
        Alert.alert("Could not load listing", error?.message || "Please try again.");
        router.back();
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [id, user?.uid]);

  const save = async () => {
    const parsedPrice = Number(price);
    if (!title.trim() || !description.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0 || !location) {
      Alert.alert("Check your details", "Enter a title, description, valid price and location.");
      return;
    }
    if (!user || user.isAnonymous || !id) return;
    try {
      setSaving(true);
      await updateDoc(doc(db, "products", String(id)), {
        title: title.trim(),
        description: description.trim(),
        price: parsedPrice,
        category,
        location,
        university: university.trim() || null,
        updatedAt: serverTimestamp(),
      });
      Alert.alert("Listing updated", "Your changes have been saved. If this item was inspected, changing its details may remove the INSPECTED badge until it is inspected again.");
      router.back();
    } catch (error: any) {
      Alert.alert("Could not save changes", error?.message || "This listing may be reserved by an active transaction.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}><ActivityIndicator size="large" color={Brand.color.primary} /></View>;
  }

  const field = { borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: Brand.color.onSurface, marginTop: 7, backgroundColor: Brand.color.surfaceContainerLowest } as const;

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 16, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: "900", color: Brand.color.onSurface }}>Edit listing</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 50 }}>
        <Text style={{ color: Brand.color.onSurfaceVariant, lineHeight: 20, marginBottom: 16 }}>Update your listing details. Existing photos, video, sizes and colours will stay as they are.</Text>
        <Text style={{ color: Brand.color.onSurface, fontWeight: "700" }}>Title</Text>
        <TextInput value={title} onChangeText={setTitle} maxLength={100} style={field} placeholder="What are you selling?" />
        <Text style={{ color: Brand.color.onSurface, fontWeight: "700", marginTop: 16 }}>Description</Text>
        <TextInput value={description} onChangeText={setDescription} multiline maxLength={2000} style={[field, { minHeight: 120, textAlignVertical: "top" }]} placeholder="Describe the item and its condition" />
        <Text style={{ color: Brand.color.onSurface, fontWeight: "700", marginTop: 16 }}>Price (N$)</Text>
        <TextInput value={price} onChangeText={setPrice} keyboardType="decimal-pad" style={field} placeholder="0.00" />
        <Text style={{ color: Brand.color.onSurface, fontWeight: "700", marginTop: 16 }}>Category</Text>
        <View style={{ marginTop: 7, backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 12, borderWidth: 1, borderColor: Brand.color.outline }}>
          <Picker selectedValue={category} onValueChange={setCategory}>
            {CATEGORIES.map((item) => <Picker.Item key={item} label={item} value={item} />)}
          </Picker>
        </View>
        <Text style={{ color: Brand.color.onSurface, fontWeight: "700", marginTop: 16 }}>University (optional)</Text>
        <TextInput value={university} onChangeText={setUniversity} maxLength={100} placeholder="e.g. UNAM, NUST or IUM" style={field} />
        <Text style={{ color: Brand.color.onSurface, fontWeight: "700", marginTop: 16 }}>Town</Text>
        <View style={{ marginTop: 7, backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 12, borderWidth: 1, borderColor: Brand.color.outline }}>
          <Picker selectedValue={location} onValueChange={setLocation}>
            {LOCATION_OPTIONS.map((item) => <Picker.Item key={item} label={item} value={item} />)}
          </Picker>
        </View>
        <TouchableOpacity onPress={save} disabled={saving} style={{ marginTop: 24, backgroundColor: Brand.color.primary, borderRadius: Brand.radius.full, padding: 16, alignItems: "center", opacity: saving ? 0.6 : 1 }}>
          {saving ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Save changes</Text>}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
