import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    serverTimestamp,
} from "firebase/firestore";
import { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { db } from "../lib/firebase";
import { uploadImageAsync } from "../lib/uploadImage";

import { LOCATION_OPTIONS } from "../constants/locations";
import { Brand } from "../constants/brand";

const CATEGORY_OPTIONS = [
  "Electronics",
  "Books",
  "Clothing",
  "Furniture",
  "Phones",
  "Laptops",
  "Accessories",
  "Food",
  "Other",
];


// Versioned so future wording changes don't retroactively alter what a
// seller agreed to on a past listing — the version and the exact text shown
// are stored on every product document as a timestamped record.
const SELLER_DECLARATION_VERSION = "v2";
const SELLER_DECLARATION_TEXT =
  "I have read and agree to the Zama Seller Declaration & Listing Agreement. " +
  "I confirm that the Product I am listing is permitted, that I have the right " +
  "or authorization to sell it, and that the information in my Listing is " +
  "accurate and truthful. I accept full responsibility for this listing, " +
  "including if the item is stolen or I am not its owner.";

export default function SellProduct() {
  const router = useRouter();
  const { user } = useAuth();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");

  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [university, setUniversity] = useState("");

  const [sizeInput, setSizeInput] = useState("");
  const [colorInput, setColorInput] = useState("");

  const [sizes, setSizes] = useState<string[]>([]);
  const [colors, setColors] = useState<string[]>([]);

  const [images, setImages] = useState<string[]>([]);
  const [video, setVideo] = useState<string | null>(null);

  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);

  const [loading, setLoading] = useState(false);

  const requestMediaPermissions = async () => {
    const mediaPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!mediaPermission.granted) {
      Alert.alert(
        "Permission needed",
        "Please allow gallery access so you can upload product media."
      );
      return false;
    }

    return true;
  };

  const pickImages = async () => {
    const hasPermission = await requestMediaPermissions();
    if (!hasPermission) return;

    if (images.length >= 5) {
      Alert.alert("Limit reached", "You can only upload up to 5 images.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      selectionLimit: 5 - images.length,
      quality: 0.9,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });

    if (!result.canceled && result.assets?.length) {
      const newUris = result.assets
        .map((asset) => asset.uri)
        .filter(Boolean);

      setImages((prev) => {
        const merged = [...prev, ...newUris];
        const unique = Array.from(new Set(merged));
        return unique.slice(0, 5);
      });
    }
  };

  const pickVideo = async () => {
    const hasPermission = await requestMediaPermissions();
    if (!hasPermission) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.8,
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
    });

    if (!result.canceled && result.assets?.length) {
      setVideo(result.assets[0].uri);
    }
  };

  const addSize = () => {
    const cleanSize = sizeInput.trim();

    if (!cleanSize) return;

    if (sizes.includes(cleanSize)) {
      Alert.alert("Already added", "That size is already in the list.");
      return;
    }

    setSizes((prev) => [...prev, cleanSize]);
    setSizeInput("");
  };

  const addColor = () => {
    const cleanColor = colorInput.trim();

    if (!cleanColor) return;

    if (colors.includes(cleanColor)) {
      Alert.alert("Already added", "That color is already in the list.");
      return;
    }

    setColors((prev) => [...prev, cleanColor]);
    setColorInput("");
  };

  const removeSize = (value: string) => {
    setSizes((prev) => prev.filter((item) => item !== value));
  };

  const removeColor = (value: string) => {
    setColors((prev) => prev.filter((item) => item !== value));
  };

  const removeImage = (uri: string) => {
    setImages((prev) => prev.filter((item) => item !== uri));
  };

  const removeVideo = () => {
    setVideo(null);
  };

  const containsBlockedContactInfo = (text: string) => {
    const lowerText = text.toLowerCase();

    const phonePattern = /(\+?\d[\d\s-]{6,}\d)/;
    const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

    const blockedWords = [
      "whatsapp",
      "call me",
      "text me",
      "dm me",
      "email me",
      "contact me",
      "message me",
      "reach me",
      "telegram",
      "inbox me",
      "sms me",
      "call",
      "text",
      "phone me",
      "my number",
      "my contact",
      "instagram",
      "facebook",
      "snapchat",
    ];

    const hasBlockedWord = blockedWords.some((word) =>
      lowerText.includes(word)
    );

    return phonePattern.test(text) || emailPattern.test(text) || hasBlockedWord;
  };

  const validateForm = () => {
    if (!user || user.isAnonymous) {
      Alert.alert("Account required", "Sign in or create an account before publishing a product.", [
        { text: "Not now", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/auth/login") },
      ]);
      return false;
    }

    if (
      !title.trim() ||
      !description.trim() ||
      !price.trim() ||
      !category ||
      !location
    ) {
      Alert.alert("Missing details", "Please fill in all required product details.");
      return false;
    }

    if (images.length === 0) {
      Alert.alert("Images needed", "Please upload at least one product image.");
      return false;
    }

    if (
      containsBlockedContactInfo(title) ||
      containsBlockedContactInfo(description)
    ) {
      Alert.alert(
        "Contact details not allowed",
        "Do not include phone numbers, emails, WhatsApp, or outside contact information in listings. All deals must stay inside Zama."
      );
      return false;
    }

    const parsedPrice = Number(price);

    if (Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      Alert.alert("Invalid price", "Please enter a valid price greater than zero.");
      return false;
    }

    if (parsedPrice < 1) {
      Alert.alert("Price too low", "Price must be at least N$ 1.00");
      return false;
    }

    if (!ownershipConfirmed) {
      Alert.alert(
        "Confirmation required",
        "You must accept the Seller Declaration before publishing."
      );
      return false;
    }

    return true;
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setPrice("");
    setCategory("");
    setLocation("");
    setUniversity("");
    setUniversity("");
    setSizeInput("");
    setColorInput("");
    setSizes([]);
    setColors([]);
    setImages([]);
    setVideo(null);
    setOwnershipConfirmed(false);
  };

  const handlePublish = async () => {
    const isValid = validateForm();
    if (!isValid || !user) return;

    try {
      setLoading(true);

      const parsedPrice = Number(price);
      const timestamp = Date.now();

      // Seller name comes from their real profile (display names are never
      // set with phone sign-in). It is public profile info, unlike the phone
      // number, which is deliberately never stored on a listing.
      let sellerName = "";
      try {
        const profileSnap = await getDoc(doc(db, "users", user.uid));
        if (profileSnap.exists()) {
          sellerName = profileSnap.data().fullName || "";
        }
      } catch {
        sellerName = "";
      }

      const uploadedImageUrls = await Promise.all(
        images.map((localUri, index) =>
          uploadImageAsync(
            localUri,
            `product-images/${user.uid}/${timestamp}-${index}.jpg`
          )
        )
      );

      let uploadedVideoUrl: string | null = null;
      if (video) {
        uploadedVideoUrl = await uploadImageAsync(
          video,
          `product-videos/${user.uid}/${timestamp}.mp4`
        );
      }

      await addDoc(collection(db, "products"), {
        title: title.trim(),
        description: description.trim(),
        price: parsedPrice,
        category,
        location,
        university: university.trim() || null,

        sizes,
        colors,

        images: uploadedImageUrls,
        video: uploadedVideoUrl,

        sellerId: user.uid,
        sellerName,

        // Real, timestamped legal record. If this listing is ever disputed,
        // this is the evidence that the seller actively accepted the
        // declaration, and exactly which wording they saw.
        sellerDeclarationAccepted: true,
        sellerDeclarationVersion: SELLER_DECLARATION_VERSION,
        sellerDeclarationText: SELLER_DECLARATION_TEXT,
        sellerDeclarationAcceptedAt: serverTimestamp(),

        status: "active",
        isSold: false,
        views: 0,

        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      Alert.alert("Success", "Your product has been published.");
      resetForm();
      router.replace("/(tabs)");
    } catch (error: any) {
      Alert.alert(
        "Publish failed",
        error?.message || "Something went wrong while publishing the product."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 20,
        paddingBottom: 70,
        backgroundColor: Brand.color.surfaceContainerLowest,
      }}
    >
      <Text style={{ fontSize: 28, fontWeight: "bold", marginBottom: 8 }}>
        Sell Product
      </Text>

      <Text style={{ color: Brand.color.onSurfaceVariant, marginBottom: 25 }}>
        Add your product details for the Zama marketplace
      </Text>

      <Text style={{ fontWeight: "600", marginBottom: 8 }}>Product Title</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Nike Air Force 1"
        style={{
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          padding: 12,
          borderRadius: 10,
          marginBottom: 16,
        }}
      />

      <Text style={{ fontWeight: "600", marginBottom: 8 }}>Description</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Describe the condition, brand, size, and important details"
        multiline
        style={{
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          padding: 12,
          borderRadius: 10,
          marginBottom: 8,
          minHeight: 110,
          textAlignVertical: "top",
        }}
      />

      <Text style={{ color: Brand.color.onSurfaceVariant, marginBottom: 16, fontSize: 12 }}>
        Do not add phone numbers, emails, WhatsApp, or outside contact details.
      </Text>

      <Text style={{ fontWeight: "600", marginBottom: 8 }}>Your selling price (N$)</Text>
      <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12, marginBottom: 8 }}>
        Enter the amount you want to receive. Zama adds 15% for buyers automatically.
      </Text>
      <TextInput
        value={price}
        onChangeText={setPrice}
        placeholder="e.g. 850"
        keyboardType="numeric"
        style={{
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          padding: 12,
          borderRadius: 10,
          marginBottom: 16,
        }}
      />

      <Text style={{ fontWeight: "600", marginBottom: 8 }}>Category</Text>
      <View
        style={{
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          borderRadius: 10,
          marginBottom: 16,
          overflow: "hidden",
        }}
      >
        <Picker
          selectedValue={category}
          onValueChange={(itemValue) => setCategory(itemValue)}
        >
          <Picker.Item label="Select category" value="" />
          {CATEGORY_OPTIONS.map((item) => (
            <Picker.Item key={item} label={item} value={item} />
          ))}
        </Picker>
      </View>

      <Text style={{ fontWeight: "600", marginBottom: 8 }}>Location</Text>
      <View
        style={{
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          borderRadius: 10,
          marginBottom: 22,
          overflow: "hidden",
        }}
      >
        <Picker
          selectedValue={location}
          onValueChange={(itemValue) => setLocation(itemValue)}
        >
          <Picker.Item label="Select location" value="" />
          {LOCATION_OPTIONS.map((item) => (
            <Picker.Item key={item} label={item} value={item} />
          ))}
        </Picker>
      </View>

      <Text style={{ fontWeight: "600", marginBottom: 8 }}>University (optional)</Text>
      <TextInput
        value={university}
        onChangeText={setUniversity}
        placeholder="e.g. UNAM, NUST or IUM"
        maxLength={100}
        style={{
          borderWidth: 1,
          borderColor: Brand.color.outlineVariant,
          padding: 12,
          borderRadius: 10,
          marginBottom: 22,
          color: Brand.color.onSurface,
        }}
      />

      <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 10 }}>
        Sizes
      </Text>

      <View style={{ flexDirection: "row", marginBottom: 12 }}>
        <TextInput
          value={sizeInput}
          onChangeText={setSizeInput}
          placeholder="Add size"
          style={{
            flex: 1,
            borderWidth: 1,
            borderColor: Brand.color.outlineVariant,
            padding: 12,
            borderRadius: 10,
            marginRight: 10,
          }}
        />
        <TouchableOpacity
          onPress={addSize}
          style={{
            backgroundColor: Brand.color.onSurface,
            paddingHorizontal: 18,
            justifyContent: "center",
            borderRadius: 10,
          }}
        >
          <Text style={{ color: "white", fontWeight: "600" }}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 22 }}>
        {sizes.map((size) => (
          <TouchableOpacity
            key={size}
            onPress={() => removeSize(size)}
            style={{
              backgroundColor: Brand.color.outlineVariant,
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: 20,
              marginRight: 8,
              marginBottom: 8,
            }}
          >
            <Text>{size} ✕</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 10 }}>
        Colors
      </Text>

      <View style={{ flexDirection: "row", marginBottom: 12 }}>
        <TextInput
          value={colorInput}
          onChangeText={setColorInput}
          placeholder="Add color"
          style={{
            flex: 1,
            borderWidth: 1,
            borderColor: Brand.color.outlineVariant,
            padding: 12,
            borderRadius: 10,
            marginRight: 10,
          }}
        />
        <TouchableOpacity
          onPress={addColor}
          style={{
            backgroundColor: Brand.color.onSurface,
            paddingHorizontal: 18,
            justifyContent: "center",
            borderRadius: 10,
          }}
        >
          <Text style={{ color: "white", fontWeight: "600" }}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 22 }}>
        {colors.map((color) => (
          <TouchableOpacity
            key={color}
            onPress={() => removeColor(color)}
            style={{
              backgroundColor: Brand.color.outlineVariant,
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: 20,
              marginRight: 8,
              marginBottom: 8,
            }}
          >
            <Text>{color} ✕</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 10 }}>
        Product Images
      </Text>

      <TouchableOpacity
        onPress={pickImages}
        style={{
          backgroundColor: Brand.color.outlineVariant,
          padding: 15,
          borderRadius: 10,
          marginBottom: 8,
        }}
      >
        <Text style={{ fontWeight: "600" }}>Upload up to 5 images</Text>
      </TouchableOpacity>

      <Text style={{ color: Brand.color.onSurfaceVariant, fontSize: 12, marginBottom: 14 }}>
        {images.length}/5 selected
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: 26 }}
      >
        {images.map((uri) => (
          <View key={uri} style={{ marginRight: 12, alignItems: "center" }}>
            <Image
              source={{ uri }}
              style={{
                width: 95,
                height: 95,
                borderRadius: 10,
                marginBottom: 6,
              }}
            />
            <TouchableOpacity onPress={() => removeImage(uri)}>
              <Text style={{ color: "red", fontWeight: "600" }}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>

      <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 10 }}>
        Short Video
      </Text>

      <TouchableOpacity
        onPress={pickVideo}
        style={{
          backgroundColor: Brand.color.outlineVariant,
          padding: 15,
          borderRadius: 10,
          marginBottom: 12,
        }}
      >
        <Text style={{ fontWeight: "600" }}>
          {video ? "Replace video" : "Upload one short video"}
        </Text>
      </TouchableOpacity>

      {video && (
        <View style={{ marginBottom: 26 }}>
          <Text style={{ marginBottom: 8, color: Brand.color.success }}>
            Video selected successfully
          </Text>
          <TouchableOpacity onPress={removeVideo}>
            <Text style={{ color: "red", fontWeight: "600" }}>Remove video</Text>
          </TouchableOpacity>
        </View>
      )}

      <View
        style={{
          backgroundColor: Brand.color.warningContainer,
          borderWidth: 1,
          borderColor: Brand.color.warningContainer,
          borderRadius: 12,
          padding: 14,
          marginBottom: 24,
        }}
      >
        <TouchableOpacity
          onPress={() => setOwnershipConfirmed((prev) => !prev)}
          style={{ flexDirection: "row", alignItems: "flex-start" }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: Brand.color.onWarningContainer,
              backgroundColor: ownershipConfirmed ? Brand.color.onWarningContainer : "transparent",
              alignItems: "center",
              justifyContent: "center",
              marginRight: 12,
              marginTop: 2,
            }}
          >
            {ownershipConfirmed && (
              <Ionicons name="checkmark" size={16} color={Brand.color.surfaceContainerLowest} />
            )}
          </View>

          <Text style={{ flex: 1, color: Brand.color.onWarningContainer, lineHeight: 20, fontSize: 13 }}>
            {SELLER_DECLARATION_TEXT}
          </Text>
        </TouchableOpacity>

        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 12, gap: 16 }}>
          <TouchableOpacity
            onPress={() =>
              router.push("/legal/seller-declaration" as any)
            }
          >
            <Text style={{ color: Brand.color.onWarningContainer, fontWeight: "700", fontSize: 13 }}>
              Read the full Seller Declaration
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push("/legal/prohibited-items" as any)
            }
          >
            <Text style={{ color: Brand.color.onWarningContainer, fontWeight: "700", fontSize: 13 }}>
              Prohibited Items Policy
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity
        onPress={handlePublish}
        disabled={loading}
        style={{
          backgroundColor: loading ? Brand.color.onSurfaceVariant : Brand.color.onSurface,
          padding: 16,
          borderRadius: 10,
          marginTop: 10,
          marginBottom: 20,
        }}
      >
        {loading ? (
          <ActivityIndicator color={Brand.color.surfaceContainerLowest} />
        ) : (
          <Text
            style={{
              color: "white",
              textAlign: "center",
              fontSize: 16,
              fontWeight: "700",
            }}
          >
            Publish Product
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}