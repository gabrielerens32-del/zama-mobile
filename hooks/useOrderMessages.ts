import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from '../lib/firebase';

export type Message = {
  id: string;
  orderId: string;
  senderId: string;
  senderRole: 'buyer' | 'seller';
  text: string;
  createdAt: number;
};

// Listens to the messages of ONE order. Security rules only allow the buyer
// and seller of that order to read it, so this must never be a
// whole-collection listener.
export function useOrderMessages(orderId: string | undefined) {
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    if (!orderId) {
      setMessages([]);
      return;
    }

    return onSnapshot(
      query(
        collection(db, 'foodOrders', orderId, 'messages'),
        orderBy('createdAt', 'asc')
      ),
      (snapshot) =>
        setMessages(
          snapshot.docs.map((docItem) => ({
            ...(docItem.data() as object),
            id: docItem.id,
          })) as Message[]
        ),
      () => setMessages([])
    );
  }, [orderId]);

  return messages;
}
