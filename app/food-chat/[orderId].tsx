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

import { auth } from '../../lib/firebase';
import { sendFoodMessageRequest } from '../../lib/foodActions';
import { useOrderMessages } from '../../hooks/useOrderMessages';

import {
  useFoodOrders,
} from '../../context/FoodOrderContext';
import { Brand } from "../../constants/brand";

export default function FoodChatScreen() {
  const { orderId } =
    useLocalSearchParams();

  const { orders } =
    useFoodOrders();

  const [text, setText] =
    useState('');

  const [sending, setSending] =
    useState(false);

  const messages =
    useOrderMessages(
      typeof orderId === 'string'
        ? orderId
        : undefined
    );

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
          color={Brand.color.primary}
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

  const uid = auth.currentUser?.uid;
  const isSeller = !!uid && uid === order.sellerId;
  const otherPhone = isSeller ? order.buyerPhone : order.sellerPhone;

  const callOther =
    async () => {
      if (!otherPhone) {
        Alert.alert('No phone number available');
        return;
      }

      try {
        await Linking.openURL(
          `tel:${otherPhone}`
        );
      } catch {
        Alert.alert(
          'Call Failed'
        );
      }
    };

  // The server decides who is sending from the signed-in user, so this only
  // passes the order and the text.
  const handleSend = async () => {
    const message = text.trim();

    if (!message || sending) {
      return;
    }

    try {
      setSending(true);
      await sendFoodMessageRequest(order.id, message);
      setText('');
    } catch (error: any) {
      Alert.alert(
        'Message not sent',
        error?.message || 'Please try again.'
      );
    } finally {
      setSending(false);
    }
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
        onPress={callOther}
      >
        <Text
          style={
            styles.callButtonText
          }
        >
          {isSeller ? 'Call Buyer' : 'Call Seller'}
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

              item.senderId === uid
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
          disabled={sending}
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
      backgroundColor: Brand.color.surfaceContainerLowest,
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
        Brand.color.outlineVariant,
    },

    foodName: {
      fontSize: 24,
      fontWeight: 'bold',
    },

    status: {
      color: Brand.color.primary,
      marginTop: 8,
      fontWeight: 'bold',
      fontSize: 16,
    },

    delivery: {
      marginTop: 6,
      color: Brand.color.onSurfaceVariant,
    },

    callButton: {
      backgroundColor:
        Brand.color.success,
      margin: 15,
      padding: 15,
      borderRadius: 12,
      alignItems: 'center',
    },

    callButtonText: {
      color: Brand.color.surfaceContainerLowest,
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
        Brand.color.primary,
      alignSelf: 'flex-end',
    },

    sellerBubble: {
      backgroundColor:
        Brand.color.surfaceContainer,
      alignSelf: 'flex-start',
    },

    messageText: {
      fontSize: 16,
      color: Brand.color.onSurface,
    },

    inputContainer: {
      flexDirection: 'row',
      padding: 12,
      borderTopWidth: 1,
      borderTopColor:
        Brand.color.outlineVariant,
    },

    input: {
      flex: 1,
      backgroundColor:
        Brand.color.surfaceContainer,
      borderRadius: 12,
      paddingHorizontal: 15,
      height: 50,
    },

    sendButton: {
      backgroundColor:
        Brand.color.primary,
      marginLeft: 10,
      borderRadius: 12,
      paddingHorizontal: 20,
      justifyContent:
        'center',
      alignItems: 'center',
    },

    sendText: {
      color: Brand.color.surfaceContainerLowest,
      fontWeight: 'bold',
    },
  });