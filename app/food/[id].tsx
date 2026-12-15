import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  router,
  useLocalSearchParams,
} from 'expo-router';


import { useFood } from '../../context/FoodContext';

import {
  useFoodOrders,
} from '../../context/FoodOrderContext';
import { Brand } from "../../constants/brand";
import { useAuth } from "../../context/AuthContext";

export default function FoodDetailsScreen() {
  const { id } =
    useLocalSearchParams();

  const { foods } =
    useFood();

  const { placeOrder } =
    useFoodOrders();
  const { user } = useAuth();

  const food = foods.find(
    (item) => item.id === id
  );

  if (!food) {
    return (
      <View style={styles.center}>
        <Text>
          Food not found
        </Text>
      </View>
    );
  }

  const numericPrice =
    Number(
      String(
        food.price
      ).replace('N$', '')
    );

  const handleCashOrder =
    async () => {
      if (!user || user.isAnonymous) {
        Alert.alert("Account required", "Sign in or create an account to place a food order.", [
          { text: "Not now", style: "cancel" },
          { text: "Sign in", onPress: () => router.push("/auth/login") },
        ]);
        return;
      }

      try {
        if (
          food.quantity <= 0
        ) {
          Alert.alert(
            'Out Of Stock',
            'This item is unavailable.'
          );

          return;
        }

        const orderId =
          await placeOrder(
            food.id,
            1
          );

        setTimeout(() => {
          router.push(
            `/food-chat/${orderId}`
          );
        }, 1000);
      } catch (error) {
        console.log(error);

        Alert.alert(
          'Order Error',
          'Something went wrong while placing the order.'
        );
      }
    };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingBottom: 50,
      }}
    >
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={
          false
        }
      >
        {(food.images ||
          [food.image]
        ).map(
          (
            image,
            index
          ) => (
            <Image
              key={index}
              source={{
                uri: image,
              }}
              style={
                styles.image
              }
            />
          )
        )}
      </ScrollView>

      <View style={styles.content}>
        <Text style={styles.name}>
          {food.name}
        </Text>

        <Text
          style={styles.category}
        >
          {food.category}
        </Text>

        <Text
          style={styles.price}
        >
          N$
          {numericPrice}
        </Text>

        <Text
          style={styles.info}
        >
          Seller:{' '}
          {
            food.sellerName
          }
        </Text>

        <Text
          style={styles.info}
        >
          Delivery:{' '}
          {food.delivery}
        </Text>

        <Text
          style={styles.info}
        >
          Stock:{' '}
          {food.quantity}
        </Text>

        <Text
          style={styles.info}
        >
          {food.reviews > 0
            ? `⭐ ${food.rating} (${food.reviews} ${
                food.reviews === 1
                  ? 'review'
                  : 'reviews'
              })`
            : '⭐ New · no reviews yet'}
        </Text>

        {!food.available && (
          <Text
            style={
              styles.outOfStock
            }
          >
            Out Of Stock
          </Text>
        )}

        <TouchableOpacity
          style={[
            styles.orderButton,

            !food.available &&
              styles.disabledButton,
          ]}
          disabled={
            !food.available
          }
          onPress={
            handleCashOrder
          }
        >
          <Text
            style={
              styles.orderButtonText
            }
          >
            Order With Cash
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Brand.color.surfaceContainerLowest,
    },

    center: {
      flex: 1,
      justifyContent:
        'center',
      alignItems:
        'center',
    },

    image: {
      width: 400,
      height: 320,
    },

    content: {
      padding: 20,
    },

    name: {
      fontSize: 30,
      fontWeight: 'bold',
    },

    category: {
      marginTop: 8,
      color: Brand.color.onSurfaceVariant,
      fontSize: 16,
    },

    price: {
      fontSize: 28,
      fontWeight: 'bold',
      color: Brand.color.primary,
      marginTop: 18,
    },

    info: {
      marginTop: 12,
      fontSize: 16,
    },

    outOfStock: {
      marginTop: 15,
      color: 'red',
      fontWeight: 'bold',
      fontSize: 16,
    },

    orderButton: {
      backgroundColor:
        Brand.color.primary,
      padding: 18,
      borderRadius: 14,
      alignItems:
        'center',
      marginTop: 30,
    },

    disabledButton: {
      opacity: 0.5,
    },

    orderButtonText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
      fontSize: 18,
    },
  });