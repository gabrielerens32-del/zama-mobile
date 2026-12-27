import cors from "cors";
import * as crypto from "crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, type DocumentReference, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import * as functions from "firebase-functions";
import { defineSecret } from "firebase-functions/params";
import {
  onDocumentCreated,
  onDocumentDeleted,
  onDocumentUpdated,
  onDocumentWritten,
} from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { createFoodChat } from "./foodChat";
import {
  createPushTokens,
  notifyAdmins,
  notifyUser,
  planChatNotice,
  planFoodOrderNotices,
  planInspectionNotices,
  planWalletNotice,
} from "./notifications";
import { createFoodWorkflow } from "./foodWorkflow";
import { createLookingFor } from "./lookingFor";
import { cancelOpenInspectionsForProduct, createInspections, inspectionStillValid } from "./inspections";
import { createTransactionWorkflow } from "./transactionWorkflow";
import { createWalletAdmin } from "./walletAdmin";
import { createAdminModeration } from "./adminModeration";

initializeApp();
const db = getFirestore();

const transactionWorkflow = createTransactionWorkflow(db);
export const createMarketplaceTransaction = transactionWorkflow.createMarketplaceTransaction;
export const manageTransaction = transactionWorkflow.manageTransaction;
export const getMeetupCredentials = transactionWorkflow.getMeetupCredentials;

const foodWorkflow = createFoodWorkflow(db);
export const placeFoodOrder = foodWorkflow.placeFoodOrder;
export const updateFoodOrderStatus = foodWorkflow.updateFoodOrderStatus;
export const getFoodPaymentOptions = foodWorkflow.getFoodPaymentOptions;
export const markFoodPaymentSent = foodWorkflow.markFoodPaymentSent;
export const confirmFoodPayment = foodWorkflow.confirmFoodPayment;
export const submitFoodReview = foodWorkflow.submitFoodReview;

const foodChat = createFoodChat(db);
export const sendFoodMessage = foodChat.sendFoodMessage;

const lookingFor = createLookingFor(db);
export const createLookingForRequest = lookingFor.createLookingForRequest;
export const respondToLookingFor = lookingFor.respondToLookingFor;

const pushTokens = createPushTokens(db);
export const registerPushToken = pushTokens.registerPushToken;
export const unregisterPushToken = pushTokens.unregisterPushToken;

// Who hears about what is decided by the plan* functions in notifications.ts,
// which are tested without Firebase. These triggers only deliver the result.
export const onFoodOrderChanged = onDocumentWritten("foodOrders/{orderId}", async (event) => {
  const after = event.data?.after?.data();
  if (!after) return;
  for (const planned of planFoodOrderNotices(event.data?.before?.data(), after, event.params.orderId)) {
    await notifyUser(db, planned.userId, planned.notice);
  }
});

export const onFoodMessageCreated = onDocumentCreated("foodOrders/{orderId}/messages/{messageId}", async (event) => {
  const message = event.data?.data();
  if (!message) return;
  const order = await db.collection("foodOrders").doc(event.params.orderId).get();
  if (!order.exists) return;
  for (const planned of planChatNotice(order.data()!, message, event.params.orderId)) {
    await notifyUser(db, planned.userId, planned.notice);
  }
});

export const onInspectionChanged = onDocumentUpdated("inspections/{inspectionId}", async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;
  const id = event.params.inspectionId;

  for (const planned of planInspectionNotices(before, after, id)) {
    await notifyUser(db, planned.userId, planned.notice);
  }
  if (before.reportStatus !== "submitted" && after.reportStatus === "submitted") {
    await notifyAdmins(db, {
      title: "Inspection report to review",
      body: `${String(after.productTitle || "An item")} is waiting for your review.`,
      type: "inspection",
      relatedId: id,
      route: `/inspection/${id}`,
    });
  }
});

export const onWalletEntryCreated = onDocumentCreated("walletLedger/{entryId}", async (event) => {
  const entry = event.data?.data();
  if (!entry) return;
  for (const planned of planWalletNotice({ ...entry, id: event.params.entryId })) {
    await notifyUser(db, planned.userId, planned.notice);
  }
});

const walletAdmin = createWalletAdmin(db);
export const manageWallet = walletAdmin.manageWallet;

const adminModeration = createAdminModeration(db);
export const moderateUser = adminModeration.moderateUser;
export const moderateListing = adminModeration.moderateListing;
export const moderateReport = adminModeration.moderateReport;

const inspections = createInspections(db);
export const manageAgent = inspections.manageAgent;
export const manageInspection = inspections.manageInspection;

// A listing that is deleted outright is also an item that is no longer available.
export const onProductDeleted = onDocumentDeleted("products/{productId}", async (event) => {
  await cancelOpenInspectionsForProduct(db, event.params.productId, "The seller removed the item.");
});

// An inspection only covers the product as it was inspected. If the seller
// materially changes the listing afterwards, the INSPECTED badge is withdrawn.
export const onProductChanged = onDocumentUpdated("products/{productId}", async (event) => {
  const after = event.data?.after.data();
  if (!after) return;

  // The item is no longer for sale: refund any inspection that has not happened yet.
  if (after.status !== "active" || after.isSold === true) {
    await cancelOpenInspectionsForProduct(db, event.params.productId, "The item is no longer available.");
  }

  if (inspectionStillValid(after)) return;

  const inspectionId = String(after.inspection?.inspectionId || "");
  const batch = db.batch();
  batch.update(event.data!.after.ref, { "inspection.status": "INSPECTION_EXPIRED" });
  if (inspectionId) {
    batch.update(db.collection("inspections").doc(inspectionId), {
      status: "INSPECTION_EXPIRED",
      updatedAt: Date.now(),
    });
  }
  await batch.commit();
});

const corsHandler = cors({ origin: true });

const twilioAccountSid = defineSecret("TWILIO_ACCOUNT_SID");
const twilioAuthToken = defineSecret("TWILIO_AUTH_TOKEN");
const twilioPhoneNumber = defineSecret("TWILIO_PHONE_NUMBER");

const OTP_TTL_MS = 5 * 60 * 1000; // code expires 5 minutes after it's sent
const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // must wait 45s between sends to the same number
const MAX_VERIFY_ATTEMPTS = 5; // lock the code after this many wrong tries

const MAX_SENDS_PER_DAY = 10; // per phone number, resets every 24h from first send that day
const DAY_MS = 24 * 60 * 60 * 1000;

function hashCode(code: string, phoneNumber: string): string {
  return crypto.createHash("sha256").update(`${phoneNumber}:${code}`).digest("hex");
}

function safeHashEqual(leftHex: string, rightHex: string): boolean {
  const left = Buffer.from(leftHex, "hex");
  const right = Buffer.from(rightHex, "hex");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/**
 * Generates a 6-digit code, stores its hash (with expiry + attempt count)
 * in Firestore, and texts it via plain Twilio SMS. Client calls this when
 * the user taps "Get OTP".
 */
export const sendOtp = onCall(
  { secrets: [twilioAccountSid, twilioAuthToken, twilioPhoneNumber] },
  async (request) => {
    const phoneNumber = request.data?.phoneNumber;

    if (!phoneNumber || typeof phoneNumber !== "string" || !/^\+[1-9]\d{6,14}$/.test(phoneNumber)) {
      throw new HttpsError("invalid-argument", "A valid phoneNumber in +E.164 format is required.");
    }

    const otpRef = db.collection("otps").doc(phoneNumber);
    const rateLimitRef = db.collection("otpRateLimits").doc(phoneNumber);

    const now = Date.now();
    const code = crypto.randomInt(100000, 1000000).toString();

    // Serialize cooldown and daily-limit checks so simultaneous requests
    // cannot bypass the per-number limits or overwrite each other's OTP.
    await db.runTransaction(async (tx) => {
      const [existingOtp, rateLimitSnap] = await Promise.all([
        tx.get(otpRef),
        tx.get(rateLimitRef),
      ]);

      if (existingOtp.exists) {
        const age = now - Number(existingOtp.data()!.createdAt || 0);
        if (age < OTP_RESEND_COOLDOWN_MS) {
          throw new HttpsError(
            "resource-exhausted",
            "Please wait a moment before requesting another code."
          );
        }
      }

      let sendCount = 1;
      let windowStart = now;
      if (rateLimitSnap.exists) {
        const rateLimitData = rateLimitSnap.data()!;
        const windowAge = now - Number(rateLimitData.windowStart || 0);
        if (windowAge < DAY_MS) {
          if (Number(rateLimitData.count || 0) >= MAX_SENDS_PER_DAY) {
            throw new HttpsError(
              "resource-exhausted",
              "Too many verification codes requested for this number today. Please try again tomorrow."
            );
          }
          sendCount = Number(rateLimitData.count || 0) + 1;
          windowStart = Number(rateLimitData.windowStart);
        }
      }

      tx.set(otpRef, {
        hash: hashCode(code, phoneNumber),
        createdAt: now,
        expiresAt: now + OTP_TTL_MS,
        attempts: 0,
      });
      tx.set(rateLimitRef, { count: sendCount, windowStart });
    });

    const client = require("twilio")(twilioAccountSid.value(), twilioAuthToken.value());

    try {
      await client.messages.create({
        to: phoneNumber,
        from: twilioPhoneNumber.value(),
        body: `Your ZAMA verification code is ${code}. It expires in 5 minutes.`,
      });

      return { success: true };
    } catch (error) {
      console.error("sendOtp error:", error);
      // Delete only the code created by this request. A slow SMS failure
      // must never remove a newer code requested after the cooldown.
      await db.runTransaction(async (tx) => {
        const latest = await tx.get(otpRef);
        if (latest.exists && Number(latest.data()!.createdAt) === now) {
          tx.delete(otpRef);
        }
      }).catch(() => {});
      throw new HttpsError(
        "internal",
        "Could not send the verification code. Please try again."
      );
    }
  }
);

/**
 * Checks the code the user entered against the hash stored in Firestore.
 * On success, finds or creates the matching Firebase Auth user by phone
 * number and mints a custom token so the client can sign in.
 */
export const verifyOtp = onCall(async (request) => {
  const { phoneNumber, code } = request.data ?? {};

  if (
    typeof phoneNumber !== "string" ||
    !/^\+[1-9]\d{6,14}$/.test(phoneNumber) ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code.trim())
  ) {
    throw new HttpsError("invalid-argument", "A valid phone number and 6-digit code are required.");
  }

  const otpRef = db.collection("otps").doc(phoneNumber);
  const verification = await db.runTransaction(async (tx) => {
    const snap = await tx.get(otpRef);
    if (!snap.exists) return "missing" as const;

    const data = snap.data()!;
    const now = Date.now();
    if (now > Number(data.expiresAt || 0)) {
      tx.delete(otpRef);
      return "expired" as const;
    }
    if (Number(data.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
      tx.delete(otpRef);
      return "locked" as const;
    }

    const submittedHash = hashCode(code.trim(), phoneNumber);
    if (!safeHashEqual(submittedHash, String(data.hash || ""))) {
      tx.update(otpRef, { attempts: Number(data.attempts || 0) + 1 });
      return "incorrect" as const;
    }

    // Consume the code atomically so concurrent requests cannot reuse it.
    tx.delete(otpRef);
    return "valid" as const;
  });

  if (verification === "missing") {
    throw new HttpsError("invalid-argument", "Request a new code and try again.");
  }
  if (verification === "expired") {
    throw new HttpsError("invalid-argument", "That code has expired. Request a new one.");
  }
  if (verification === "locked") {
    throw new HttpsError("invalid-argument", "Too many attempts. Request a new code.");
  }
  if (verification === "incorrect") {
    throw new HttpsError("invalid-argument", "Incorrect code.");
  }

  let userRecord;

  try {
    userRecord = await getAuth().getUserByPhoneNumber(phoneNumber);
  } catch (error: any) {
    if (error.code === "auth/user-not-found") {
      userRecord = await getAuth().createUser({ phoneNumber });
    } else {
      console.error("verifyOtp user lookup error:", error);
      throw new HttpsError("internal", "Could not complete sign-in. Please try again.");
    }
  }

  const token = await getAuth().createCustomToken(userRecord.uid);

  return { token, uid: userRecord.uid };
});

/**
 * These legacy HTTP endpoints had no Firebase Authentication checks and
 * allowed callers to create/confirm transactions or complete meetups by
 * supplying document IDs. They are intentionally retired. The app now uses authenticated, validated callable functions for transaction
 * creation, negotiation, payment review, and meetup completion.
 */
function retiredLegacyEndpoint() {
  return functions.https.onRequest((req, res) => {
    corsHandler(req, res, () => {
      if (req.method === "OPTIONS") {
        res.status(204).send("");
        return;
      }

      res.set("Cache-Control", "no-store");
      res.status(410).json({
        success: false,
        error: "This legacy endpoint has been retired. Use the authenticated Zama transaction workflow.",
      });
    });
  });
}

export const createPayment = retiredLegacyEndpoint();
export const confirmPayment = retiredLegacyEndpoint();
export const generateMeetupCode = retiredLegacyEndpoint();
export const verifyMeetup = retiredLegacyEndpoint();

/**
 * Phone numbers are never stored in publicly readable documents. When a
 * transaction is created, this fills in both parties' phone numbers from
 * their Firebase Auth records. Only the buyer, the seller and an admin can
 * read the transaction, so each party gets the other's number only once a
 * real deal exists. It also overwrites anything the client wrote, so a
 * buyer can't enter a fake number.
 */
export const onTransactionCreated = onDocumentCreated(
  "transactions/{transactionId}",
  async (event) => {
    const data = event.data?.data();
    if (!data || !event.data) return;

    const phoneFor = async (uid: string): Promise<string> => {
      if (!uid) return "";
      try {
        const userRecord = await getAuth().getUser(uid);
        return userRecord.phoneNumber || "";
      } catch {
        return "";
      }
    };

    const [buyerPhone, sellerPhone] = await Promise.all([
      phoneFor(data.buyerId),
      phoneFor(data.sellerId),
    ]);

    await event.data.ref.update({ buyerPhone, sellerPhone });
  }
);

/**
 * Real in-app notifications — no push/FCM/dev-build required. Watches
 * every write to `transactions` and writes a notification document for
 * whichever party needs to know.
 */
export const onTransactionChange = onDocumentWritten(
  "transactions/{transactionId}",
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();

    if (!after) return;

    const transactionId = event.params.transactionId;
    const productTitle = after.productTitle || "an item";

    const notify = (userId: string, title: string, body: string) =>
      notifyUser(db, userId, {
        title,
        body,
        type: "transaction",
        relatedId: transactionId,
        route: `/transaction/${transactionId}`,
      });

    if (!before) {
      if (after.mode === "buy_now") {
        await notify(
          after.sellerId,
          "New purchase request",
          `Someone wants to buy "${productTitle}" now.`
        );
      } else {
        await notify(
          after.sellerId,
          "New offer received",
          `You received an offer on "${productTitle}".`
        );
      }
      return;
    }

    if (before.status === after.status) return;

    switch (after.status) {
      case "awaiting_buyer_response":
        await notify(
          after.buyerId,
          "Counter-offer received",
          `The seller sent a counter-offer on "${productTitle}".`
        );
        break;

      case "awaiting_payment":
        if (after.lastActionBy === "seller") {
          await notify(
            after.buyerId,
            "Offer accepted",
            `Your offer on "${productTitle}" was accepted. Payment is now due.`
          );
        }
        break;

      case "payment_submitted":
        await notify(
          after.sellerId,
          "Payment submitted",
          `Buyer confirmed payment for "${productTitle}".`
        );
        break;

      case "paid_secure":
        await notify(
          after.buyerId,
          "Payment confirmed",
          `Your payment for "${productTitle}" was confirmed by the seller.`
        );
        break;

      case "meetup_ready":
        await notify(
          after.sellerId,
          "Meetup ready",
          `The buyer is ready to meet up for "${productTitle}". Ask them for their code once you have handed over the item.`
        );
        break;

      case "completed":
        await notify(
          after.buyerId,
          "Transaction completed",
          `Your deal for "${productTitle}" is complete.`
        );
        await notify(
          after.sellerId,
          "Transaction completed",
          `Your deal for "${productTitle}" is complete.`
        );
        break;

      case "cancelled":
      case "rejected": {
        const otherParty =
          after.lastActionBy === "buyer" ? after.sellerId : after.buyerId;
        await notify(
          otherParty,
          "Transaction ended",
          `The deal for "${productTitle}" was ${after.status}.`
        );
        break;
      }
    }
  }
);

/**
 * Real account deletion — required by your own Privacy Policy and by
 * Google Play / Apple for any app with accounts. Deletes the user's
 * profile, their active product listings, their uploaded files, and their
 * Firebase Auth account itself. Transaction history is deliberately kept
 * (financial records, fraud prevention and dispute resolution, matching
 * the retention language in the Privacy Policy).
 */
export const deleteAccount = onCall({ timeoutSeconds: 120, memory: "512MiB" }, async (request) => {
  if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
    throw new HttpsError(
      "unauthenticated",
      "You must be signed in to delete your account."
    );
  }

  const uid = request.auth.uid;

  try {
    const [
      productsSnap,
      foodsSnap,
      allFoodsSnap,
      requestsSnap,
      sentResponsesSnap,
      receivedResponsesSnap,
      notificationsSnap,
      pushTokensSnap,
      buyerTransactionsSnap,
      sellerTransactionsSnap,
      buyerFoodOrdersSnap,
      sellerFoodOrdersSnap,
      requesterInspectionsSnap,
      sellerInspectionsSnap,
      agentInspectionsSnap,
      sellerContactsSnap,
      requesterContactsSnap,
      agentContactsSnap,
      walletSnap,
      agentSnap,
    ] = await Promise.all([
      db.collection("products").where("sellerId", "==", uid).get(),
      db.collection("foods").where("sellerId", "==", uid).get(),
      db.collection("foods").get(),
      db.collection("lookingForRequests").where("requesterId", "==", uid).get(),
      db.collection("lookingForResponses").where("sellerId", "==", uid).get(),
      db.collection("lookingForResponses").where("requesterId", "==", uid).get(),
      db.collection("notifications").where("userId", "==", uid).get(),
      db.collection("pushTokens").where("userId", "==", uid).get(),
      db.collection("transactions").where("buyerId", "==", uid).get(),
      db.collection("transactions").where("sellerId", "==", uid).get(),
      db.collection("foodOrders").where("buyerId", "==", uid).get(),
      db.collection("foodOrders").where("sellerId", "==", uid).get(),
      db.collection("inspections").where("requesterId", "==", uid).get(),
      db.collection("inspections").where("sellerId", "==", uid).get(),
      db.collection("inspections").where("agentId", "==", uid).get(),
      db.collection("inspectionContacts").where("sellerId", "==", uid).get(),
      db.collection("inspectionContacts").where("requesterId", "==", uid).get(),
      db.collection("inspectionContacts").where("agentId", "==", uid).get(),
      db.collection("sellerWallets").doc(uid).get(),
      db.collection("agents").doc(uid).get(),
    ]);

    const transactionDocs = new Map<string, QueryDocumentSnapshot>();
    for (const item of [...buyerTransactionsSnap.docs, ...sellerTransactionsSnap.docs]) {
      transactionDocs.set(item.ref.path, item);
    }
    const foodOrderDocs = new Map<string, QueryDocumentSnapshot>();
    for (const item of [...buyerFoodOrdersSnap.docs, ...sellerFoodOrdersSnap.docs]) {
      foodOrderDocs.set(item.ref.path, item);
    }
    const inspectionDocs = new Map<string, QueryDocumentSnapshot>();
    for (const item of [
      ...requesterInspectionsSnap.docs,
      ...sellerInspectionsSnap.docs,
      ...agentInspectionsSnap.docs,
    ]) {
      inspectionDocs.set(item.ref.path, item);
    }

    const finalTransactionStatuses = new Set(["completed", "rejected", "cancelled", "refunded"]);
    const hasOpenTransaction = [...transactionDocs.values()].some((item) =>
      !finalTransactionStatuses.has(String(item.data().status))
    );
    const finalFoodStatuses = new Set(["Delivered", "Cancelled"]);
    const hasOpenFoodOrder = [...foodOrderDocs.values()].some((item) =>
      !finalFoodStatuses.has(String(item.data().status))
    );
    const finalInspectionStatuses = new Set(["INSPECTED", "INSPECTION_CANCELLED"]);
    const hasOpenInspection = [...inspectionDocs.values()].some((item) =>
      !finalInspectionStatuses.has(String(item.data().status))
    );

    if (hasOpenTransaction || hasOpenFoodOrder || hasOpenInspection) {
      throw new HttpsError(
        "failed-precondition",
        "Resolve your active transactions, food orders and inspections before deleting your account."
      );
    }

    const wallet = walletSnap.data() || {};
    if (
      Number(wallet.balanceCents || 0) > 0 ||
      Number(wallet.pendingCents || 0) > 0 ||
      Number(wallet.debtCents || 0) > 0
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Settle your available balance, pending funds and commission debt with Zama before deleting your account."
      );
    }

    // Delete all responses to requests owned by this user, as well as
    // responses they sent to other users.
    const responseRefs = new Map<string, DocumentReference>();
    for (const response of [...sentResponsesSnap.docs, ...receivedResponsesSnap.docs]) {
      responseRefs.set(response.ref.path, response.ref);
    }
    for (const requestDoc of requestsSnap.docs) {
      const responses = await db.collection("lookingForResponses")
        .where("requestId", "==", requestDoc.id)
        .get();
      for (const response of responses.docs) responseRefs.set(response.ref.path, response.ref);
    }

    const contactRefs = new Map<string, DocumentReference>();
    for (const contact of [
      ...sellerContactsSnap.docs,
      ...requesterContactsSnap.docs,
      ...agentContactsSnap.docs,
    ]) {
      contactRefs.set(contact.ref.path, contact.ref);
    }

    const deletionRefs: DocumentReference[] = [
      ...productsSnap.docs.map((item) => item.ref),
      ...foodsSnap.docs.map((item) => item.ref),
      db.collection("foodSellerPaymentProfiles").doc(uid),
      ...requestsSnap.docs.map((item) => item.ref),
      ...responseRefs.values(),
      ...notificationsSnap.docs.map((item) => item.ref),
      ...pushTokensSnap.docs.map((item) => item.ref),
      ...contactRefs.values(),
      ...[...transactionDocs.values()].map((item) =>
        db.collection("transactionMeetupSecrets").doc(item.id)
      ),
    ];

    // Firestore batches are limited to 500 writes. Use smaller chunks for
    // both deletion and anonymisation work.
    for (let index = 0; index < deletionRefs.length; index += 400) {
      const batch = db.batch();
      deletionRefs.slice(index, index + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    const privacyUpdates: Array<{ ref: DocumentReference; data: Record<string, any> }> = [];
    for (const item of transactionDocs.values()) {
      const data = item.data();
      const patch: Record<string, any> = {};
      if (data.buyerId === uid) patch.buyerPhone = FieldValue.delete();
      if (data.sellerId === uid) patch.sellerPhone = FieldValue.delete();
      if (Object.keys(patch).length) privacyUpdates.push({ ref: item.ref, data: patch });
    }
    for (const item of foodOrderDocs.values()) {
      const data = item.data();
      const patch: Record<string, any> = {};
      if (data.buyerId === uid) {
        patch.buyerName = "Deleted user";
        patch.buyerPhone = FieldValue.delete();
      }
      if (data.sellerId === uid) {
        patch.sellerName = "Deleted user";
        patch.sellerPhone = FieldValue.delete();
      }
      if (Object.keys(patch).length) privacyUpdates.push({ ref: item.ref, data: patch });
    }

    // Reviews on other Sellers' food listings are retained only as anonymous
    // ratings; remove the account reference, display name and free-text comment.
    const deletedFoodIds = new Set(foodsSnap.docs.map((item) => item.id));
    for (const item of allFoodsSnap.docs) {
      if (deletedFoodIds.has(item.id)) continue;
      const reviewList = Array.isArray(item.data().reviewList) ? item.data().reviewList : [];
      let changed = false;
      const anonymisedReviews = reviewList.map((review: any) => {
        if (review?.userId !== uid) return review;
        changed = true;
        return { ...review, userId: "deleted", userName: "Deleted user", comment: "" };
      });
      if (changed) privacyUpdates.push({ ref: item.ref, data: { reviewList: anonymisedReviews } });
    }

    for (const item of agentInspectionsSnap.docs) {
      privacyUpdates.push({ ref: item.ref, data: { agentName: "Former agent" } });
    }
    if (walletSnap.exists) {
      privacyUpdates.push({
        ref: walletSnap.ref,
        data: { sellerPhone: FieldValue.delete(), accountDeleted: true },
      });
    }
    if (agentSnap.exists) {
      privacyUpdates.push({
        ref: agentSnap.ref,
        data: {
          status: "inactive",
          name: "Former agent",
          phone: FieldValue.delete(),
          email: FieldValue.delete(),
          accountDeleted: true,
        },
      });
    }

    for (let index = 0; index < privacyUpdates.length; index += 400) {
      const batch = db.batch();
      for (const update of privacyUpdates.slice(index, index + 400)) {
        batch.update(update.ref, update.data);
      }
      await batch.commit();
    }

    await db.collection("users").doc(uid).delete();
  } catch (error) {
    console.error("deleteAccount Firestore cleanup error:", error);
    throw new HttpsError("internal", "Could not delete your account data. Please try again.");
  }

  try {
    const bucket = getStorage().bucket();
    await bucket.deleteFiles({ prefix: `profile-images/${uid}/` });
    await bucket.deleteFiles({ prefix: `product-images/${uid}/` });
    await bucket.deleteFiles({ prefix: `product-videos/${uid}/` });
    await bucket.deleteFiles({ prefix: `food-images/${uid}/` });
  } catch (error) {
    console.error("deleteAccount storage cleanup error:", error);
    // Non-fatal — proceed with account deletion even if file cleanup fails.
  }

  await getAuth().deleteUser(uid);

  return { success: true };
});