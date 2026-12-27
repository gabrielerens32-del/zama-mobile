import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useEffect, useState } from 'react';

import {
  router,
  useLocalSearchParams,
} from 'expo-router';


import { useFood } from '../../context/FoodContext';

import {
  useFoodOrders,
} from '../../context/FoodOrderContext';
import { Brand } from "../../constants/brand";
import { getFoodPaymentOptionsRequest } from "../../lib/foodActions";
import type { FoodPaymentMethod } from "../../lib/foodActions";
import { useAuth } from "../../context/AuthContext";

export default function FoodDetailsScreen() {
  const { id } =
    useLocalSearchParams();

  const { foods } =
    useFood();

  const { placeOrder } =
    useFoodOrders();
  const { user } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [ordering, setOrdering] = useState(false);

  const food = foods.find((item) => item.id === id);
  const [paymentMethods, setPaymentMethods] = useState<FoodPaymentMethod[]>(["Cash"]);
  const [paymentMethod, setPaymentMethod] = useState<FoodPaymentMethod>("Cash");

  useEffect(() => {
    let active = true;
    if (!food?.id) return;
    getFoodPaymentOptionsRequest(food.id)
      .then((methods) => {
        if (!active) return;
        const available: FoodPaymentMethod[] = methods.length ? methods : ["Cash"];
        setPaymentMethods(available);
        setPaymentMethod((current) => available.includes(current) ? current : available[0]);
      })
      .catch(() => {
        if (active) { setPaymentMethods(["Cash"]); setPaymentMethod("Cash"); }
      });
    return () => { active = false; };
  }, [food?.id]);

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
        if (ordering) return;
        if (
          food.quantity < quantity
        ) {
          Alert.alert(
            'Out Of Stock',
            'This item is unavailable.'
          );

          return;
        }

        setOrdering(true);
        const orderId = await placeOrder(food.id, quantity, paymentMethod);
        router.push("/food-orders");
      } catch (error) {
        console.log(error);

        Alert.alert(
          'Order Error',
          error instanceof Error ? error.message : 'Please check your connection and try again.'
        );
      } finally {
        setOrdering(false);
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

        <Text style={styles.info}>Stock: {food.quantity}</Text>

        <View style={styles.quantityRow}>
          <Text style={styles.quantityLabel}>Quantity</Text>
          <View style={styles.quantityControls}>
            <TouchableOpacity accessibilityLabel="Decrease quantity" disabled={quantity <= 1} style={[styles.quantityButton, quantity <= 1 && styles.disabledButton]} onPress={() => setQuantity((current) => Math.max(1, current - 1))}>
              <Text style={styles.quantityButtonText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.quantityValue}>{quantity}</Text>
            <TouchableOpacity accessibilityLabel="Increase quantity" disabled={quantity >= Math.min(Number(food.quantity) || 0, 20)} style={[styles.quantityButton, quantity >= Math.min(Number(food.quantity) || 0, 20) && styles.disabledButton]} onPress={() => setQuantity((current) => Math.min(Math.min(Number(food.quantity) || 0, 20), current + 1))}>
              <Text style={styles.quantityButtonText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.totalPrice}>Order total: N${(numericPrice * quantity).toFixed(2)}</Text>
        <Text style={styles.quantityLabel}>Choose payment method</Text>
        <View style={styles.paymentMethods}>
          {paymentMethods.map((method) => (
            <TouchableOpacity key={method} style={[styles.paymentOption, paymentMethod === method && styles.paymentOptionSelected]} onPress={() => setPaymentMethod(method)}>
              <Text style={[styles.paymentOptionText, paymentMethod === method && styles.paymentOptionTextSelected]}>{method}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.cashNote}>Pay the seller directly using the selected method. Zama does not collect Food payments. Food commission is 0%.</Text>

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
          disabled={!food.available || ordering || Number(food.quantity) < 1}
          onPress={
            handleCashOrder
          }
        >
          <Text
            style={
              styles.orderButtonText
            }
          >
            {ordering ? "Placing order…" : "Place Food Order"}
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
    quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22 },
    paymentMethods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    paymentOption: { borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 13 },
    paymentOptionSelected: { backgroundColor: Brand.color.primary, borderColor: Brand.color.primary },
    paymentOptionText: { color: Brand.color.onSurface, fontWeight: '600' },
    paymentOptionTextSelected: { color: Brand.color.surfaceContainerLowest },
    quantityLabel: { fontSize: 16, fontWeight: '600' },
    quantityControls: { flexDirection: 'row', alignItems: 'center', gap: 18 },
    quantityButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: Brand.color.primary, alignItems: 'center', justifyContent: 'center' },
    quantityButtonText: { color: Brand.color.surfaceContainerLowest, fontSize: 24, fontWeight: '700' },
    quantityValue: { minWidth: 20, textAlign: 'center', fontSize: 18, fontWeight: '700' },
    totalPrice: { marginTop: 14, fontSize: 20, fontWeight: '800', color: Brand.color.primary },
    cashNote: { marginTop: 8, color: Brand.color.onSurfaceVariant, lineHeight: 20 },

    orderButtonText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
      fontSize: 18,
    },
  });