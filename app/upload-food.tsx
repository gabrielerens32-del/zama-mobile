import {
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

import { useFood } from '../context/FoodContext';

import { DeliveryOption } from '../types/FoodItem';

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

            quality: 1,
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
      if (
        !name ||
        !price ||
        !quantity ||
        images.length === 0
      ) {
        return;
      }

      await addFood({
        sellerId:
          currentUser?.uid ||
          '',

        sellerName:
          currentUser?.displayName ||
          'Seller',

        sellerPhone:
          '0812345678',

        name,

        price,

        image: images[0],

        images,

        category,

        delivery,

        available: true,

        quantity:
          Number(quantity),

        rating: 5,

        reviews: 0,

        reviewList: [],

        createdAt:
          Date.now(),
      });

      router.back();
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
        placeholder="Price"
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
        style={styles.uploadButton}
        onPress={handleUpload}
      >
        <Text
          style={styles.uploadText}
        >
          Upload Food
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#fff',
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
        '#f2f2f2',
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
        '#f2f2f2',
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 30,
      marginRight: 10,
    },

    selectedCategory: {
      backgroundColor:
        '#ff6600',
    },

    categoryText: {
      color: '#333',
      fontWeight: '600',
    },

    selectedCategoryText: {
      color: '#fff',
    },

    deliveryButton: {
      backgroundColor:
        '#f2f2f2',
      padding: 15,
      borderRadius: 12,
      marginBottom: 12,
    },

    selectedDelivery: {
      backgroundColor:
        '#ff6600',
    },

    deliveryText: {
      fontSize: 16,
      color: '#444',
    },

    selectedText: {
      color: '#fff',
      fontWeight: 'bold',
    },

    imageButton: {
      backgroundColor:
        '#222',
      padding: 15,
      borderRadius: 12,
      marginTop: 20,
      alignItems: 'center',
    },

    imageButtonText: {
      color: '#fff',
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
        '#ff6600',
      padding: 18,
      borderRadius: 14,
      alignItems: 'center',
      marginTop: 30,
    },

    uploadText: {
      color: '#fff',
      fontSize: 18,
      fontWeight: 'bold',
    },
  });