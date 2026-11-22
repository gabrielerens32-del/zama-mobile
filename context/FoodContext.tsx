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

  reduceStock: (
    foodId: string,
    amount: number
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
            ) as FoodItem[];

          setFoods(foodData);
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

  const addReview = async (
    foodId: string,
    review: FoodReview
  ) => {
    const food = foods.find(
      (item) => item.id === foodId
    );

    if (!food) return;

    const reviews =
      food.reviewList || [];

    const updatedReviews = [
      ...reviews,
      review,
    ];

    const averageRating =
      updatedReviews.reduce(
        (sum, item) =>
          sum + item.rating,
        0
      ) /
      updatedReviews.length;

    await updateDoc(
      doc(db, 'foods', foodId),
      {
        reviewList:
          updatedReviews,

        reviews:
          updatedReviews.length,

        rating: Number(
          averageRating.toFixed(
            1
          )
        ),
      }
    );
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

  const reduceStock = async (
    foodId: string,
    amount: number
  ) => {
    const food = foods.find(
      (item) => item.id === foodId
    );

    if (!food) return;

    const newQuantity =
      food.quantity - amount;

    await updateDoc(
      doc(db, 'foods', foodId),
      {
        quantity:
          newQuantity,

        available:
          newQuantity > 0,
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
        reduceStock,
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