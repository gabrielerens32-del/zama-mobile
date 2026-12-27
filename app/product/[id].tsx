import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import InspectionSection from "../../components/InspectionSection";
import MarketplaceNotice from "../../components/MarketplaceNotice";
import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase";
import { createMarketplaceTransaction as createMarketplaceTransactionCall } from "../../lib/transactionActions";

type Product = {
  id: string;
  title: string;
  description: string;
  price: number;
  category: string;
  location: string;
  images?: string[];
  video?: string | null;
  sellerId?: string;
  sellerPhone?: string;
  sellerName?: string;
  status?: string;
  moderationStatus?: string;
  isSold?: boolean;
  inspection?: { status?: string; inspectionId?: string; minorIssues?: number; majorIssues?: number };
};

const MIN_NEGOTIATION_PERCENT = 0.5;

const REPORT_REASONS = [
  "Counterfeit or fake item",
  "Suspected stolen item",
  "Prohibited or illegal item",
  "Misleading listing",
  "Scam or fraud attempt",
  "Other",
];

export default function ProductDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [product, setProduct] = useState<Product | null>(null);
  const [offerPrice, setOfferPrice] = useState("");
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);
  const [sendingOffer, setSendingOffer] = useState(false);

  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [reportDetails, setReportDetails] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    const loadProduct = async () => {
      if (!id) {
        Alert.alert("Error", "Missing product ID.");
        router.back();
        return;
      }

      try {
        setLoading(true);

        const productRef = doc(db, "products", String(id));
        const productSnap = await getDoc(productRef);

        if (!productSnap.exists()) {
          Alert.alert("Not found", "This product no longer exists.");
          router.back();
          return;
        }

        const data = productSnap.data() as Omit<Product, "id">;
        if (data.moderationStatus === "hidden") {
          Alert.alert("Listing unavailable", "This listing is no longer available.");
          router.back();
          return;
        }

        setProduct({
          id: productSnap.id,
          ...data,
        });
      } catch (error) {
        Alert.alert("Error", "Failed to load product.");
      } finally {
        setLoading(false);
      }
    };

    loadProduct();
  }, [id, router]);

  const minimumOffer = useMemo(() => {
    if (!product?.price) return 0;
    return Number(product.price) * MIN_NEGOTIATION_PERCENT;
  }, [product]);

  const createTransaction = async ({
    mode,
    amount,
  }: {
    mode: "buy_now" | "offer";
    amount: number;
  }) => {
    if (!user || user.isAnonymous) {
      Alert.alert("Account required", "Sign in or create an account to buy or make an offer.", [
        { text: "Not now", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/auth/login") },
      ]);
      return;
    }

    if (!product) {
      Alert.alert("Error", "Product not loaded.");
      return;
    }

    if (product.isSold || product.status !== "active") {
      Alert.alert("Unavailable", "This product is no longer available.");
      return;
    }

    if (product.sellerId && user.uid === product.sellerId) {
      Alert.alert("Not allowed", "You cannot buy or negotiate your own product.");
      return;
    }

    const created = await createMarketplaceTransactionCall(
      product.id,
      mode,
      Number(amount)
    );

    router.push({
      pathname: "/transaction/[id]",
      params: { id: created.transactionId },
    });
  };

  const handleBuyNow = async () => {
    if (!product) return;

    try {
      setBuying(true);
      await createTransaction({
        mode: "buy_now",
        amount: Number(product.price),
      });
    } catch (error) {
      Alert.alert("Error", "Could not start this purchase.");
    } finally {
      setBuying(false);
    }
  };

  const handleSendOffer = async () => {
    if (!product) return;

    const parsedOffer = Number(offerPrice);

    if (!offerPrice.trim()) {
      Alert.alert("Missing offer", "Please enter your offer amount.");
      return;
    }

    if (Number.isNaN(parsedOffer)) {
      Alert.alert("Invalid offer", "Please enter a valid number.");
      return;
    }

    if (parsedOffer <= 0) {
      Alert.alert("Invalid offer", "Offer must be greater than zero.");
      return;
    }

    if (parsedOffer > Number(product.price)) {
      Alert.alert("Invalid offer", "Offer cannot be higher than the listed price.");
      return;
    }

    if (parsedOffer < minimumOffer) {
      Alert.alert(
        "Offer too low",
        `Lowest allowed offer for now is N$ ${minimumOffer.toFixed(2)}`
      );
      return;
    }

    try {
      setSendingOffer(true);
      await createTransaction({
        mode: "offer",
        amount: parsedOffer,
      });
    } catch (error) {
      Alert.alert("Error", "Could not send your offer.");
    } finally {
      setSendingOffer(false);
    }
  };

  const openReportModal = () => {
    if (!user || user.isAnonymous) {
      Alert.alert("Account required", "Sign in or create an account to report a listing.", [
        { text: "Not now", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/auth/login") },
      ]);
      return;
    }
    setSelectedReason(null);
    setReportDetails("");
    setReportModalVisible(true);
  };

  const submitReport = async () => {
    if (!user || !product) return;

    if (!selectedReason) {
      Alert.alert("Select a reason", "Please choose a reason for this report.");
      return;
    }

    try {
      setSubmittingReport(true);

      await addDoc(collection(db, "reports"), {
        reporterId: user.uid,
        targetType: "product",
        targetId: product.id,
        targetTitle: product.title,
        targetSellerId: product.sellerId || "",
        reason: selectedReason,
        details: reportDetails.trim(),
        status: "open",
        createdAt: serverTimestamp(),
      });

      setReportModalVisible(false);
      Alert.alert(
        "Report submitted",
        "Thank you — our team will review this listing."
      );
    } catch (error) {
      Alert.alert("Error", "Could not submit your report. Please try again.");
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: Brand.color.background,
        }}
      >
        <ActivityIndicator size="large" color={Brand.color.primary} />
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>
          Loading product...
        </Text>
      </View>
    );
  }

  if (!product) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: Brand.color.background,
          padding: 20,
        }}
      >
        <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 16 }}>
          Product not found.
        </Text>
      </View>
    );
  }

  const firstImage = product.images?.[0];
  const isOwnProduct = !!user && !!product.sellerId && user.uid === product.sellerId;

  return (
    <>
      <ScrollView
        contentContainerStyle={{
          backgroundColor: Brand.color.background,
          paddingBottom: 40,
        }}
      >
        <View
          style={{
            height: 320,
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
              size={40}
              color={Brand.color.outline}
            />
          )}

          <TouchableOpacity
            onPress={() => router.back()}
            style={{
              position: "absolute",
              top: 55,
              left: Brand.spacing.containerMargin,
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: Brand.color.surfaceContainerLowest,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: Brand.color.onSurface,
              shadowOpacity: 0.1,
              shadowRadius: 6,
            }}
          >
            <Ionicons name="arrow-back" size={20} color={Brand.color.onSurface} />
          </TouchableOpacity>

          {!isOwnProduct && (
            <TouchableOpacity
              onPress={openReportModal}
              style={{
                position: "absolute",
                top: 55,
                right: Brand.spacing.containerMargin,
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: Brand.color.surfaceContainerLowest,
                alignItems: "center",
                justifyContent: "center",
                shadowColor: Brand.color.onSurface,
                shadowOpacity: 0.1,
                shadowRadius: 6,
              }}
            >
              <Ionicons name="flag-outline" size={19} color={Brand.color.error} />
            </TouchableOpacity>
          )}
        </View>

        <View style={{ padding: 18 }}>
          <Text
            style={{
              fontSize: 26,
              fontWeight: "800",
              color: Brand.color.onSurface,
            }}
          >
            {product.title}
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: 8,
              gap: 6,
            }}
          >
            <View
              style={{
                backgroundColor: Brand.color.surfaceContainer,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: Brand.radius.full,
              }}
            >
              <Text style={{ fontSize: 12, color: Brand.color.onSurfaceVariant }}>
                {product.category}
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 3,
              }}
            >
              <Ionicons
                name="location-outline"
                size={13}
                color={Brand.color.onSurfaceVariant}
              />
              <Text style={{ fontSize: 12, color: Brand.color.onSurfaceVariant }}>
                {product.location}
              </Text>
            </View>
          </View>

          <Text
            style={{
              marginTop: 14,
              fontSize: 30,
              fontWeight: "900",
              color: Brand.color.primary,
            }}
          >
            N$ {(isOwnProduct
              ? Number(product.price)
              : Number(product.price) + Math.round(Number(product.price) * 0.15 * 100) / 100
            ).toFixed(2)}
          </Text>

          <InspectionSection
            productId={product.id}
            category={product.category}
            sellerId={product.sellerId}
            isSold={product.isSold}
            inspection={product.inspection}
          />

          <MarketplaceNotice />

          <Text
            style={{
              marginTop: 16,
              fontSize: 15,
              lineHeight: 22,
              color: Brand.color.onSurfaceVariant,
            }}
          >
            {product.description}
          </Text>

          {product.sellerName ? (
            <View
              style={{
                marginTop: 18,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                backgroundColor: Brand.color.surfaceContainerLow,
                padding: 12,
                borderRadius: Brand.radius.xl,
              }}
            >
              <Ionicons
                name="person-circle-outline"
                size={22}
                color={Brand.color.primary}
              />
              <Text style={{ color: Brand.color.onSurface, fontWeight: "600" }}>
                {product.sellerName}
              </Text>
            </View>
          ) : null}

          {isOwnProduct && (
            <View
              style={{
                marginTop: 20,
                backgroundColor: Brand.color.secondaryContainer,
                borderRadius: Brand.radius.xl,
                padding: 14,
              }}
            >
              <Text style={{ color: Brand.color.onSecondaryContainer, fontWeight: "600" }}>
                This is your own listing. You cannot buy or negotiate your own product.
              </Text>
            </View>
          )}

          {!isOwnProduct && (
            <>
              <View
                style={{
                  marginTop: 24,
                  backgroundColor: Brand.color.surfaceContainerLowest,
                  borderRadius: Brand.radius.xxl,
                  padding: 16,
                  shadowColor: Brand.color.onSurface,
                  shadowOpacity: 0.05,
                  shadowRadius: 8,
                }}
              >
                <Text
                  style={{
                    fontSize: 18,
                    fontWeight: "700",
                    color: Brand.color.onSurface,
                  }}
                >
                  Buy now
                </Text>

                <Text
                  style={{
                    marginTop: 8,
                    color: Brand.color.onSurfaceVariant,
                    lineHeight: 20,
                  }}
                >
                  The displayed price includes Zama's 15% marketplace fee. Payment and handover confirmation will stay inside Zama.
                </Text>

                <TouchableOpacity
                  onPress={handleBuyNow}
                  disabled={buying}
                  style={{
                    marginTop: 18,
                    height: 52,
                    borderRadius: Brand.radius.full,
                    backgroundColor: Brand.color.primary,
                    justifyContent: "center",
                    alignItems: "center",
                    opacity: buying ? 0.7 : 1,
                  }}
                >
                  {buying ? (
                    <ActivityIndicator color={Brand.color.onPrimary} />
                  ) : (
                    <Text
                      style={{
                        color: Brand.color.onPrimary,
                        fontWeight: "700",
                        fontSize: 16,
                      }}
                    >
                      Buy Now for N$ {(Number(product.price) + Math.round(Number(product.price) * 0.15 * 100) / 100).toFixed(2)}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              <View
                style={{
                  marginTop: 18,
                  backgroundColor: Brand.color.surfaceContainerLowest,
                  borderRadius: Brand.radius.xxl,
                  padding: 16,
                  shadowColor: Brand.color.onSurface,
                  shadowOpacity: 0.05,
                  shadowRadius: 8,
                }}
              >
                <Text
                  style={{
                    fontSize: 18,
                    fontWeight: "700",
                    color: Brand.color.onSurface,
                  }}
                >
                  Negotiate price
                </Text>

                <Text
                  style={{
                    marginTop: 8,
                    color: Brand.color.onSurfaceVariant,
                    lineHeight: 20,
                  }}
                >
                  Send your offer. The seller can accept it, reject it, or send you a
                  counter-offer.
                </Text>

                <TextInput
                  value={offerPrice}
                  onChangeText={setOfferPrice}
                  placeholder="Your offer (seller price) in N$"
                  placeholderTextColor={Brand.color.outline}
                  keyboardType="numeric"
                  style={{
                    marginTop: 14,
                    borderWidth: 1,
                    borderColor: Brand.color.outlineVariant,
                    borderRadius: Brand.radius.xl,
                    paddingHorizontal: 14,
                    height: 52,
                    backgroundColor: Brand.color.background,
                    color: Brand.color.onSurface,
                  }}
                />

                <Text style={{ marginTop: 8, color: Brand.color.onSurfaceVariant, fontSize: 12 }}>
                  {offerPrice.trim() && Number.isFinite(Number(offerPrice)) && Number(offerPrice) > 0
                    ? `Total for you including Zama's 15% fee: N$ ${(Number(offerPrice) + Math.round(Number(offerPrice) * 0.15 * 100) / 100).toFixed(2)}`
                    : "Zama adds 15% to your offer if the seller accepts."}
                </Text>
                <Text
                  style={{
                    marginTop: 8,
                    color: Brand.color.outline,
                    fontSize: 12,
                  }}
                >
                  Lowest allowed offer right now: N$ {minimumOffer.toFixed(2)}
                </Text>

                <TouchableOpacity
                  onPress={handleSendOffer}
                  disabled={sendingOffer}
                  style={{
                    marginTop: 16,
                    height: 52,
                    borderRadius: Brand.radius.full,
                    backgroundColor: Brand.color.secondary,
                    justifyContent: "center",
                    alignItems: "center",
                    opacity: sendingOffer ? 0.7 : 1,
                  }}
                >
                  {sendingOffer ? (
                    <ActivityIndicator color={Brand.color.onSecondary} />
                  ) : (
                    <Text
                      style={{
                        color: Brand.color.onSecondary,
                        fontWeight: "700",
                        fontSize: 16,
                      }}
                    >
                      Send Offer
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={reportModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setReportModalVisible(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.4)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: Brand.color.surfaceContainerLowest,
              borderTopLeftRadius: Brand.radius.xxl,
              borderTopRightRadius: Brand.radius.xxl,
              padding: 20,
              paddingBottom: 34,
              maxHeight: "85%",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <Text
                style={{ fontSize: 18, fontWeight: "800", color: Brand.color.onSurface }}
              >
                Report this listing
              </Text>
              <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                <Ionicons name="close" size={24} color={Brand.color.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            <ScrollView>
              {REPORT_REASONS.map((reason) => {
                const active = selectedReason === reason;
                return (
                  <TouchableOpacity
                    key={reason}
                    onPress={() => setSelectedReason(reason)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      borderRadius: Brand.radius.xl,
                      backgroundColor: active
                        ? Brand.color.secondaryContainer
                        : "transparent",
                      marginBottom: 6,
                    }}
                  >
                    <Ionicons
                      name={active ? "radio-button-on" : "radio-button-off"}
                      size={20}
                      color={active ? Brand.color.primary : Brand.color.outline}
                      style={{ marginRight: 10 }}
                    />
                    <Text style={{ color: Brand.color.onSurface, fontSize: 14 }}>
                      {reason}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <Text
                style={{
                  marginTop: 12,
                  marginBottom: 6,
                  fontSize: 12,
                  fontWeight: "600",
                  color: Brand.color.onSurfaceVariant,
                  textTransform: "uppercase",
                }}
              >
                Additional details (optional)
              </Text>
              <TextInput
                value={reportDetails}
                onChangeText={setReportDetails}
                placeholder="Anything else we should know?"
                placeholderTextColor={Brand.color.outline}
                multiline
                style={{
                  borderWidth: 1,
                  borderColor: Brand.color.outlineVariant,
                  borderRadius: Brand.radius.xl,
                  padding: 12,
                  minHeight: 80,
                  textAlignVertical: "top",
                  color: Brand.color.onSurface,
                  marginBottom: 16,
                }}
              />

              <TouchableOpacity
                onPress={submitReport}
                disabled={submittingReport}
                style={{
                  height: 52,
                  borderRadius: Brand.radius.full,
                  backgroundColor: Brand.color.error,
                  justifyContent: "center",
                  alignItems: "center",
                  opacity: submittingReport ? 0.7 : 1,
                }}
              >
                {submittingReport ? (
                  <ActivityIndicator color={Brand.color.onError} />
                ) : (
                  <Text
                    style={{
                      color: Brand.color.onError,
                      fontWeight: "700",
                      fontSize: 15,
                    }}
                  >
                    Submit Report
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}