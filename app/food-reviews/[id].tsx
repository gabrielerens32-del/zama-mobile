import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { useEffect, useState } from 'react';

import { useLocalSearchParams } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';

import { doc, getDoc } from 'firebase/firestore';

import { useFood } from '../../context/FoodContext';
import { auth, db } from '../../lib/firebase';

export default function FoodReviewsScreen() {
  const { id } = useLocalSearchParams();

  const { foods, addReview } = useFood();

  const food = foods.find((item) => item.id === id);

  const [comment, setComment] = useState('');
  const [rating, setRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);

  // Real reviewer identity, pulled from their own profile — never a
  // hardcoded placeholder name.
  const [reviewerName, setReviewerName] = useState<string | null>(null);

  useEffect(() => {
    const loadReviewerName = async () => {
      if (!auth.currentUser) return;

      try {
        const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (snap.exists()) {
          setReviewerName(snap.data().fullName || null);
        }
      } catch {
        setReviewerName(null);
      }
    };

    loadReviewerName();
  }, []);

  if (!food) {
    return null;
  }

  const submitReview = async () => {
    if (!comment.trim()) return;

    if (!auth.currentUser) {
      Alert.alert('Login required', 'Please log in to leave a review.');
      return;
    }

    const displayName =
      reviewerName || auth.currentUser.phoneNumber || 'Zama User';

    try {
      setSubmitting(true);

      await addReview(food.id, {
        userId: auth.currentUser.uid,
        userName: displayName,
        comment: comment.trim(),
        rating,
        createdAt: Date.now(),
      });

      setComment('');
    } catch {
      Alert.alert('Error', 'Could not submit your review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Reviews</Text>

      <Text style={styles.foodName}>{food.name}</Text>

      <View style={styles.ratingRow}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity key={star} onPress={() => setRating(star)}>
            <Ionicons
              name={star <= rating ? 'star' : 'star-outline'}
              size={32}
              color="#ffaa00"
            />
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.input}
        placeholder="Write review..."
        multiline
        value={comment}
        onChangeText={setComment}
      />

      <TouchableOpacity
        style={[styles.button, submitting && { opacity: 0.7 }]}
        onPress={submitReview}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Submit Review</Text>
        )}
      </TouchableOpacity>

      <FlatList
        data={food.reviewList || []}
        keyExtractor={(item, index) =>
          `${item.userId}-${item.createdAt ?? index}`
        }
        renderItem={({ item }) => (
          <View style={styles.reviewCard}>
            <Text style={styles.user}>{item.userName}</Text>

            <View style={styles.reviewStars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Ionicons
                  key={star}
                  name={star <= item.rating ? 'star' : 'star-outline'}
                  size={16}
                  color="#ffaa00"
                />
              ))}
            </View>

            <Text style={styles.comment}>{item.comment}</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 20,
    paddingTop: 50,
  },

  title: {
    fontSize: 30,
    fontWeight: 'bold',
  },

  foodName: {
    fontSize: 22,
    marginTop: 15,
    fontWeight: 'bold',
  },

  ratingRow: {
    flexDirection: 'row',
    marginTop: 20,
    marginBottom: 20,
  },

  input: {
    backgroundColor: '#f2f2f2',
    borderRadius: 14,
    padding: 15,
    height: 120,
    textAlignVertical: 'top',
  },

  button: {
    backgroundColor: '#ff6600',
    padding: 16,
    borderRadius: 14,
    marginTop: 20,
    alignItems: 'center',
  },

  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },

  reviewCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 16,
    marginTop: 18,
    elevation: 3,
  },

  user: {
    fontWeight: 'bold',
    fontSize: 16,
  },

  reviewStars: {
    flexDirection: 'row',
    marginTop: 8,
  },

  comment: {
    marginTop: 10,
    color: '#555',
    lineHeight: 20,
  },
});