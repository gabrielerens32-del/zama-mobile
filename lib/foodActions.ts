import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import type { FoodOrderStatus } from "../types/FoodOrder";

export type FoodPaymentMethod = "Cash" | "Pay2Cell" | "EasyWallet" | "BlueVoucher" | "EFT";

export async function getFoodPaymentOptionsRequest(foodId: string): Promise<FoodPaymentMethod[]> {
  const callable = httpsCallable<{ foodId: string }, { methods: FoodPaymentMethod[] }>(functions, "getFoodPaymentOptions");
  const result = await callable({ foodId });
  return result.data.methods;
}

export async function placeFoodOrderRequest(
  foodId: string,
  quantity: number,
  paymentMethod: FoodPaymentMethod
): Promise<string> {
  const callable = httpsCallable<
    { foodId: string; quantity: number; paymentMethod: FoodPaymentMethod },
    { success: boolean; orderId: string }
  >(functions, "placeFoodOrder");

  const result = await callable({ foodId, quantity, paymentMethod });
  return result.data.orderId;
}

export async function markFoodPaymentSentRequest(orderId: string, reference?: string): Promise<void> {
  const callable = httpsCallable<{ orderId: string; reference?: string }, { success: boolean }>(functions, "markFoodPaymentSent");
  await callable({ orderId, reference });
}

export async function confirmFoodPaymentRequest(orderId: string): Promise<void> {
  const callable = httpsCallable<{ orderId: string }, { success: boolean }>(functions, "confirmFoodPayment");
  await callable({ orderId });
}

export async function updateFoodOrderStatusRequest(
  orderId: string,
  status: FoodOrderStatus
): Promise<void> {
  const callable = httpsCallable<
    { orderId: string; status: FoodOrderStatus },
    { success: boolean }
  >(functions, "updateFoodOrderStatus");

  await callable({ orderId, status });
}

export async function submitFoodReviewRequest(review: {
  foodId: string;
  rating: number;
  comment: string;
  userName: string;
}): Promise<void> {
  const callable = httpsCallable<typeof review, { success: boolean }>(
    functions,
    "submitFoodReview"
  );

  await callable(review);
}

export async function sendFoodMessageRequest(
  orderId: string,
  text: string
): Promise<void> {
  const callable = httpsCallable<
    { orderId: string; text: string },
    { success: boolean }
  >(functions, "sendFoodMessage");

  await callable({ orderId, text });
}
