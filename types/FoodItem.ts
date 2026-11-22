export type DeliveryOption =
  | 'Pickup'
  | 'Self Delivery'
  | 'Yango';

export type FoodReview = {
  userId: string;

  userName: string;

  comment: string;

  rating: number;

  createdAt: number;
};

export type FoodItem = {
  id: string;

  sellerId: string;

  sellerName: string;

  sellerPhone?: string;

  name: string;

  image: string;

  images?: string[];

  category: string;

  price: string;

  delivery: DeliveryOption;

  available: boolean;

  quantity: number;

  rating: number;

  reviews: number;

  reviewList: FoodReview[];

  createdAt: number;
};