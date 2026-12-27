import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { router } from 'expo-router';

import { auth } from '../lib/firebase';

import {
  useFoodOrders,
} from '../context/FoodOrderContext';
import { Brand } from "../constants/brand";

export default function FoodOrdersScreen() {
  const { orders, updateOrderStatus } = useFoodOrders();

  const currentUser =
    auth.currentUser;

  const buyerOrders =
    orders.filter(
      (order) =>
        order.buyerId ===
        currentUser?.uid
    );

  const getStatusColor = (
    status: string
  ) => {
    switch (status) {
      case 'Pending':
        return Brand.color.warning;

      case 'Accepted':
        return Brand.color.primary;

      case 'Preparing':
        return Brand.color.primary;

      case 'On The Way':
        return Brand.color.primary;

      case 'Ready':
        return Brand.color.success;

      case 'Delivered':
        return Brand.color.primary;

      case 'Cancelled':
        return Brand.color.error;

      default:
        return Brand.color.outline;
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        My Food Orders
      </Text>

      <FlatList
        data={buyerOrders}
        keyExtractor={(item) =>
          item.id
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text
              style={
                styles.foodName
              }
            >
              {item.foodName}
            </Text>

            <Text>
              Seller:{' '}
              {item.sellerName}
            </Text>

            <Text>
              Quantity:{' '}
              {item.quantity}
            </Text>

            <Text>
              Payment:{' '}
              {
                item.paymentMethod
              }
            </Text>

            <Text>
              Delivery:{' '}
              {
                item.deliveryMethod
              }
            </Text>

            <Text>
              Total: N$
              {item.totalPrice}
            </Text>

            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    getStatusColor(
                      item.status
                    ),
                },
              ]}
            >
              <Text
                style={
                  styles.statusText
                }
              >
                {item.status}
              </Text>
            </View>

            {item.status === 'Pending' && (
              <TouchableOpacity style={[styles.chatButton, { backgroundColor: Brand.color.error }]} onPress={() => Alert.alert('Cancel this order?', 'You can cancel only while the seller has not accepted it.', [
                { text: 'Keep order', style: 'cancel' },
                { text: 'Cancel order', style: 'destructive', onPress: async () => {
                  try { await updateOrderStatus(item.id, 'Cancelled'); }
                  catch (error: any) { Alert.alert('Could not cancel order', error?.message || 'Please try again.'); }
                } },
              ])}>
                <Text style={styles.chatText}>Cancel pending order</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={
                styles.chatButton
              }
              onPress={() =>
                router.push(
                  `/food-chat/${item.id}`
                )
              }
            >
              <Text
                style={
                  styles.chatText
                }
              >
                Open Order
              </Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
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
      marginBottom: 20,
    },

    card: {
      backgroundColor:
        Brand.color.surfaceContainerLow,
      padding: 16,
      borderRadius: 16,
      marginBottom: 15,
    },

    foodName: {
      fontSize: 20,
      fontWeight: 'bold',
      marginBottom: 8,
    },

    statusBadge: {
      marginTop: 14,
      paddingVertical: 8,
      borderRadius: 10,
      alignItems: 'center',
    },

    statusText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
    },

    chatButton: {
      backgroundColor:
        Brand.color.primary,
      marginTop: 15,
      padding: 14,
      borderRadius: 12,
      alignItems: 'center',
    },

    chatText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
    },
  });