import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { assertActiveUser } from "./adminAuth";

const MAX_MESSAGE_LENGTH = 500;
const MIN_MESSAGE_INTERVAL_MS = 1500;

// Chat exists to coordinate an order. Contact details are blocked so a sale
// cannot be taken off the platform. This runs on the server because a check
// that only runs in the app can be bypassed by anyone.
export function containsBlockedContent(text: string): boolean {
  const lower = text.toLowerCase();

  // Phone numbers, including ones spaced or dotted to dodge a simple check
  // ("081 234 5678", "081.234.5678", "+264 81 234 5678").
  const joinedDigits = lower.replace(/(?<=\d)[\s.\-()](?=[\d(+])/g, "");
  if (/\d{7,}/.test(joinedDigits)) return true;

  // Links and email addresses.
  if (/https?:\/\/|www\./.test(lower)) return true;
  if (/[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}/.test(lower)) return true;

  // Other platforms and "contact me" phrasing, matched with spacing and
  // punctuation removed so "what s app" or "w.h.a.t.s.a.p.p" do not slip by.
  const compact = lower.replace(/[^a-z0-9]/g, "");
  const blockedWords = [
    "whatsapp",
    "whatsap",
    "instagram",
    "telegram",
    "facebook",
    "messenger",
    "snapchat",
    "tiktok",
    "callme",
    "textme",
    "contactme",
    "phonenumber",
    "mynumber",
    "dmme",
  ];
  if (blockedWords.some((word) => compact.includes(word))) return true;
  return /\bwa\.?me\b|\bt\.me\b/.test(lower);
}

export function createFoodChat(db: Firestore) {
  const sendFoodMessage = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to send a message.");
    }
    await assertActiveUser(db, request.auth!.uid);
    const uid = request.auth.uid;

    const orderId = typeof request.data?.orderId === "string" ? request.data.orderId.trim() : "";
    if (!orderId) {
      throw new HttpsError("invalid-argument", "Order ID is required.");
    }
    const text = typeof request.data?.text === "string" ? request.data.text.trim() : "";
    if (!text) {
      throw new HttpsError("invalid-argument", "Type a message first.");
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
      throw new HttpsError("invalid-argument", `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);
    }
    if (containsBlockedContent(text)) {
      throw new HttpsError("failed-precondition", "Contact details are not allowed in chat.");
    }

    const orderRef = db.collection("foodOrders").doc(orderId);
    const messageRef = db.collection(`foodOrders/${orderId}/messages`).doc();

    await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new HttpsError("not-found", "Order not found.");
      }
      const order = orderSnap.data()!;

      // The sender and their role come from who is signed in, never from the
      // request, so nobody can post as the other party.
      const senderRole =
        order.buyerId === uid ? "buyer" : order.sellerId === uid ? "seller" : null;
      if (!senderRole) {
        throw new HttpsError("permission-denied", "You are not part of this order.");
      }
      if (order.status === "Cancelled") {
        throw new HttpsError("failed-precondition", "This order was cancelled, so chat is closed.");
      }

      const now = Date.now();
      if (order.lastMessageBy === uid && now - Number(order.lastMessageAt || 0) < MIN_MESSAGE_INTERVAL_MS) {
        throw new HttpsError("resource-exhausted", "You are sending messages too quickly.");
      }

      tx.create(messageRef, {
        orderId,
        senderId: uid,
        senderRole,
        text,
        createdAt: now,
        serverTime: FieldValue.serverTimestamp(),
      });
      tx.update(orderRef, { lastMessageAt: now, lastMessageBy: uid });
    });

    return { success: true };
  });

  return { sendFoodMessage };
}
