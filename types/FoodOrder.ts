export type FoodOrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'On The Way'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod =
  | 'Cash'
  | 'Pay2Cell'
  | 'EasyWallet'
  | 'BlueVoucher'
  | 'EFT';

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

  paymentDetails?: { number?: string; bankName?: string; accountName?: string; accountNumber?: string; branchCode?: string } | null;

  paymentStatus: "cash_due" | "awaiting_payment" | "buyer_marked_paid" | "paid";

  paymentReference?: string | null;
  paidAt?: number | null;

  deliveryMethod: DeliveryMethod;

  status: FoodOrderStatus;

  acceptedAt?: number;

  preparingAt?: number;

  onTheWayAt?: number;

  deliveredAt?: number;

  cancelledAt?: number;

  createdAt: number;
};