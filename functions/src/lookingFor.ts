import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { containsBlockedContent } from "./foodChat";
import { notifyUser, type Notice } from "./notifications";
import { assertActiveUser } from "./adminAuth";

type Notifier = (db: Firestore, userId: string, notice: Notice) => Promise<void>;

const MAX_RESPONSE_LENGTH = 500;
const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;

function requiredText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new HttpsError("invalid-argument", `${field} is required (up to ${max} characters).`);
  }
  return value.trim();
}

export function createLookingFor(db: Firestore, sendNotice: Notifier = notifyUser) {
  const createLookingForRequest = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to post a Looking For request.");
    }
    await assertActiveUser(db, request.auth!.uid);

    const uid = request.auth.uid;
    const title = requiredText(request.data?.title, "Title", MAX_TITLE_LENGTH);
    const description = requiredText(request.data?.description, "Description", MAX_DESCRIPTION_LENGTH);
    const category = requiredText(request.data?.category, "Category", 40);
    const location = requiredText(request.data?.location, "Town", 60);
    const university = typeof request.data?.university === "string" ? request.data.university.trim().slice(0, 100) : "";
    const maxPrice = request.data?.maxPrice === null || request.data?.maxPrice === undefined ? null : request.data.maxPrice;

    if (maxPrice !== null && (typeof maxPrice !== "number" || !Number.isFinite(maxPrice) || maxPrice <= 0)) {
      throw new HttpsError("invalid-argument", "Maximum budget must be a positive amount or left blank.");
    }
    if (containsBlockedContent(title) || containsBlockedContent(description) || (university && containsBlockedContent(university))) {
      throw new HttpsError("failed-precondition", "Phone numbers, email addresses and external contact details are not allowed.");
    }

    const profile = await db.collection("users").doc(uid).get();
    const requesterName = String(profile.data()?.fullName || "Zama buyer").slice(0, 80);
    const created = await db.collection("lookingForRequests").add({
      requesterId: uid,
      requesterName,
      title,
      description,
      category,
      location,
      university: university || null,
      maxPrice,
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { success: true, requestId: created.id };
  });

  const respondToLookingFor = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to respond to a request.");
    }
    await assertActiveUser(db, request.auth!.uid);

    const sellerId = request.auth.uid;
    const requestId = typeof request.data?.requestId === "string" ? request.data.requestId.trim() : "";
    const productId = typeof request.data?.productId === "string" ? request.data.productId.trim() : "";
    const message = typeof request.data?.message === "string" ? request.data.message.trim() : "";

    if (!requestId) throw new HttpsError("invalid-argument", "Request ID is required.");
    if (!productId) throw new HttpsError("invalid-argument", "Choose one of your active listings to send with your response.");
    if (!message) throw new HttpsError("invalid-argument", "Write a response first.");
    if (message.length > MAX_RESPONSE_LENGTH) {
      throw new HttpsError("invalid-argument", `Responses can be up to ${MAX_RESPONSE_LENGTH} characters.`);
    }
    if (containsBlockedContent(message)) {
      throw new HttpsError("failed-precondition", "Phone numbers, email addresses and external contact details are not allowed.");
    }

    const requestRef = db.collection("lookingForRequests").doc(requestId);
    const productRef = db.collection("products").doc(productId);
    // One response per seller per request makes retries safe and prevents spam.
    const responseRef = db.collection("lookingForResponses").doc(`${requestId}_${sellerId}`);
    let requesterId = "";
    let requestTitle = "";
    let created = false;

    await db.runTransaction(async (tx) => {
      const [requestSnap, existingResponse, sellerProfile, productSnap] = await Promise.all([
        tx.get(requestRef),
        tx.get(responseRef),
        tx.get(db.collection("users").doc(sellerId)),
        tx.get(productRef),
      ]);

      if (!requestSnap.exists) throw new HttpsError("not-found", "This Looking For request no longer exists.");
      const lookingFor = requestSnap.data()!;
      requesterId = String(lookingFor.requesterId || "");
      requestTitle = String(lookingFor.title || "your request");

      if (!requesterId) throw new HttpsError("failed-precondition", "This request is missing its owner.");
      if (requesterId === sellerId) throw new HttpsError("permission-denied", "You cannot respond to your own request.");
      if (lookingFor.status !== "open") throw new HttpsError("failed-precondition", "This request is closed.");
      if (!productSnap.exists) throw new HttpsError("not-found", "The selected listing no longer exists.");
      const product = productSnap.data()!;
      const productPrice = Number(product.price);
      if (product.sellerId !== sellerId || product.status !== "active" || product.moderationStatus === "hidden" || product.reservedTransactionId) {
        throw new HttpsError("failed-precondition", "Choose an active listing that belongs to your account and is not reserved.");
      }
      if (!Number.isFinite(productPrice) || productPrice <= 0) {
        throw new HttpsError("failed-precondition", "The selected listing has an invalid price and cannot be attached.");
      }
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
        productId,
        productTitle: String(product.title || "Zama listing").slice(0, 120),
        productPrice,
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

  return { createLookingForRequest, respondToLookingFor };
}
