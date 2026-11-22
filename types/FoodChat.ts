export type MessageSenderRole =
  | 'buyer'
  | 'seller';

export type FoodMessage = {
  id: string;

  orderId: string;

  senderId: string;

  senderName: string;

  senderRole: MessageSenderRole;

  text: string;

  createdAt: number;
};