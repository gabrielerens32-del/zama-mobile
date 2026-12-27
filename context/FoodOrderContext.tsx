import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';

import { auth, db } from '../lib/firebase';
import {
  placeFoodOrderRequest,
  updateFoodOrderStatusRequest,
} from '../lib/foodActions';
import type { FoodPaymentMethod } from '../lib/foodActions';

import {
  FoodOrder,
  FoodOrderStatus,
} from '../types/FoodOrder';

type FoodOrderContextType = {
  orders: FoodOrder[];

  placeOrder: (
    foodId: string,
    quantity: number,
    paymentMethod: FoodPaymentMethod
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

  const [uid, setUid] =
    useState<string | null>(
      auth.currentUser?.uid ?? null
    );

  useEffect(() => {
    return auth.onAuthStateChanged(
      (user) => setUid(user && !user.isAnonymous ? user.uid : null)
    );
  }, []);

  // Firestore rules do not filter results, so the queries must themselves
  // be limited to orders the signed-in user is part of (as buyer or seller).
  useEffect(() => {
    if (!uid) {
      setOrders([]);
      return;
    }

    let asBuyer: FoodOrder[] = [];
    let asSeller: FoodOrder[] = [];

    const publish = () => {
      const merged = new Map<string, FoodOrder>();
      [...asBuyer, ...asSeller].forEach(
        (order) => merged.set(order.id, order)
      );
      setOrders(Array.from(merged.values()));
    };

    const toOrders = (
      docs: { id: string; data: () => unknown }[]
    ) =>
      docs.map((docItem) => ({
        ...(docItem.data() as object),
        id: docItem.id,
      })) as FoodOrder[];

    const unsubBuyer = onSnapshot(
      query(
        collection(db, 'foodOrders'),
        where('buyerId', '==', uid)
      ),
      (snapshot) => {
        asBuyer = toOrders(snapshot.docs);
        publish();
      }
    );

    const unsubSeller = onSnapshot(
      query(
        collection(db, 'foodOrders'),
        where('sellerId', '==', uid)
      ),
      (snapshot) => {
        asSeller = toOrders(snapshot.docs);
        publish();
      }
    );

    return () => {
      unsubBuyer();
      unsubSeller();
    };
  }, [uid]);

  // The server reads the price and stock from the food listing, so the
  // client only says which food and how many.
  const placeOrder = async (
    foodId: string,
    quantity: number,
    paymentMethod: FoodPaymentMethod
  ) => placeFoodOrderRequest(foodId, quantity, paymentMethod);

  const updateOrderStatus = async (
    orderId: string,
    status: FoodOrderStatus
  ) => updateFoodOrderStatusRequest(orderId, status);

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