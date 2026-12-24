import type { Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { containsBlockedContent } from "./foodChat";
import { notifyUser, type Notice } from "./notifications";

type Notifier = (db: Firestore, userId: string, notice: Notice) => Promise<void>;

const MAX_RESPONSE_LENGTH = 500;

export function createLookingFor(db: Firestore, sendNotice: Notifier = notifyUser) {
  const respondToLookingFor = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to respond to a request.");
    }

    const sellerId = request.auth.uid;
    const requestId = typeof request.data?.requestId === "string" ? request.data.requestId.trim() : "";
    const message = typeof request.data?.message === "string" ? request.data.message.trim() : "";

    if (!requestId) throw new HttpsError("invalid-argument", "Request ID is required.");
    if (!message) throw new HttpsError("invalid-argument", "Write a response first.");
    if (message.length > MAX_RESPONSE_LENGTH) {
      throw new HttpsError("invalid-argument", `Responses can be up to ${MAX_RESPONSE_LENGTH} characters.`);
    }
    if (containsBlockedContent(message)) {
      throw new HttpsError("failed-precondition", "Phone numbers, email addresses and external contact details are not allowed.");
    }

    const requestRef = db.collection("lookingForRequests").doc(requestId);
    // One response per seller per request makes retries safe and prevents spam.
    const responseRef = db.collection("lookingForResponses").doc(`${requestId}_${sellerId}`);
    let requesterId = "";
    let requestTitle = "";
    let created = false;

    await db.runTransaction(async (tx) => {
      const [requestSnap, existingResponse, sellerProfile] = await Promise.all([
        tx.get(requestRef),
        tx.get(responseRef),
        tx.get(db.collection("users").doc(sellerId)),
      ]);

      if (!requestSnap.exists) throw new HttpsError("not-found", "This Looking For request no longer exists.");
      const lookingFor = requestSnap.data()!;
      requesterId = String(lookingFor.requesterId || "");
      requestTitle = String(lookingFor.title || "your request");

      if (!requesterId) throw new HttpsError("failed-precondition", "This request is missing its owner.");
      if (requesterId === sellerId) throw new HttpsError("permission-denied", "You cannot respond to your own request.");
      if (lookingFor.status !== "open") throw new HttpsError("failed-precondition", "This request is closed.");
      if (existingResponse.exists) {
        created = false;
        return;
      }

      const sellerName = String(sellerProfile.data()?.fullName || "Zama seller").slice(0, 80);
      tx.create(responseRef, {
        requestId,
        requesterId,
        sellerId,
        sellerName,
        message,
        createdAt: Date.now(),
      });
      created = true;
    });

    if (created) {
      await sendNotice(db, requesterId, {
        title: "New Looking For response",
        body: `${requestTitle}: a seller has responded to your request.`,
        type: "looking_for",
        relatedId: requestId,
        route: `/looking-for/${requestId}`,
      });
    }

    return { success: true, responseId: responseRef.id, alreadyResponded: !created };
  });

  return { respondToLookingFor };
}
