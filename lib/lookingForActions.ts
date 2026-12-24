import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export type CreateLookingForInput = {
  title: string;
  description: string;
  category: string;
  location: string;
  university: string;
  maxPrice: number | null;
};

export async function createLookingForRequest(input: CreateLookingForInput): Promise<void> {
  const callable = httpsCallable<CreateLookingForInput, { success: boolean; requestId: string }>(
    functions,
    "createLookingForRequest"
  );
  await callable(input);
}

export async function respondToLookingForRequest(requestId: string, message: string, productId: string): Promise<void> {
  const callable = httpsCallable<
    { requestId: string; message: string; productId: string },
    { success: boolean; responseId: string; alreadyResponded: boolean }
  >(functions, "respondToLookingFor");
  await callable({ requestId, message, productId });
}
