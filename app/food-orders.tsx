import {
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

export default function FoodOrdersScreen() {
  const { orders } =
    useFoodOrders();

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
        return '#ff9800';

      case 'Accepted':
        return '#2196F3';

      case 'Preparing':
        return '#9C27B0';

      case 'Ready':
        return '#4CAF50';

      case 'Delivered':
        return '#009688';

      case 'Cancelled':
        return '#F44336';

      default:
        return '#999';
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
      backgroundColor: '#fff',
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
        '#f5f5f5',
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
      color: '#fff',
      fontWeight: 'bold',
    },

    chatButton: {
      backgroundColor:
        '#ff6600',
      marginTop: 15,
      padding: 14,
      borderRadius: 12,
      alignItems: 'center',
    },

    chatText: {
      color: '#fff',
      fontWeight: 'bold',
    },
  });