import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  TextInput,
} from 'react-native';

import { useState } from 'react';

import { router } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { useFood } from '../../context/FoodContext';

import { useFavoriteFood } from '../../context/FavoriteFoodContext';
import { Brand } from "../../constants/brand";

export default function FoodScreen() {
  const { foods } = useFood();

  const {
    toggleFavorite,
    isFavorite,
  } = useFavoriteFood();

  const [search, setSearch] =
    useState('');

  const [menuVisible, setMenuVisible] =
    useState(false);

  const [
    selectedCategory,
    setSelectedCategory,
  ] = useState('All');

  const categories = [
    'All',
    'Fast Food',
    'Traditional Food',
    'Desserts',
    'Drinks',
    'Snacks',
    'Bakery',
    'Healthy Food',
  ];

  const filteredFoods =
    foods.filter((food) => {
      const matchesSearch =
        food.name
          .toLowerCase()
          .includes(
            search.toLowerCase()
          );

      const matchesCategory =
        selectedCategory === 'All'
          ? true
          : food.category ===
            selectedCategory;

      return (
        matchesSearch &&
        matchesCategory
      );
    });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>
          Fresh Food
        </Text>

        <TouchableOpacity
          onPress={() =>
            setMenuVisible(
              !menuVisible
            )
          }
        >
          <Ionicons
            name="menu"
            size={28}
            color={Brand.color.onSurface}
          />
        </TouchableOpacity>
      </View>

      {menuVisible && (
        <View style={styles.menu}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() =>
              router.push(
                '/upload-food' as any
              )
            }
          >
            <Text
              style={styles.menuText}
            >
              Sell Food
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() =>
              router.push(
                '/food-orders' as any
              )
            }
          >
            <Text
              style={styles.menuText}
            >
              My Orders
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/seller-food-orders' as any)}>
            <Text style={styles.menuText}>Seller Dashboard</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/seller-food-payments' as any)}>
            <Text style={styles.menuText}>Food Payment Settings</Text>
          </TouchableOpacity>
        </View>
      )}

      <TextInput
        placeholder="Search food..."
        style={styles.searchInput}
        value={search}
        onChangeText={setSearch}
      />

      <View
        style={styles.categories}
      >
        {categories.map(
          (category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.categoryButton,

                selectedCategory ===
                  category &&
                  styles.activeCategory,
              ]}
              onPress={() =>
                setSelectedCategory(
                  category
                )
              }
            >
              <Text
                style={[
                  styles.categoryText,

                  selectedCategory ===
                    category &&
                    styles.activeCategoryText,
                ]}
              >
                {category}
              </Text>
            </TouchableOpacity>
          )
        )}
      </View>

      <FlatList
        data={filteredFoods}
        keyExtractor={(item) =>
          item.id
        }
        showsVerticalScrollIndicator={
          false
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() =>
              router.push(
                `/food/${item.id}` as any
              )
            }
          >
            <Image
              source={{
                uri: item.image,
              }}
              style={styles.image}
            />

            <TouchableOpacity
              style={
                styles.favoriteButton
              }
              onPress={() =>
                toggleFavorite(
                  item.id
                )
              }
            >
              <Ionicons
                name={
                  isFavorite(
                    item.id
                  )
                    ? 'heart'
                    : 'heart-outline'
                }
                size={24}
                color="red"
              />
            </TouchableOpacity>

            <View
              style={styles.content}
            >
              <Text style={styles.name}>
                {item.name}
              </Text>

              <Text
                style={styles.price}
              >
                {item.price}
              </Text>

              <View
                style={styles.ratingRow}
              >
                <Ionicons
                  name="star"
                  size={16}
                  color={Brand.color.warning}
                />

                <Text
                  style={
                    styles.rating
                  }
                >
                  {item.reviews > 0
                    ? `${item.rating} (${item.reviews})`
                    : 'New'}
                </Text>
              </View>

              <Text
                style={styles.delivery}
              >
                {item.delivery}
              </Text>

              <Text
                style={[
                  styles.availability,

                  !item.available &&
                    styles.soldOut,
                ]}
              >
                {item.available
                  ? 'Available'
                  : 'Sold Out'}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Brand.color.surfaceContainerLowest,
    padding: 16,
    paddingTop: 50,
  },

  header: {
    flexDirection: 'row',
    justifyContent:
      'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },

  title: {
    fontSize: 30,
    fontWeight: 'bold',
  },

  menu: {
    backgroundColor: Brand.color.surfaceContainerLowest,
    borderRadius: 14,
    padding: 10,
    elevation: 5,
    marginBottom: 15,
  },

  menuItem: {
    paddingVertical: 14,
  },

  menuText: {
    fontSize: 16,
    fontWeight: '600',
  },

  searchInput: {
    backgroundColor: Brand.color.surfaceContainer,
    borderRadius: 12,
    paddingHorizontal: 15,
    height: 50,
    marginBottom: 15,
  },

  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 15,
  },

  categoryButton: {
    backgroundColor: Brand.color.surfaceContainer,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
    marginBottom: 10,
  },

  activeCategory: {
    backgroundColor: Brand.color.primary,
  },

  categoryText: {
    color: Brand.color.onSurfaceVariant,
  },

  activeCategoryText: {
    color: Brand.color.surfaceContainerLowest,
    fontWeight: 'bold',
  },

  card: {
    backgroundColor: Brand.color.surfaceContainerLowest,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 18,
    elevation: 4,
  },

  image: {
    width: '100%',
    height: 220,
  },

  favoriteButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    backgroundColor: Brand.color.surfaceContainerLowest,
    borderRadius: 20,
    padding: 6,
  },

  content: {
    padding: 15,
  },

  name: {
    fontSize: 22,
    fontWeight: 'bold',
  },

  price: {
    fontSize: 20,
    color: 'green',
    fontWeight: 'bold',
    marginTop: 8,
  },

  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },

  rating: {
    marginLeft: 5,
    color: Brand.color.onSurfaceVariant,
  },

  delivery: {
    marginTop: 10,
    color: Brand.color.primary,
    fontWeight: '600',
  },

  availability: {
    marginTop: 8,
    color: Brand.color.success,
    fontWeight: 'bold',
  },

  soldOut: {
    color: Brand.color.error,
  },
});