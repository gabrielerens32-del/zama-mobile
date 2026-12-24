import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export async function respondToLookingForRequest(requestId: string, message: string): Promise<void> {
  const callable = httpsCallable<
    { requestId: string; message: string },
    { success: boolean; responseId: string; alreadyResponded: boolean }
  >(functions, "respondToLookingFor");
  await callable({ requestId, message });
}
