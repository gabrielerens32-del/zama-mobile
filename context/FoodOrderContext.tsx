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
  FoodOrder,
  FoodOrderStatus,
} from '../types/FoodOrder';

type FoodOrderContextType = {
  orders: FoodOrder[];

  placeOrder: (
    order: FoodOrder
  ) => Promise<string>;

  updateOrderStatus: (
    orderId: string,
    status: FoodOrderStatus
  ) => Promise<void>;
};

const FoodOrderContext =
  createContext<
    FoodOrderContextType | undefined
  >(undefined);

export function FoodOrderProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [orders, setOrders] =
    useState<FoodOrder[]>([]);

  useEffect(() => {
    const unsubscribe =
      onSnapshot(
        collection(
          db,
          'foodOrders'
        ),
        (snapshot) => {
          const orderData =
            snapshot.docs.map(
              (docItem) => ({
                ...docItem.data(),

                id: docItem.id,
              })
            ) as FoodOrder[];

          setOrders(orderData);
        }
      );

    return unsubscribe;
  }, []);

  const placeOrder =
    async (
      order: FoodOrder
    ) => {
      const docRef =
        await addDoc(
          collection(
            db,
            'foodOrders'
          ),
          {
            ...order,

            createdAt:
              Date.now(),
          }
        );

      await updateDoc(
        doc(
          db,
          'foodOrders',
          docRef.id
        ),
        {
          id: docRef.id,
        }
      );

      return docRef.id;
    };

  const updateOrderStatus =
    async (
      orderId: string,
      status: FoodOrderStatus
    ) => {
      await updateDoc(
        doc(
          db,
          'foodOrders',
          orderId
        ),
        {
          status,
        }
      );
    };

  return (
    <FoodOrderContext.Provider
      value={{
        orders,

        placeOrder,

        updateOrderStatus,
      }}
    >
      {children}
    </FoodOrderContext.Provider>
  );
}

export function useFoodOrders() {
  const context =
    useContext(
      FoodOrderContext
    );

  if (!context) {
    throw new Error(
      'useFoodOrders must be used inside FoodOrderProvider'
    );
  }

  return context;
}