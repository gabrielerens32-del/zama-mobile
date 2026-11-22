import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

type TransactionActionResult = {
  success: boolean;
  qrCodeValue?: string;
  sellerPin?: string;
  qrExpiresAt?: number;
};

export async function runTransactionAction(
  action: string,
  transactionId: string,
  extra: Record<string, unknown> = {}
): Promise<TransactionActionResult> {
  const callable = httpsCallable<
    { action: string; transactionId: string } & Record<string, unknown>,
    TransactionActionResult
  >(functions, "manageTransaction");

  const result = await callable({ ...extra, action, transactionId });
  return result.data;
}

export async function createMarketplaceTransaction(
  productId: string,
  mode: "buy_now" | "offer",
  amount: number
): Promise<{ success: boolean; transactionId: string; status: string }> {
  const callable = httpsCallable<
    { productId: string; mode: "buy_now" | "offer"; amount: number },
    { success: boolean; transactionId: string; status: string }
  >(functions, "createMarketplaceTransaction");

  const result = await callable({ productId, mode, amount });
  return result.data;
}

export async function fetchMeetupCredentials(
  transactionId: string
): Promise<{ qrCodeValue: string; sellerPin: string; qrExpiresAt: number }> {
  const callable = httpsCallable<
    { transactionId: string },
    { qrCodeValue: string; sellerPin: string; qrExpiresAt: number }
  >(functions, "getMeetupCredentials");

  const result = await callable({ transactionId });
  return result.data;
}
