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
  onSnapshot,
} from 'firebase/firestore';

import { db } from '../lib/firebase';

export type Message = {
  id: string;

  orderId: string;

  senderId: string;

  senderRole:
    | 'buyer'
    | 'seller';

  text: string;

  createdAt: number;
};

type FoodChatContextType = {
  messages: Message[];

  sendMessage: (
    message: Omit<
      Message,
      'id' | 'createdAt'
    >
  ) => Promise<boolean>;

  getOrderMessages: (
    orderId: string
  ) => Message[];
};

const FoodChatContext =
  createContext<
    FoodChatContextType | undefined
  >(undefined);

export function FoodChatProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [messages, setMessages] =
    useState<Message[]>([]);

  useEffect(() => {
    const unsubscribe =
      onSnapshot(
        collection(
          db,
          'foodMessages'
        ),
        (snapshot) => {
          const chatData =
            snapshot.docs.map(
              (docItem) => ({
                ...docItem.data(),

                id: docItem.id,
              })
            ) as Message[];

          setMessages(chatData);
        }
      );

    return unsubscribe;
  }, []);

  const containsBlockedContent =
    (text: string) => {
      const blockedPatterns =
        [
          /\d{6,}/,

          /whatsapp/i,

          /wa.me/i,

          /instagram/i,

          /telegram/i,

          /@gmail/i,

          /facebook/i,

          /call me/i,

          /text me/i,

          /contact me/i,
        ];

      return blockedPatterns.some(
        (pattern) =>
          pattern.test(text)
      );
    };

  const sendMessage =
    async (
      message: Omit<
        Message,
        'id' | 'createdAt'
      >
    ) => {
      if (
        containsBlockedContent(
          message.text
        )
      ) {
        return false;
      }

      await addDoc(
        collection(
          db,
          'foodMessages'
        ),
        {
          ...message,

          createdAt:
            Date.now(),
        }
      );

      return true;
    };

  const getOrderMessages =
    (orderId: string) => {
      return messages.filter(
        (message) =>
          message.orderId ===
          orderId
      );
    };

  return (
    <FoodChatContext.Provider
      value={{
        messages,

        sendMessage,

        getOrderMessages,
      }}
    >
      {children}
    </FoodChatContext.Provider>
  );
}

export function useFoodChat() {
  const context =
    useContext(
      FoodChatContext
    );

  if (!context) {
    throw new Error(
      'useFoodChat must be used inside FoodChatProvider'
    );
  }

  return context;
}