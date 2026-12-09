import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

type WalletAdminPayload =
  | { action: "releaseEscrow"; transactionId: string }
  | {
      action: "recordPayout" | "recordDebtPayment";
      sellerId: string;
      amount: number;
      reference: string;
      requestId: string;
    };

// Administrator-only. Every call is checked again on the server.
export async function runWalletAdminAction(payload: WalletAdminPayload): Promise<void> {
  const callable = httpsCallable<WalletAdminPayload, { success: boolean }>(functions, "manageWallet");
  await callable(payload);
}

// A fresh id per button press. The server refuses a repeat of the same id, so
// a double tap or a retry can never pay or record the same thing twice.
export function newRequestId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `r-${Date.now().toString(36)}-${random}`;
}
