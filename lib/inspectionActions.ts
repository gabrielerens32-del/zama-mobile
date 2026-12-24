import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

type Result = { success: boolean; inspectionId?: string; agentId?: string };

// Every call is checked again on the server for who may do what.
export async function manageInspectionRequest(payload: Record<string, unknown>): Promise<Result> {
  const callable = httpsCallable<Record<string, unknown>, Result>(functions, "manageInspection");
  return (await callable(payload)).data;
}

export async function manageAgentRequest(payload: Record<string, unknown>): Promise<Result> {
  const callable = httpsCallable<Record<string, unknown>, Result>(functions, "manageAgent");
  return (await callable(payload)).data;
}
