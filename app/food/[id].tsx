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

import { auth } from '../../lib/firebase';

import { useFood } from '../../context/FoodContext';

import {
  useFoodOrders,
} from '../../context/FoodOrderContext';

export default function FoodDetailsScreen() {
  const { id } =
    useLocalSearchParams();

  const { foods, reduceStock } =
    useFood();

  const { placeOrder } =
    useFoodOrders();

  const currentUser =
    auth.currentUser;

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
          await placeOrder({
            foodId: food.id,

            foodName:
              food.name,

            foodImage:
              food.image,

            quantity: 1,

            totalPrice:
              numericPrice,

            buyerId:
              currentUser?.uid ||
              '',

            buyerName:
              currentUser?.displayName ||
              'Buyer',

            buyerPhone:
              '0812345678',

            sellerId:
              food.sellerId,

            sellerName:
              food.sellerName,

            sellerPhone:
              food.sellerPhone ||
              '0812345678',

            paymentMethod:
              'Cash',

            deliveryMethod:
              food.delivery,

            status:
              'Pending',

            createdAt:
              Date.now(),
          } as any);

        await reduceStock(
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
          ⭐ {food.rating} (
          {food.reviews}{' '}
          reviews)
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
      backgroundColor: '#fff',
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
      color: '#777',
      fontSize: 16,
    },

    price: {
      fontSize: 28,
      fontWeight: 'bold',
      color: '#ff6600',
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
        '#ff6600',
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
      color: '#fff',
      fontWeight: 'bold',
      fontSize: 18,
    },
  });