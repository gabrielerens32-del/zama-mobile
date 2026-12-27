import {
    createContext,
    ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';

import {
    addDoc,
    collection,
    doc,
    onSnapshot,
    updateDoc,
} from 'firebase/firestore';

import { db } from '../lib/firebase';
import { submitFoodReviewRequest } from '../lib/foodActions';

import {
    FoodItem,
    FoodReview,
} from '../types/FoodItem';

type FoodInput = Omit<FoodItem, 'id'>;

type FoodContextType = {
  foods: FoodItem[];

  addFood: (
    food: FoodInput
  ) => Promise<void>;

  addReview: (
    foodId: string,
    review: FoodReview
  ) => Promise<void>;

  toggleAvailability: (
    foodId: string
  ) => Promise<void>;

};

const FoodContext =
  createContext<
    FoodContextType | undefined
  >(undefined);

export function FoodProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [foods, setFoods] =
    useState<FoodItem[]>([]);

  useEffect(() => {
    const unsubscribe =
      onSnapshot(
        collection(db, 'foods'),
        (snapshot) => {
          const foodData =
            snapshot.docs.map(
              (docItem) => ({
                id: docItem.id,

                ...docItem.data(),
              })
            ) as (FoodItem & { moderationStatus?: string })[];

          setFoods(foodData.filter((item) => item.moderationStatus !== "hidden"));
        }
      );

    return unsubscribe;
  }, []);

  const addFood = async (
    food: FoodInput
  ) => {
    const docRef =
      await addDoc(
        collection(
          db,
          'foods'
        ),
        {
          ...food,

          createdAt:
            Date.now(),
        }
      );

    await updateDoc(
      doc(
        db,
        'foods',
        docRef.id
      ),
      {
        id: docRef.id,
      }
    );
  };

  // Ratings are calculated on the server so one user cannot overwrite
  // another's review or set an arbitrary average.
  const addReview = async (
    foodId: string,
    review: FoodReview
  ) => {
    await submitFoodReviewRequest({
      foodId,
      rating: review.rating,
      comment: review.comment,
      userName: review.userName,
    });
  };

  const toggleAvailability =
    async (foodId: string) => {
      const food = foods.find(
        (item) => item.id === foodId
      );

      if (!food) return;

      await updateDoc(
        doc(db, 'foods', foodId),
        {
          available:
            !food.available,
        }
      );
    };

  return (
    <FoodContext.Provider
      value={{
        foods,
        addFood,
        addReview,
        toggleAvailability,
      }}
    >
      {children}
    </FoodContext.Provider>
  );
}

export function useFood() {
  const context =
    useContext(FoodContext);

  if (!context) {
    throw new Error(
      'useFood must be used inside FoodProvider'
    );
  }

  return context;
}