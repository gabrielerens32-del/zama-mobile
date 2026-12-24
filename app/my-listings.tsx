import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { deleteObject, ref } from "firebase/storage";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Text, TouchableOpacity, View } from "react-native";

import { Brand } from "../constants/brand";
import { useAuth } from "../context/AuthContext";
import { db, storage } from "../lib/firebase";

type Listing = {
  id: string;
  title?: string;
  price?: number;
  location?: string;
  status?: string;
  isSold?: boolean;
  sellerId?: string;
  images?: string[];
  video?: string | null;
  reservedTransactionId?: string | null;
};

const money = (value: unknown) => `N$ ${Number(value || 0).toFixed(2)}`;

export default function MyListingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || user.isAnonymous) {
      setListings([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    return onSnapshot(
      query(
        collection(db, "products"),
        where("sellerId", "==", user.uid),
        orderBy("createdAt", "desc")
      ),
      (snapshot) => {
        setListings(snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<Listing, "id">),
        })));
        setLoading(false);
      },
      () => setLoading(false)
    );
  }, [user?.uid]);

  const markSold = (item: Listing) => {
    if (item.reservedTransactionId) {
      Alert.alert("Transaction in progress", "This listing is reserved by an active transaction. It cannot be changed until that transaction is resolved.");
      return;
    }
    Alert.alert(
      "Mark this item as sold?",
      "It will be removed from the active marketplace. This does not record a Zama transaction or payment.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Mark sold",
          onPress: async () => {
            try {
              await updateDoc(doc(db, "products", item.id), {
                status: "sold",
                isSold: true,
                updatedAt: serverTimestamp(),
              });
            } catch (error: any) {
              Alert.alert("Could not update listing", error?.message || "Please try again.");
            }
          },
        },
      ]
    );
  };

  const removeListing = (item: Listing) => {
    if (item.reservedTransactionId) {
      Alert.alert("Transaction in progress", "This listing is reserved by an active transaction and cannot be deleted.");
      return;
    }
    Alert.alert(
      "Delete this listing?",
      "This permanently removes the listing from Zama.",
      [
        { text: "Keep listing", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDoc(doc(db, "products", item.id));
              const files = [...(item.images || []), ...(item.video ? [item.video] : [])];
              await Promise.all(files.map(async (url) => {
                try { await deleteObject(ref(storage, url)); } catch { /* Listing is already deleted; stale files can be cleaned up later. */ }
              }));
            } catch (error: any) {
              Alert.alert("Could not delete listing", error?.message || "Please try again.");
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}>
        <ActivityIndicator size="large" color={Brand.color.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 56, paddingHorizontal: 18, paddingBottom: 16 }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 24, fontWeight: "900", color: Brand.color.onSurface }}>My Listings</Text>
          <Text style={{ marginTop: 3, color: Brand.color.onSurfaceVariant }}>{listings.length} listing{listings.length === 1 ? "" : "s"}</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push("/sell-product")}
          style={{ backgroundColor: Brand.color.primary, borderRadius: Brand.radius.full, paddingHorizontal: 15, paddingVertical: 10 }}
        >
          <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Sell item</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={listings}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 50, flexGrow: 1 }}
        ListEmptyComponent={
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32 }}>
            <Ionicons name="pricetag-outline" size={44} color={Brand.color.outline} />
            <Text style={{ marginTop: 12, fontSize: 18, fontWeight: "800", color: Brand.color.onSurface }}>No listings yet</Text>
            <Text style={{ marginTop: 6, textAlign: "center", color: Brand.color.onSurfaceVariant }}>Items you publish will appear here so you can manage them.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const sold = item.isSold === true || item.status !== "active";
          const reserved = !!item.reservedTransactionId;
          return (
            <View style={{ flexDirection: "row", backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 18, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: Brand.color.outlineVariant }}>
              {item.images?.[0] ? (
                <Image source={{ uri: item.images[0] }} style={{ width: 104, height: 112, borderRadius: 12, backgroundColor: Brand.color.surfaceContainer }} />
              ) : (
                <View style={{ width: 104, height: 112, borderRadius: 12, backgroundColor: Brand.color.surfaceContainer, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="image-outline" size={28} color={Brand.color.outline} />
                </View>
              )}
              <View style={{ flex: 1, paddingLeft: 12 }}>
                <Text numberOfLines={2} style={{ fontSize: 15, fontWeight: "800", color: Brand.color.onSurface }}>{item.title || "Untitled listing"}</Text>
                <Text style={{ marginTop: 5, fontSize: 16, fontWeight: "900", color: Brand.color.primary }}>{money(item.price)}</Text>
                <Text numberOfLines={1} style={{ marginTop: 3, color: Brand.color.onSurfaceVariant }}>{item.location || "Location not set"}</Text>
                <Text style={{ marginTop: 5, fontSize: 12, fontWeight: "800", color: reserved ? Brand.color.warning : sold ? Brand.color.outline : Brand.color.success }}>
                  {reserved ? "Reserved · transaction in progress" : sold ? "Not active" : "Active"}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 9 }}>
                  {!sold && !reserved && (
                    <>
                      <TouchableOpacity onPress={() => router.push(`/edit-listing/${item.id}` as any)} style={{ borderWidth: 1, borderColor: Brand.color.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
                        <Text style={{ color: Brand.color.primary, fontWeight: "700", fontSize: 12 }}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => markSold(item)} style={{ borderWidth: 1, borderColor: Brand.color.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
                        <Text style={{ color: Brand.color.primary, fontWeight: "700", fontSize: 12 }}>Mark sold</Text>
                      </TouchableOpacity>
                    </>
                  )}
                  <TouchableOpacity onPress={() => router.push(`/product/${item.id}` as any)} style={{ borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
                    <Text style={{ color: Brand.color.onSurfaceVariant, fontWeight: "700", fontSize: 12 }}>View</Text>
                  </TouchableOpacity>
                  {!reserved && (
                    <TouchableOpacity onPress={() => removeListing(item)} style={{ borderWidth: 1, borderColor: Brand.color.error, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
                      <Text style={{ color: Brand.color.error, fontWeight: "700", fontSize: 12 }}>Delete</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}
