import type { Firestore } from "firebase-admin/firestore";

// Admin status is read from the user's profile, which clients cannot write.
// Developer account provisioning is restricted to the protected activation callable.
export async function isAdminUser(db: Firestore, uid: string): Promise<boolean> {
  const snap = await db.collection("users").doc(uid).get();
  return snap.exists && snap.data()?.isAdmin === true;
}
