import type { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

// Admin status is read from the user's profile, which clients cannot write
// (see firestore.rules). It is checked on the server for every admin action.
export async function isAdminUser(db: Firestore, uid: string): Promise<boolean> {
  const snap = await db.collection("users").doc(uid).get();
  const profile = snap.data();
  const active = profile?.accountStatus === undefined || profile.accountStatus === "active";
  return snap.exists && active && profile?.isAdmin === true;
}


// Callable endpoints use this check as well as Firestore rules. Disabled Auth
// tokens can remain valid until expiry, so checking the profile closes that
// short window for protected server actions.
export async function assertActiveUser(db: Firestore, uid: string): Promise<void> {
  const snap = await db.collection("users").doc(uid).get();
  if (snap.exists && snap.data()?.accountStatus !== undefined && snap.data()?.accountStatus !== "active") {
    throw new HttpsError("permission-denied", "This account is suspended. Contact Zama support if you believe this is a mistake.");
  }
}
