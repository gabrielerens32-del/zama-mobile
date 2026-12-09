import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import InspectionBadge from "../../components/InspectionBadge";
import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";

type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  category: string;
  location: string;
  images?: string[];
  status?: string;
  sellerId?: string;
  sellerName?: string;
  createdAt?: any;
  inspection?: { status?: string };
};

const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  All: "apps",
  Electronics: "hardware-chip",
  Books: "book",
  Clothing: "shirt",
  Furniture: "bed",
  Phones: "phone-portrait",
  Laptops: "laptop",
  Accessories: "watch",
  Food: "nutrition",
  Other: "ellipsis-horizontal",
};

const CATEGORIES = [
  "All",
  "Electronics",
  "Books",
  "Clothing",
  "Furniture",
  "Phones",
  "Laptops",
  "Accessories",
  "Other",
];

export default function MarketplaceScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userLocation, setUserLocation] = useState<string | null>(null);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);

  const fetchProducts = () => {
    const productsRef = collection(db, "products");
    const q = query(
      productsRef,
      where("status", "==", "active"),
      orderBy("createdAt", "desc")
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: Product[] = snapshot.docs.map((docItem) => ({
          id: docItem.id,
          ...(docItem.data() as Omit<Product, "id">),
        }));
        setProducts(list);
        setLoading(false);
        setRefreshing(false);
      },
      () => {
        setLoading(false);
        setRefreshing(false);
      }
    );
  };

  useEffect(() => {
    const unsubscribe = fetchProducts();
    return unsubscribe;
  }, []);

  // Shows the signed-in user's own saved location (from their real profile),
  // never a fabricated or GPS-guessed one.
  useEffect(() => {
    if (!user) {
      setUserLocation(null);
      return;
    }

    getDoc(doc(db, "users", user.uid))
      .then((snap) => {
        if (snap.exists()) {
          setUserLocation(snap.data().location || null);
        }
      })
      .catch(() => setUserLocation(null));
  }, [user?.uid]);

  // Real unread-notification indicator — backed by the notifications
  // collection Cloud Functions write to, not a fake static dot.
  useEffect(() => {
    if (!user) {
      setHasUnreadNotifications(false);
      return;
    }

    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid),
      where("read", "==", false)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setHasUnreadNotifications(!snapshot.empty);
    });

    return unsubscribe;
  }, [user?.uid]);

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      const matchesCategory =
        selectedCategory === "All" || item.category === selectedCategory;

      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.title?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.location?.toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchProducts();
  };

  const renderProduct = ({ item }: { item: Product }) => {
    const firstImage = item.images?.[0];

    return (
      <TouchableOpacity
        onPress={() =>
          router.push({
            pathname: "/product/[id]",
            params: { id: item.id },
          })
        }
        style={{
          width: "48%",
          backgroundColor: Brand.color.surfaceContainerLowest,
          borderRadius: Brand.radius.xxl,
          marginBottom: 14,
          overflow: "hidden",
          shadowColor: "#000",
          shadowOpacity: 0.05,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
        }}
      >
        <View
          style={{
            height: 130,
            backgroundColor: Brand.color.surfaceContainer,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {firstImage ? (
            <Image
              source={{ uri: firstImage }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
          ) : (
            <Ionicons
              name="image-outline"
              size={30}
              color={Brand.color.outline}
            />
          )}
        </View>

        <View style={{ padding: 12 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 15,
              fontWeight: "700",
              color: Brand.color.onSurface,
            }}
          >
            {item.title}
          </Text>

          {item.inspection?.status === "INSPECTED" && (
            <View style={{ marginTop: 4 }}>
              <InspectionBadge small />
            </View>
          )}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: 4,
              gap: 4,
            }}
          >
            <Ionicons
              name="location-outline"
              size={12}
              color={Brand.color.onSurfaceVariant}
            />
            <Text
              numberOfLines={1}
              style={{ fontSize: 12, color: Brand.color.onSurfaceVariant }}
            >
              {item.location}
            </Text>
          </View>

          <Text
            style={{
              fontSize: 18,
              fontWeight: "800",
              color: Brand.color.primary,
              marginTop: 8,
            }}
          >
            N$ {Number(item.price || 0).toFixed(2)}
          </Text>
        </View>
      </TouchableOpacity>
    );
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
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>
          Loading marketplace...
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: Brand.spacing.containerMargin,
          paddingTop: 55,
          paddingBottom: 14,
          backgroundColor: Brand.color.surfaceContainerLowest,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Image
            source={require("../../assets/images/zama-logo.png")}
            style={{ width: 34, height: 34, resizeMode: "contain" }}
          />
          <Text
            style={{
              fontSize: 20,
              fontWeight: "700",
              color: Brand.color.primary,
            }}
          >
            Home Feed
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {userLocation && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                backgroundColor: Brand.color.surfaceContainer,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: Brand.radius.full,
              }}
            >
              <Ionicons
                name="location"
                size={14}
                color={Brand.color.primary}
              />
              <Text style={{ fontSize: 12, color: Brand.color.onSurface }}>
                {userLocation}
              </Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => router.push("/notifications")}
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name="notifications-outline"
              size={22}
              color={Brand.color.onSurfaceVariant}
            />
            {hasUnreadNotifications && (
              <View
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  backgroundColor: Brand.color.error,
                }}
              />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Search */}
      <View
        style={{
          paddingHorizontal: Brand.spacing.containerMargin,
          paddingBottom: 12,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: Brand.color.surfaceContainerLowest,
            borderRadius: Brand.radius.full,
            paddingHorizontal: 14,
            height: 52,
            shadowColor: "#000",
            shadowOpacity: 0.04,
            shadowRadius: 6,
          }}
        >
          <Ionicons
            name="search"
            size={20}
            color={Brand.color.onSurfaceVariant}
          />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search items, stores..."
            placeholderTextColor={Brand.color.outline}
            style={{ flex: 1, marginLeft: 10, color: Brand.color.onSurface }}
          />
        </View>
      </View>

      {/* Categories */}
      <View style={{ marginBottom: 6 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: Brand.spacing.containerMargin,
            marginBottom: 10,
          }}
        >
          <Text
            style={{
              fontSize: 18,
              fontWeight: "700",
              color: Brand.color.onSurface,
            }}
          >
            Browse Categories
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: Brand.spacing.containerMargin,
            gap: 14,
          }}
        >
          {CATEGORIES.map((cat) => {
            const active = cat === selectedCategory;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={{ alignItems: "center", minWidth: 68 }}
              >
                <View
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: Brand.radius.xxl,
                    backgroundColor: active
                      ? Brand.color.primary
                      : Brand.color.surfaceContainerHigh,
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 6,
                  }}
                >
                  <Ionicons
                    name={CATEGORY_ICONS[cat] || "pricetag"}
                    size={26}
                    color={active ? Brand.color.onPrimary : Brand.color.primary}
                  />
                </View>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: active ? "700" : "500",
                    color: active
                      ? Brand.color.primary
                      : Brand.color.onSurfaceVariant,
                  }}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}

          {/* Real shortcut into your existing FreshFood tab — not a fake section */}
          <TouchableOpacity
            onPress={() => router.push("/(tabs)/food")}
            style={{ alignItems: "center", minWidth: 68 }}
          >
            <View
              style={{
                width: 60,
                height: 60,
                borderRadius: Brand.radius.xxl,
                backgroundColor: Brand.color.secondaryContainer,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 6,
              }}
            >
              <Ionicons
                name="fast-food"
                size={26}
                color={Brand.color.onSecondaryContainer}
              />
            </View>
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: Brand.color.onSecondaryContainer,
              }}
            >
              Fresh Food
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Listings */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{
          justifyContent: "space-between",
          paddingHorizontal: Brand.spacing.containerMargin,
        }}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 100 }}
        ListHeaderComponent={
          <Text
            style={{
              fontSize: 18,
              fontWeight: "700",
              color: Brand.color.onSurface,
              paddingHorizontal: Brand.spacing.containerMargin,
              marginBottom: 12,
            }}
          >
            {selectedCategory === "All" ? "All Listings" : selectedCategory}
          </Text>
        }
        renderItem={renderProduct}
        ListEmptyComponent={
          <View style={{ padding: 24, alignItems: "center" }}>
            <Ionicons
              name="search-outline"
              size={40}
              color={Brand.color.outline}
              style={{ marginBottom: 10 }}
            />
            <Text style={{ color: Brand.color.onSurfaceVariant }}>
              No listings found.
            </Text>
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Brand.color.primary}
          />
        }
      />
    </View>
  );
}