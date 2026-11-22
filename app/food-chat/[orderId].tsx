import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useState } from 'react';

import {
  useLocalSearchParams,
} from 'expo-router';

import {
  useFoodChat,
} from '../../context/FoodChatContext';

import {
  useFoodOrders,
} from '../../context/FoodOrderContext';

export default function FoodChatScreen() {
  const { orderId } =
    useLocalSearchParams();

  const { orders } =
    useFoodOrders();

  const {
    sendMessage,
    getOrderMessages,
  } = useFoodChat();

  const [text, setText] =
    useState('');

  const order = orders.find(
    (item) =>
      item.id === orderId
  );

  // WAIT FOR REALTIME FIREBASE SYNC
  if (!order) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          size="large"
          color="#ff6600"
        />

        <Text
          style={
            styles.loadingText
          }
        >
          Loading order...
        </Text>
      </View>
    );
  }

  const messages =
    getOrderMessages(
      order.id
    );

  const callSeller =
    async () => {
      try {
        await Linking.openURL(
          `tel:${order.sellerPhone}`
        );
      } catch {
        Alert.alert(
          'Call Failed'
        );
      }
    };

  const handleSend = () => {
    if (!text.trim()) {
      return;
    }

    const success =
      sendMessage({
        orderId: order.id,

        senderId:
          order.buyerId,

        senderRole:
          'buyer',

        text,
      });

    if (!success) {
      Alert.alert(
        'Blocked Message',
        'Contact details are not allowed.'
      );

      return;
    }

    setText('');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text
          style={
            styles.foodName
          }
        >
          {order.foodName}
        </Text>

        <Text
          style={
            styles.status
          }
        >
          {order.status}
        </Text>

        <Text
          style={
            styles.delivery
          }
        >
          Delivery:{' '}
          {
            order.deliveryMethod
          }
        </Text>
      </View>

      <TouchableOpacity
        style={styles.callButton}
        onPress={callSeller}
      >
        <Text
          style={
            styles.callButtonText
          }
        >
          Call Seller
        </Text>
      </TouchableOpacity>

      <FlatList
        data={messages}
        keyExtractor={(item) =>
          item.id
        }
        contentContainerStyle={{
          padding: 15,
        }}
        renderItem={({ item }) => (
          <View
            style={[
              styles.messageBubble,

              item.senderRole ===
              'buyer'
                ? styles.buyerBubble
                : styles.sellerBubble,
            ]}
          >
            <Text
              style={
                styles.messageText
              }
            >
              {item.text}
            </Text>
          </View>
        )}
      />

      <View
        style={
          styles.inputContainer
        }
      >
        <TextInput
          style={styles.input}
          placeholder="Type message..."
          value={text}
          onChangeText={setText}
        />

        <TouchableOpacity
          style={
            styles.sendButton
          }
          onPress={handleSend}
        >
          <Text
            style={
              styles.sendText
            }
          >
            Send
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#fff',
    },

    loading: {
      flex: 1,
      justifyContent:
        'center',
      alignItems:
        'center',
    },

    loadingText: {
      marginTop: 15,
      fontSize: 16,
    },

    header: {
      padding: 20,
      paddingTop: 55,
      borderBottomWidth: 1,
      borderBottomColor:
        '#eee',
    },

    foodName: {
      fontSize: 24,
      fontWeight: 'bold',
    },

    status: {
      color: '#ff6600',
      marginTop: 8,
      fontWeight: 'bold',
      fontSize: 16,
    },

    delivery: {
      marginTop: 6,
      color: '#666',
    },

    callButton: {
      backgroundColor:
        '#4CAF50',
      margin: 15,
      padding: 15,
      borderRadius: 12,
      alignItems: 'center',
    },

    callButtonText: {
      color: '#fff',
      fontWeight: 'bold',
      fontSize: 16,
    },

    messageBubble: {
      maxWidth: '75%',
      padding: 14,
      borderRadius: 16,
      marginBottom: 12,
    },

    buyerBubble: {
      backgroundColor:
        '#ff6600',
      alignSelf: 'flex-end',
    },

    sellerBubble: {
      backgroundColor:
        '#f2f2f2',
      alignSelf: 'flex-start',
    },

    messageText: {
      fontSize: 16,
      color: '#000',
    },

    inputContainer: {
      flexDirection: 'row',
      padding: 12,
      borderTopWidth: 1,
      borderTopColor:
        '#eee',
    },

    input: {
      flex: 1,
      backgroundColor:
        '#f2f2f2',
      borderRadius: 12,
      paddingHorizontal: 15,
      height: 50,
    },

    sendButton: {
      backgroundColor:
        '#ff6600',
      marginLeft: 10,
      borderRadius: 12,
      paddingHorizontal: 20,
      justifyContent:
        'center',
      alignItems: 'center',
    },

    sendText: {
      color: '#fff',
      fontWeight: 'bold',
    },
  });