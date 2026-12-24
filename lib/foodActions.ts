import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import type { FoodOrderStatus } from "../types/FoodOrder";

export async function placeFoodOrderRequest(
  foodId: string,
  quantity: number
): Promise<string> {
  const callable = httpsCallable<
    { foodId: string; quantity: number },
    { success: boolean; orderId: string }
  >(functions, "placeFoodOrder");

  const result = await callable({ foodId, quantity });
  return result.data.orderId;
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
