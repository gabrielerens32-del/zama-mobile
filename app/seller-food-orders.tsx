import {
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { useRouter } from 'expo-router';

import { auth } from '../lib/firebase';

import {
  useFoodOrders,
} from '../context/FoodOrderContext';

import {
  FoodOrderStatus,
} from '../types/FoodOrder';
import { confirmFoodPaymentRequest } from '../lib/foodActions';
import { Brand } from "../constants/brand";

export default function SellerFoodOrdersScreen() {
  const router = useRouter();

  const currentUser =
    auth.currentUser;

  const {
    orders,
    updateOrderStatus,
  } = useFoodOrders();

  const sellerOrders =
    orders.filter(
      (order) =>
        order.sellerId ===
        currentUser?.uid
    );

  const confirmPayment = async (orderId: string) => {
    try {
      await confirmFoodPaymentRequest(orderId);
      Alert.alert("Payment confirmed", "The order is now marked as paid.");
    } catch (error: any) {
      Alert.alert("Could not confirm payment", error?.message || "Please try again.");
    }
  };

  const updateStatus =
    async (
      orderId: string,
      status: FoodOrderStatus
    ) => {
      try {
        await updateOrderStatus(orderId, status);
      } catch (error: any) {
        Alert.alert('Could not update order', error?.message || 'Please try again.');
      }
    };

  const nextStatus = (
    status: FoodOrderStatus,
    deliveryMethod: string
  ) => {
    switch (status) {
      case 'Pending':
        return 'Accepted';

      case 'Accepted':
        return 'Preparing';

      case 'Preparing':
        return 'Ready';

      case 'Ready':
        // Pickup orders can be completed as soon as the buyer collects them.
        // Delivery orders move through the in-transit status first.
        return deliveryMethod === 'Pickup' ? 'Delivered' : 'On The Way';

      case 'On The Way':
        return 'Delivered';

      default:
        return null;
    }
  };

  const nextButtonText = (
    status: FoodOrderStatus,
    deliveryMethod: string
  ) => {
    switch (status) {
      case 'Pending':
        return 'Accept Order';

      case 'Accepted':
        return 'Start Preparing';

      case 'Preparing':
        return 'Mark Ready';

      case 'Ready':
        return deliveryMethod === 'Pickup' ? 'Confirm Pickup' : 'Mark On The Way';

      case 'On The Way':
        return 'Mark Delivered';

      default:
        return null;
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Seller Orders
      </Text>

      <FlatList
        data={sellerOrders}
        keyExtractor={(item) =>
          item.id
        }
        ListEmptyComponent={
          <View
            style={
              styles.emptyContainer
            }
          >
            <Text
              style={
                styles.emptyText
              }
            >
              No orders yet
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const next =
            nextStatus(
              item.status,
              item.deliveryMethod
            );

          const buttonText =
            nextButtonText(
              item.status,
              item.deliveryMethod
            );

          return (
            <View
              style={
                styles.card
              }
            >
              <Image
                source={{
                  uri:
                    item.foodImage,
                }}
                style={
                  styles.image
                }
              />

              <View
                style={
                  styles.info
                }
              >
                <Text
                  style={
                    styles.foodName
                  }
                >
                  {
                    item.foodName
                  }
                </Text>

                <Text
                  style={
                    styles.customer
                  }
                >
                  Customer:{' '}
                  {
                    item.buyerName
                  }
                </Text>

                <Text
                  style={
                    styles.price
                  }
                >
                  N${Number(item.totalPrice).toFixed(2)} · Qty {item.quantity}
                </Text>

                <Text
                  style={
                    styles.delivery
                  }
                >
                  {
                    item.deliveryMethod
                  }
                </Text>

                <Text style={styles.status}>{item.status}</Text>
                <Text style={styles.paymentStatus}>Payment: {item.paymentMethod} · {item.paymentStatus === "paid" ? "Confirmed" : item.paymentStatus === "buyer_marked_paid" ? "Buyer reported payment — verify receipt" : item.paymentStatus === "cash_due" || (!item.paymentStatus && item.paymentMethod === "Cash") ? "Cash due" : "Awaiting payment"}</Text>
                {item.paymentReference ? <Text style={styles.paymentStatus}>Reference: {item.paymentReference}</Text> : null}
                {!["Cancelled", "Delivered"].includes(item.status) && (item.paymentStatus === "cash_due" || item.paymentStatus === "buyer_marked_paid") ? (
                  <TouchableOpacity style={styles.paymentButton} onPress={() => confirmPayment(item.id)}>
                    <Text style={styles.buttonText}>{item.paymentMethod === "Cash" ? "Confirm cash received" : "Confirm payment received"}</Text>
                  </TouchableOpacity>
                ) : null}

                {item.status !== 'Cancelled' && (
                  <TouchableOpacity
                    style={styles.chatButton}
                    onPress={() =>
                      router.push(
                        `/food-chat/${item.id}`
                      )
                    }
                  >
                    <Text style={styles.chatButtonText}>
                      Chat with buyer
                    </Text>
                  </TouchableOpacity>
                )}

                {next &&
                  buttonText && (
                    <TouchableOpacity
                      style={
                        styles.button
                      }
                      onPress={() =>
                        updateStatus(
                          item.id,
                          next
                        )
                      }
                    >
                      <Text
                        style={
                          styles.buttonText
                        }
                      >
                        {
                          buttonText
                        }
                      </Text>
                    </TouchableOpacity>
                  )}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor:
        Brand.color.surfaceContainerLowest,
      paddingTop: 55,
    },

    title: {
      fontSize: 28,
      fontWeight: 'bold',
      marginHorizontal: 20,
      marginBottom: 20,
    },

    emptyContainer: {
      marginTop: 120,
      alignItems:
        'center',
    },

    emptyText: {
      fontSize: 18,
      color: Brand.color.outline,
    },

    card: {
      backgroundColor:
        Brand.color.surfaceContainerLowest,
      marginHorizontal: 15,
      marginBottom: 18,
      borderRadius: 18,
      overflow: 'hidden',
      elevation: 3,
    },

    image: {
      width: '100%',
      height: 220,
    },

    info: {
      padding: 15,
    },

    foodName: {
      fontSize: 22,
      fontWeight: 'bold',
    },

    customer: {
      marginTop: 8,
      color: Brand.color.onSurfaceVariant,
      fontSize: 16,
    },

    price: {
      marginTop: 8,
      fontSize: 20,
      fontWeight: 'bold',
      color: Brand.color.primary,
    },

    delivery: {
      marginTop: 8,
      fontSize: 16,
      color: Brand.color.onSurfaceVariant,
    },

    paymentStatus: { marginTop: 8, color: Brand.color.onSurfaceVariant, fontWeight: '600' },
    paymentButton: { backgroundColor: Brand.color.success, marginTop: 12, padding: 13, borderRadius: 10, alignItems: 'center' },
    status: {
      marginTop: 10,
      fontSize: 17,
      fontWeight: 'bold',
      color: Brand.color.success,
    },

    button: {
      backgroundColor:
        Brand.color.primary,
      marginTop: 18,
      padding: 15,
      borderRadius: 12,
      alignItems: 'center',
    },

    buttonText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
      fontSize: 16,
    },

    chatButton: {
      marginTop: 14,
      padding: 13,
      borderRadius: 12,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: Brand.color.primary,
    },

    chatButtonText: {
      color: Brand.color.primary,
      fontWeight: 'bold',
      fontSize: 15,
    },
  });