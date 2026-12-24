import type { Firestore } from "firebase-admin/firestore";

// Admin status is read from the user's profile, which clients cannot write
// (see firestore.rules). It is checked on the server for every admin action.
export async function isAdminUser(db: Firestore, uid: string): Promise<boolean> {
  const snap = await db.collection("users").doc(uid).get();
  return snap.exists && snap.data()?.isAdmin === true;
}
