export type FoodOrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'On The Way'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod =
  | 'Cash';

export type DeliveryMethod =
  | 'Pickup'
  | 'Self Delivery';

export type FoodOrder = {
  id: string;

  foodId: string;

  foodName: string;

  foodImage: string;

  quantity: number;

  totalPrice: number;

  buyerId: string;

  buyerName: string;

  buyerPhone: string;

  sellerId: string;

  sellerName: string;

  sellerPhone: string;

  paymentMethod: PaymentMethod;

  deliveryMethod: DeliveryMethod;

  status: FoodOrderStatus;

  acceptedAt?: number;

  preparingAt?: number;

  onTheWayAt?: number;

  deliveredAt?: number;

  cancelledAt?: number;

  createdAt: number;
};