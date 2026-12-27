import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { useState } from 'react';

import { router } from 'expo-router';

import { auth } from '../lib/firebase';
import { uploadImageAsync } from '../lib/uploadImage';

import { useFood } from '../context/FoodContext';

import { DeliveryOption } from '../types/FoodItem';
import { Brand } from "../constants/brand";

export default function UploadFoodScreen() {
  const { addFood } =
    useFood();

  const currentUser =
    auth.currentUser;

  const [name, setName] =
    useState('');

  const [price, setPrice] =
    useState('');

  const [category, setCategory] =
    useState('Fast Food');

  const [quantity, setQuantity] =
    useState('');

  const [images, setImages] =
    useState<string[]>([]);

  const [uploading, setUploading] =
    useState(false);

  const [delivery, setDelivery] =
    useState<DeliveryOption>(
      'Pickup'
    );

  const categories = [
    'Fast Food',
    'Traditional Food',
    'Desserts',
    'Drinks',
    'Snacks',
    'Bakery',
    'Healthy Food',
  ];

  const pickImages =
    async () => {
      const result =
        await ImagePicker.launchImageLibraryAsync(
          {
            mediaTypes:
              ImagePicker.MediaTypeOptions.Images,

            allowsMultipleSelection: true,

            selectionLimit: 5,

            quality: 0.7,
          }
        );

      if (!result.canceled) {
        const imageUris =
          result.assets.map(
            (asset) =>
              asset.uri
          );

        setImages(imageUris);
      }
    };

  const handleUpload =
    async () => {
      if (uploading) return;

      if (!currentUser?.uid || currentUser.isAnonymous) {
        Alert.alert(
          'Account required',
          'Sign in or create an account before listing food.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Sign in', onPress: () => router.push('/auth/login') },
          ]
        );
        return;
      }

      const cleanName = name.trim();
      const numericPrice = Number(price.trim());
      const numericQuantity = Number(quantity.trim());

      if (!cleanName || !price.trim() || !quantity.trim() || images.length === 0) {
        Alert.alert(
          'Missing details',
          'Add a food name, price, quantity and at least one photo before uploading.'
        );
        return;
      }

      if (cleanName.length > 100) {
        Alert.alert('Food name too long', 'Keep the food name under 100 characters.');
        return;
      }

      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        Alert.alert('Invalid price', 'Enter a price greater than N$0.');
        return;
      }

      if (!Number.isInteger(numericQuantity) || numericQuantity < 1) {
        Alert.alert('Invalid quantity', 'Enter a whole-number quantity greater than zero.');
        return;
      }

      try {
        setUploading(true);

        // Photos from the picker are files on this phone. Upload them so
        // everyone else can see them; only the stored URLs go in the listing.
        const uploadedImages =
          await Promise.all(
            images.map(
              (uri, index) =>
                uploadImageAsync(
                  uri,
                  `food-images/${currentUser.uid}/${Date.now()}-${index}.jpg`
                )
            )
          );

      await addFood({
        sellerId:
          currentUser?.uid ||
          '',

        sellerName:
          currentUser?.displayName ||
          'Seller',

        name: cleanName,

        price: numericPrice.toFixed(2),

        image: uploadedImages[0],

        images: uploadedImages,

        category,

        delivery,

        available: true,

        quantity: numericQuantity,

        rating: 0,

        reviews: 0,

        reviewList: [],

        createdAt:
          Date.now(),
      });

      router.back();
      } catch {
        Alert.alert(
          'Upload failed',
          'Could not upload your food listing. Please check your connection and try again.'
        );
      } finally {
        setUploading(false);
      }
    };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingBottom: 50,
      }}
    >
      <Text style={styles.title}>
        Upload Food
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Food name"
        value={name}
        onChangeText={setName}
      />

      <TextInput
        style={styles.input}
        placeholder="Price (N$)"
        keyboardType="numeric"
        value={price}
        onChangeText={setPrice}
      />

      <TextInput
        style={styles.input}
        placeholder="Quantity"
        keyboardType="numeric"
        value={quantity}
        onChangeText={
          setQuantity
        }
      />

      <Text style={styles.label}>
        Categories
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={
          false
        }
        style={{
          marginBottom: 20,
        }}
      >
        {categories.map(
          (item) => (
            <TouchableOpacity
              key={item}
              style={[
                styles.categoryButton,

                category ===
                  item &&
                  styles.selectedCategory,
              ]}
              onPress={() =>
                setCategory(item)
              }
            >
              <Text
                style={[
                  styles.categoryText,

                  category ===
                    item &&
                    styles.selectedCategoryText,
                ]}
              >
                {item}
              </Text>
            </TouchableOpacity>
          )
        )}
      </ScrollView>

      <Text style={styles.label}>
        Delivery Option
      </Text>

      {[
        'Pickup',
        'Self Delivery',
        'Yango',
      ].map((option) => (
        <TouchableOpacity
          key={option}
          style={[
            styles.deliveryButton,

            delivery ===
              option &&
              styles.selectedDelivery,
          ]}
          onPress={() =>
            setDelivery(
              option as DeliveryOption
            )
          }
        >
          <Text
            style={[
              styles.deliveryText,

              delivery ===
                option &&
                styles.selectedText,
            ]}
          >
            {option}
          </Text>
        </TouchableOpacity>
      ))}

      <TouchableOpacity
        style={styles.imageButton}
        onPress={pickImages}
      >
        <Text
          style={
            styles.imageButtonText
          }
        >
          Add Food Images
        </Text>
      </TouchableOpacity>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={
          false
        }
        style={{
          marginTop: 20,
        }}
      >
        {images.map(
          (image, index) => (
            <Image
              key={index}
              source={{
                uri: image,
              }}
              style={
                styles.foodImage
              }
            />
          )
        )}
      </ScrollView>

      <TouchableOpacity
        style={[
          styles.uploadButton,
          uploading && { opacity: 0.6 },
        ]}
        onPress={handleUpload}
        disabled={uploading}
      >
        <Text
          style={styles.uploadText}
        >
          {uploading
            ? 'Uploading...'
            : 'Upload Food'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Brand.color.surfaceContainerLowest,
      padding: 20,
      paddingTop: 50,
    },

    title: {
      fontSize: 30,
      fontWeight: 'bold',
      marginBottom: 25,
    },

    input: {
      backgroundColor:
        Brand.color.surfaceContainer,
      borderRadius: 12,
      paddingHorizontal: 15,
      height: 55,
      marginBottom: 15,
    },

    label: {
      fontSize: 18,
      fontWeight: 'bold',
      marginBottom: 15,
      marginTop: 10,
    },

    categoryButton: {
      backgroundColor:
        Brand.color.surfaceContainer,
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 30,
      marginRight: 10,
    },

    selectedCategory: {
      backgroundColor:
        Brand.color.primary,
    },

    categoryText: {
      color: Brand.color.onSurface,
      fontWeight: '600',
    },

    selectedCategoryText: {
      color: Brand.color.surfaceContainerLowest,
    },

    deliveryButton: {
      backgroundColor:
        Brand.color.surfaceContainer,
      padding: 15,
      borderRadius: 12,
      marginBottom: 12,
    },

    selectedDelivery: {
      backgroundColor:
        Brand.color.primary,
    },

    deliveryText: {
      fontSize: 16,
      color: Brand.color.onSurfaceVariant,
    },

    selectedText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
    },

    imageButton: {
      backgroundColor:
        Brand.color.onSurface,
      padding: 15,
      borderRadius: 12,
      marginTop: 20,
      alignItems: 'center',
    },

    imageButtonText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
    },

    foodImage: {
      width: 140,
      height: 140,
      borderRadius: 18,
      marginRight: 12,
    },

    uploadButton: {
      backgroundColor:
        Brand.color.primary,
      padding: 18,
      borderRadius: 14,
      alignItems: 'center',
      marginTop: 30,
    },

    uploadText: {
      color: Brand.color.surfaceContainerLowest,
      fontSize: 18,
      fontWeight: 'bold',
    },
  });