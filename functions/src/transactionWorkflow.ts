import * as crypto from "crypto";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import { assertActiveUser, isAdminUser } from "./adminAuth";
import { providerFor } from "./payments";
import { LedgerBatch, addSellerEntries, planAgentSharePending, type Receivable } from "./commissions";
import { AGENT_COMMISSION_SHARE } from "./inspections";
import { COMMISSION_RATE, planSale, settlementAmounts } from "./walletLedger";
import { HttpsError, onCall } from "firebase-functions/v2/https";

const MIN_NEGOTIATION_PERCENT = 0.5;
const MEETUP_TTL_MS = 30 * 60 * 1000;
// Wrong QR/PIN submissions allowed before the buyer must generate a new code.
const MAX_MEETUP_ATTEMPTS = 5;

// Statuses in which a transaction still blocks the same buyer from opening
// another one on the same listing.
const ACTIVE_STATUSES = [
  "awaiting_seller_response",
  "awaiting_buyer_response",
  "awaiting_payment",
  "payment_submitted",
  "paid_secure",
  "meetup_ready",
];

// Statuses in which payment has been confirmed for a listing.
const SECURED_STATUSES = ["paid_secure", "meetup_ready"];

type TransactionAction =
  | "acceptOffer"
  | "rejectOffer"
  | "counterOffer"
  | "acceptCounter"
  | "rejectCounter"
  | "cancelBuyNow"
  | "submitPayment"
  | "confirmCashPayment"
  | "rejectCashPayment"
  | "approveEft"
  | "rejectEft"
  | "cancelPaidTransaction"
  | "approveRefund"
  | "prepareMeetup"
  | "completeMeetup"
  | "completeCashSale";

function requireText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpsError("invalid-argument", `${field} is required.`);
  }
  return value.trim();
}

function requireParticipant(
  uid: string,
  transaction: DocumentData,
  role: "buyer" | "seller"
): void {
  if (transaction[`${role}Id`] !== uid) {
    throw new HttpsError("permission-denied", "You are not allowed to perform this action.");
  }
}

function listedPriceFor(transaction: DocumentData): number {
  const listedPrice = Number(transaction.listedPrice);
  if (!Number.isFinite(listedPrice) || listedPrice <= 0) {
    throw new HttpsError("failed-precondition", "This transaction has an invalid listed price.");
  }
  return listedPrice;
}

function validAmount(value: unknown, minimum: number, maximum: number): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount < minimum || amount > maximum) {
    throw new HttpsError("invalid-argument", "The transaction amount is invalid.");
  }
  return amount;
}

// Constant-time comparison so a wrong guess does not leak how much matched.
function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

// Snapshot of the commission split, stored on the transaction when the price
// is agreed so later rate changes never alter a transaction already agreed.
function commissionFields(amount: number) {
  const commissionAmount = roundMoney(amount * COMMISSION_RATE);
  return {
    commissionModel: "buyer_add_on_v1",
    commissionRate: COMMISSION_RATE,
    commissionAmount,
    buyerTotalAmount: roundMoney(amount + commissionAmount),
    sellerNetAmount: roundMoney(amount),
  };
}

// Online (EFT) payments are held by Zama. Cash is handed over in person, so
// Zama holds nothing: it is "secured" only in the sense that both sides have
// confirmed it, and escrow does not apply.
function paymentIsSecured(data: DocumentData): boolean {
  if (data.paymentStatus !== "paid") return false;
  if (data.escrowStatus === "held") return true;
  return data.paymentMethod === "cash" && data.escrowStatus === "not_applicable";
}

async function assertNoOtherSecuredTransaction(
  db: Firestore,
  firestoreTransaction: Transaction,
  productId: string,
  transactionId: string
): Promise<void> {
  const others = await firestoreTransaction.get(
    db.collection("transactions").where("productId", "==", productId).limit(50)
  );
  const alreadySecured = others.docs.some(
    (doc) => doc.id !== transactionId && SECURED_STATUSES.includes(String(doc.data().status))
  );
  if (alreadySecured) {
    throw new HttpsError(
      "failed-precondition",
      "Another buyer's payment for this listing has already been confirmed."
    );
  }
}

function assertListingAvailable(product: DocumentData | undefined, sellerId: string): void {
  if (!product || product.sellerId !== sellerId || product.isSold === true || product.status !== "active" || product.moderationStatus === "hidden") {
    throw new HttpsError("failed-precondition", "This listing is no longer available.");
  }
}

export function createTransactionWorkflow(db: Firestore) {
  const createMarketplaceTransaction = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to start a transaction.");
    }
    await assertActiveUser(db, request.auth!.uid);

    const buyerId = request.auth.uid;
    const productId = requireText(request.data?.productId, "Product ID");
    const mode = request.data?.mode;
    if (mode !== "buy_now" && mode !== "offer") {
      throw new HttpsError("invalid-argument", "Transaction mode is invalid.");
    }

    const productRef = db.collection("products").doc(productId);
    const initialProductSnap = await productRef.get();
    if (!initialProductSnap.exists) {
      throw new HttpsError("not-found", "This listing no longer exists.");
    }

    const initialProduct = initialProductSnap.data()!;
    const sellerId = String(initialProduct.sellerId || "");
    if (!sellerId || sellerId === buyerId) {
      throw new HttpsError("permission-denied", "You cannot buy or negotiate your own listing.");
    }

    const buyerRecord = await getAuth().getUser(buyerId);
    let sellerPhone = "";
    try {
      const sellerRecord = await getAuth().getUser(sellerId);
      sellerPhone = sellerRecord.phoneNumber || "";
    } catch {
      sellerPhone = "";
    }

    const existing = await db
      .collection("transactions")
      .where("buyerId", "==", buyerId)
      .where("productId", "==", productId)
      .get();
    if (existing.docs.some((doc) => ACTIVE_STATUSES.includes(String(doc.data().status)))) {
      throw new HttpsError(
        "already-exists",
        "You already have an active transaction for this listing."
      );
    }

    const transactionRef = db.collection("transactions").doc();
    const created = await db.runTransaction(async (firestoreTransaction) => {
      const productSnap = await firestoreTransaction.get(productRef);
      if (!productSnap.exists) {
        throw new HttpsError("not-found", "This listing no longer exists.");
      }

      const product = productSnap.data()!;
      const currentSellerId = String(product.sellerId || "");
      const listedPrice = Number(product.price);

      if (
        currentSellerId !== sellerId ||
        product.isSold === true ||
        product.status !== "active" ||
        product.moderationStatus === "hidden"
      ) {
        throw new HttpsError("failed-precondition", "This listing is no longer available.");
      }
      if (!Number.isFinite(listedPrice) || listedPrice <= 0) {
        throw new HttpsError("failed-precondition", "This listing has an invalid price.");
      }

      const amount = mode === "buy_now"
        ? listedPrice
        : validAmount(
            request.data?.amount,
            listedPrice * MIN_NEGOTIATION_PERCENT,
            listedPrice
          );

      const payload = {
        productId,
        productTitle: String(product.title || "Marketplace item"),
        productImage: Array.isArray(product.images) ? product.images[0] || null : null,
        buyerId,
        buyerPhone: buyerRecord.phoneNumber || "",
        sellerId,
        sellerPhone,
        listedPrice,
        currentAmount: amount,
        buyerOfferAmount: amount,
        counterOfferAmount: null,
        acceptedAmount: mode === "buy_now" ? listedPrice : null,
        ...commissionFields(amount),
        mode,
        negotiationRound: mode === "offer" ? 1 : 0,
        lastActionBy: "buyer",
        status: mode === "offer" ? "awaiting_seller_response" : "awaiting_payment",
        paymentStatus: "unpaid",
        escrowStatus: "not_funded",
        meetupStatus: "not_ready",
        location: String(product.location || ""),
        canCounter: mode === "offer",
        canBuyerRespondToCounter: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      firestoreTransaction.create(transactionRef, payload);
      return payload.status;
    });

    return { success: true, transactionId: transactionRef.id, status: created };
  });

  const manageTransaction = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to continue.");
    }
    await assertActiveUser(db, request.auth!.uid);

    const uid = request.auth.uid;
    const action = request.data?.action as TransactionAction;
    const allowedActions: TransactionAction[] = [
      "acceptOffer",
      "rejectOffer",
      "counterOffer",
      "acceptCounter",
      "rejectCounter",
      "cancelBuyNow",
      "submitPayment",
      "confirmCashPayment",
      "rejectCashPayment",
      "approveEft",
      "rejectEft",
      "cancelPaidTransaction",
      "approveRefund",
      "prepareMeetup",
      "completeMeetup",
      "completeCashSale",
    ];
    if (!allowedActions.includes(action)) {
      throw new HttpsError("invalid-argument", "Unknown transaction action.");
    }

    const adminAction =
      action === "approveEft" || action === "rejectEft" || action === "approveRefund";
    if (adminAction && !(await isAdminUser(db, uid))) {
      throw new HttpsError("permission-denied", "Only an authorised Zama administrator can review EFT payments and refunds.");
    }
    // An administrator may also cancel a paid deal that has become stuck, for
    // example when the buyer and seller have both stopped responding.
    const adminCanCancel = action === "cancelPaidTransaction" && (await isAdminUser(db, uid));

    const transactionId = requireText(request.data?.transactionId, "Transaction ID");
    const transactionRef = db.collection("transactions").doc(transactionId);
    const now = Date.now();

    if (action === "prepareMeetup") {
      const qrCodeValue = `ZAMAQR-${transactionId}-${crypto.randomBytes(32).toString("hex")}`;
      const meetupPin = crypto.randomInt(1000, 10000).toString();
      const expiresAt = now + MEETUP_TTL_MS;
      const secretRef = db.collection("transactionMeetupSecrets").doc(transactionId);

      await db.runTransaction(async (firestoreTransaction) => {
        const transactionSnap = await firestoreTransaction.get(transactionRef);
        if (!transactionSnap.exists) {
          throw new HttpsError("not-found", "Transaction not found.");
        }
        const data = transactionSnap.data()!;
        // The buyer holds the QR/PIN and gives it to the seller in person.
        requireParticipant(uid, data, "buyer");
        if (data.paymentMethod === "cash") {
          throw new HttpsError("failed-precondition", "Cash transactions do not use QR or PIN meetup verification.");
        }
        if (!paymentIsSecured(data)) {
          throw new HttpsError("failed-precondition", "Payment must be confirmed before preparing the meetup.");
        }

        // Re-check the listing at the moment credentials are issued. A listing
        // may have been sold, removed, or transferred after the transaction
        // was created, so an old transaction must not generate a usable QR.
        const productRef = db.collection("products").doc(String(data.productId || ""));
        const productSnap = await firestoreTransaction.get(productRef);
        if (!productSnap.exists) {
          throw new HttpsError("not-found", "The product listing could not be found.");
        }
        const product = productSnap.data()!;
        if (
          product.sellerId !== data.sellerId ||
          product.isSold === true ||
          product.status !== "active"
        ) {
          throw new HttpsError("failed-precondition", "This listing is no longer available.");
        }

        if (data.status === "meetup_ready") {
          const existingSecret = await firestoreTransaction.get(secretRef);
          const existing = existingSecret.data();
          if (
            existingSecret.exists &&
            existing?.used !== true &&
            typeof existing?.expiresAt === "number" &&
            Date.now() <= existing.expiresAt &&
            Number(existing?.attempts || 0) < MAX_MEETUP_ATTEMPTS
          ) {
            throw new HttpsError("failed-precondition", "A meetup QR code is already active.");
          }
        } else if (data.status !== "paid_secure") {
          throw new HttpsError("failed-precondition", "This transaction is not ready for meetup preparation.");
        }

        firestoreTransaction.set(secretRef, {
          qrCodeValue,
          meetupPin,
          attempts: 0,
          expiresAt,
          used: false,
          createdAt: FieldValue.serverTimestamp(),
        });
        firestoreTransaction.update(transactionRef, {
          status: "meetup_ready",
          meetupStatus: "ready",
          qrExpiresAt: expiresAt,
          qrCodeValue: FieldValue.delete(),
          sellerPin: FieldValue.delete(),
          meetupPin: FieldValue.delete(),
          lastActionBy: "buyer",
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      return { success: true, qrCodeValue, meetupPin, qrExpiresAt: expiresAt };
    }

    if (action === "completeCashSale") {
      await db.runTransaction(async (firestoreTransaction) => {
        const transactionSnap = await firestoreTransaction.get(transactionRef);
        if (!transactionSnap.exists) throw new HttpsError("not-found", "Transaction not found.");
        const data = transactionSnap.data()!;
        requireParticipant(uid, data, "seller");
        if (
          data.paymentMethod !== "cash" ||
          data.paymentStatus !== "paid" ||
          data.escrowStatus !== "not_applicable" ||
          !["paid_secure", "meetup_ready"].includes(String(data.status))
        ) {
          throw new HttpsError("failed-precondition", "This cash transaction is not ready to complete.");
        }

        const productRef = db.collection("products").doc(String(data.productId || ""));
        const productSnap = await firestoreTransaction.get(productRef);
        if (!productSnap.exists) throw new HttpsError("not-found", "The product listing could not be found.");
        const product = productSnap.data()!;
        if (
          product.sellerId !== data.sellerId ||
          product.isSold === true ||
          product.status !== "active" ||
          product.reservedTransactionId !== transactionId
        ) {
          throw new HttpsError("failed-precondition", "This listing is no longer reserved for this transaction.");
        }

        const sellerId = String(data.sellerId);
        const batch = new LedgerBatch(db, firestoreTransaction);
        await batch.load(sellerId);
        const inspectionInfo = product.inspection;
        const shareAgentId =
          inspectionInfo?.status === "INSPECTED" &&
          typeof inspectionInfo.agentId === "string" &&
          inspectionInfo.agentId !== data.sellerId &&
          inspectionInfo.agentId !== data.buyerId
            ? inspectionInfo.agentId
            : null;
        if (shareAgentId) await batch.load(shareAgentId);

        const amounts = settlementAmounts(data);
        const agentShareCents = shareAgentId
          ? Math.floor(amounts.commissionCents * AGENT_COMMISSION_SHARE)
          : 0;
        if (shareAgentId && agentShareCents > 0) {
          batch.add(shareAgentId, planAgentSharePending({
            agentId: shareAgentId,
            transactionId,
            inspectionId: String(inspectionInfo.inspectionId || ""),
            cents: agentShareCents,
          }));
        }

        const receivable: Receivable | undefined = amounts.commissionCents > 0 ? {
          id: `tx_${transactionId}`,
          sellerId,
          source: "marketplace",
          sourceId: transactionId,
          commissionCents: amounts.commissionCents,
          collectedCents: 0,
          agentId: shareAgentId && agentShareCents > 0 ? shareAgentId : null,
          agentShareCents: shareAgentId ? agentShareCents : 0,
          agentReleasedCents: 0,
          createdAt: Date.now(),
        } : undefined;

        await addSellerEntries(batch, {
          sellerId,
          sellerPhone: typeof data.sellerPhone === "string" ? data.sellerPhone : undefined,
          entries: planSale(batch.current(sellerId), {
            sellerId,
            transactionId,
            paymentMethod: "cash",
            grossCents: amounts.grossCents,
            commissionCents: amounts.commissionCents,
            salesCents: data.commissionModel === "buyer_add_on_v1" ? amounts.netCents : amounts.grossCents,
          }),
          newReceivable: receivable,
          createdBy: "system",
        });
        batch.flush();

        if (shareAgentId && agentShareCents > 0) {
          firestoreTransaction.update(
            db.collection("inspections").doc(String(inspectionInfo.inspectionId)),
            { commissionShareTransactionId: transactionId, commissionShareCents: agentShareCents }
          );
        }
        firestoreTransaction.delete(db.collection("transactionMeetupSecrets").doc(transactionId));
        firestoreTransaction.update(transactionRef, {
          ...(shareAgentId && agentShareCents > 0
            ? { agentId: shareAgentId, agentShareCents, agentShareStatus: "pending" }
            : {}),
          ledgerGrossCents: amounts.grossCents,
          ledgerCommissionCents: amounts.commissionCents,
          ledgerNetCents: amounts.netCents,
          status: "completed",
          meetupStatus: "done",
          escrowStatus: "not_applicable",
          releaseAuthorisation: "cash_confirmed_by_seller",
          releaseAuthorisedAt: FieldValue.serverTimestamp(),
          lastActionBy: "seller",
          completedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        firestoreTransaction.update(productRef, {
          status: "sold",
          isSold: true,
          reservedTransactionId: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      return { success: true };
    }

    if (action === "completeMeetup") {
      const qrValue = typeof request.data?.qrValue === "string" ? request.data.qrValue.trim() : "";
      const pin = typeof request.data?.pin === "string" ? request.data.pin.trim() : "";
      if (!qrValue && !pin) {
        throw new HttpsError("invalid-argument", "Enter the buyer's meetup QR code or PIN.");
      }
      const secretRef = db.collection("transactionMeetupSecrets").doc(transactionId);

      // A thrown error rolls back a transaction, which would also undo the
      // failed-attempt counter. So a wrong guess is recorded, then thrown
      // after the transaction has committed.
      let wrongGuess: HttpsError | null = null;

      await db.runTransaction(async (firestoreTransaction) => {
        wrongGuess = null;
        const transactionSnap = await firestoreTransaction.get(transactionRef);
        if (!transactionSnap.exists) {
          throw new HttpsError("not-found", "Transaction not found.");
        }
        const data = transactionSnap.data()!;
        if (data.paymentMethod === "cash") {
          throw new HttpsError("failed-precondition", "Cash transactions are completed without QR or PIN verification.");
        }
        // The seller completes the deal using the code the buyer gave them.
        requireParticipant(uid, data, "seller");
        if (
          data.status !== "meetup_ready" ||
          data.meetupStatus !== "ready" ||
          !paymentIsSecured(data)
        ) {
          throw new HttpsError("failed-precondition", "This meetup is not ready to complete.");
        }

        const productRef = db.collection("products").doc(String(data.productId || ""));
        const [secretSnap, productSnap] = await Promise.all([
          firestoreTransaction.get(secretRef),
          firestoreTransaction.get(productRef),
        ]);
        const batch = new LedgerBatch(db, firestoreTransaction);
        await batch.load(String(data.sellerId));

        // If this listing carries a valid inspection, its agent earns a share
        // of Zama's commission. Firestore needs every read to happen before
        // the first write, so the agent's wallet is read here. An agent never
        // earns a share on a sale they are themselves part of.
        const inspectionInfo = productSnap.data()?.inspection;
        const shareAgentId =
          inspectionInfo?.status === "INSPECTED" &&
          typeof inspectionInfo.agentId === "string" &&
          inspectionInfo.agentId !== data.sellerId &&
          inspectionInfo.agentId !== data.buyerId
            ? inspectionInfo.agentId
            : null;
        if (shareAgentId) await batch.load(shareAgentId);
        if (!secretSnap.exists) {
          throw new HttpsError("failed-precondition", "Meetup credentials are unavailable. Ask the seller to prepare the meetup again.");
        }
        const secret = secretSnap.data()!;
        if (secret.used === true) {
          throw new HttpsError("permission-denied", "This meetup code has already been used.");
        }
        if (typeof secret.expiresAt !== "number" || Date.now() > secret.expiresAt) {
          throw new HttpsError("deadline-exceeded", "The meetup code has expired. Ask the buyer to generate a new one.");
        }
        const attempts = Number(secret.attempts || 0);
        if (attempts >= MAX_MEETUP_ATTEMPTS) {
          throw new HttpsError(
            "resource-exhausted",
            "Too many wrong attempts. Ask the buyer to generate a new code."
          );
        }
        const codeMatches = qrValue
          ? safeEqual(qrValue, String(secret.qrCodeValue || ""))
          : safeEqual(pin, String(secret.meetupPin || ""));
        if (!codeMatches) {
          firestoreTransaction.update(secretRef, { attempts: attempts + 1 });
          wrongGuess = new HttpsError("permission-denied", "That code is incorrect.");
          return;
        }
        if (!productSnap.exists) {
          throw new HttpsError("not-found", "The product listing could not be found.");
        }
        const product = productSnap.data()!;
        if (
          product.sellerId !== data.sellerId ||
          product.isSold === true ||
          product.status !== "active"
        ) {
          throw new HttpsError("failed-precondition", "This listing is no longer available.");
        }

        // Record the money in the same transaction as the status change, so
        // a deal can never be completed without its ledger entry (or the
        // reverse). Online payments are held until an admin releases them. A
        // cash sale adds Zama's commission to what the seller owes, as a
        // receivable for this one sale.
        const amounts = settlementAmounts(data);
        const isCash = data.paymentMethod === "cash";
        const sellerId = String(data.sellerId);

        const agentShareCents = shareAgentId
          ? Math.floor(amounts.commissionCents * AGENT_COMMISSION_SHARE)
          : 0;

        // The agent's share is only ever pending here. It is released once
        // Zama has actually collected this sale's commission: from the seller
        // for cash, or when the held online payment is released.
        if (shareAgentId && agentShareCents > 0) {
          batch.add(
            shareAgentId,
            planAgentSharePending({
              agentId: shareAgentId,
              transactionId,
              inspectionId: String(inspectionInfo.inspectionId || ""),
              cents: agentShareCents,
            })
          );
        }

        const receivable: Receivable | undefined =
          isCash && amounts.commissionCents > 0
            ? {
                id: `tx_${transactionId}`,
                sellerId,
                source: "marketplace",
                sourceId: transactionId,
                commissionCents: amounts.commissionCents,
                collectedCents: 0,
                agentId: shareAgentId && agentShareCents > 0 ? shareAgentId : null,
                agentShareCents: shareAgentId ? agentShareCents : 0,
                agentReleasedCents: 0,
                createdAt: Date.now(),
              }
            : undefined;

        await addSellerEntries(batch, {
          sellerId,
          sellerPhone: typeof data.sellerPhone === "string" ? data.sellerPhone : undefined,
          entries: planSale(batch.current(sellerId), {
            sellerId,
            transactionId,
            paymentMethod: isCash ? "cash" : "eft",
            grossCents: amounts.grossCents,
            commissionCents: amounts.commissionCents,
            salesCents: data.commissionModel === "buyer_add_on_v1" ? amounts.netCents : amounts.grossCents,
          }),
          newReceivable: receivable,
          createdBy: "system",
        });
        batch.flush();

        // Writes only from here: Firestore needs every read to come first.
        if (shareAgentId && agentShareCents > 0) {
          firestoreTransaction.update(
            db.collection("inspections").doc(String(inspectionInfo.inspectionId)),
            { commissionShareTransactionId: transactionId, commissionShareCents: agentShareCents }
          );
        }

        firestoreTransaction.update(transactionRef, {
          ...(shareAgentId && agentShareCents > 0
            ? { agentId: shareAgentId, agentShareCents, agentShareStatus: "pending" }
            : {}),
          // The buyer gave the seller their meetup code, which is the buyer's
          // explicit authorisation to release this payment. Releasing money
          // to the seller requires this and nothing else can replace it.
          releaseAuthorisation: "buyer_code",
          releaseAuthorisedAt: FieldValue.serverTimestamp(),
          ledgerGrossCents: amounts.grossCents,
          ledgerCommissionCents: amounts.commissionCents,
          ledgerNetCents: amounts.netCents,
          status: "completed",
          meetupStatus: "done",
          // Cash was settled in person, so there is no escrow to release.
          escrowStatus: data.paymentMethod === "cash" ? "not_applicable" : "ready_to_release",
          lastActionBy: "seller",
          completedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        firestoreTransaction.update(productRef, {
          status: "sold",
          isSold: true,
          reservedTransactionId: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        firestoreTransaction.delete(secretRef);
      });

      if (wrongGuess) throw wrongGuess;
      return { success: true };
    }

    await db.runTransaction(async (firestoreTransaction) => {
      const transactionSnap = await firestoreTransaction.get(transactionRef);
      if (!transactionSnap.exists) {
        throw new HttpsError("not-found", "Transaction not found.");
      }
      const data = transactionSnap.data()!;
      switch (action) {
        case "acceptOffer": {
          requireParticipant(uid, data, "seller");
          if (data.status !== "awaiting_seller_response" || data.mode !== "offer") {
            throw new HttpsError("failed-precondition", "There is no offer waiting for your response.");
          }
          const amount = validAmount(
            data.buyerOfferAmount ?? data.currentAmount,
            listedPriceFor(data) * MIN_NEGOTIATION_PERCENT,
            listedPriceFor(data)
          );
          firestoreTransaction.update(transactionRef, {
            acceptedAmount: amount,
            ...commissionFields(amount),
            currentAmount: amount,
            status: "awaiting_payment",
            paymentStatus: "unpaid",
            lastActionBy: "seller",
            canCounter: false,
            canBuyerRespondToCounter: false,
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "rejectOffer": {
          requireParticipant(uid, data, "seller");
          if (data.status !== "awaiting_seller_response" || data.mode !== "offer") {
            throw new HttpsError("failed-precondition", "There is no offer waiting for your response.");
          }
          firestoreTransaction.update(transactionRef, {
            status: "rejected",
            lastActionBy: "seller",
            canCounter: false,
            canBuyerRespondToCounter: false,
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "counterOffer": {
          requireParticipant(uid, data, "seller");
          if (data.status !== "awaiting_seller_response" || data.mode !== "offer") {
            throw new HttpsError("failed-precondition", "There is no offer waiting for a counter-offer.");
          }
          const amount = validAmount(
            request.data?.amount,
            listedPriceFor(data) * MIN_NEGOTIATION_PERCENT,
            listedPriceFor(data)
          );
          firestoreTransaction.update(transactionRef, {
            counterOfferAmount: amount,
            ...commissionFields(amount),
            currentAmount: amount,
            status: "awaiting_buyer_response",
            lastActionBy: "seller",
            negotiationRound: Number(data.negotiationRound || 0) + 1,
            canCounter: true,
            canBuyerRespondToCounter: true,
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "acceptCounter": {
          requireParticipant(uid, data, "buyer");
          if (data.status !== "awaiting_buyer_response" || data.canBuyerRespondToCounter !== true) {
            throw new HttpsError("failed-precondition", "There is no counter-offer waiting for your response.");
          }
          const amount = validAmount(
            data.counterOfferAmount ?? data.currentAmount,
            listedPriceFor(data) * MIN_NEGOTIATION_PERCENT,
            listedPriceFor(data)
          );
          firestoreTransaction.update(transactionRef, {
            acceptedAmount: amount,
            ...commissionFields(amount),
            currentAmount: amount,
            status: "awaiting_payment",
            paymentStatus: "unpaid",
            lastActionBy: "buyer",
            canCounter: false,
            canBuyerRespondToCounter: false,
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "rejectCounter": {
          requireParticipant(uid, data, "buyer");
          if (data.status !== "awaiting_buyer_response" || data.canBuyerRespondToCounter !== true) {
            throw new HttpsError("failed-precondition", "There is no counter-offer waiting for your response.");
          }
          firestoreTransaction.update(transactionRef, {
            status: "cancelled",
            lastActionBy: "buyer",
            canCounter: false,
            canBuyerRespondToCounter: false,
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "cancelBuyNow": {
          requireParticipant(uid, data, "buyer");
          if (data.mode !== "buy_now" || data.status !== "awaiting_payment") {
            throw new HttpsError("failed-precondition", "This purchase can no longer be cancelled.");
          }
          firestoreTransaction.update(transactionRef, {
            status: "cancelled",
            lastActionBy: "buyer",
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "submitPayment": {
          requireParticipant(uid, data, "buyer");
          const method = request.data?.paymentMethod;
          const deliveryMethod = request.data?.deliveryMethod;
          if (data.status !== "awaiting_payment" || data.paymentStatus === "paid") {
            throw new HttpsError("failed-precondition", "This transaction is not ready for payment.");
          }
          if (method !== "cash" && method !== "eft") {
            throw new HttpsError("invalid-argument", "Choose Cash or EFT.");
          }
          if (deliveryMethod !== "pickup") {
            throw new HttpsError("failed-precondition", "Only in-person pickup is currently available.");
          }
          const productRef = db.collection("products").doc(String(data.productId || ""));
          const productSnap = await firestoreTransaction.get(productRef);
          assertListingAvailable(productSnap.data(), String(data.sellerId || ""));

          const note = typeof request.data?.paymentNote === "string"
            ? request.data.paymentNote.trim().slice(0, 300)
            : "";
          const reference = method === "eft"
            ? `ZAMA-${transactionId.slice(-6).toUpperCase()}`
            : `CASH-${transactionId}-${now}`;
          firestoreTransaction.update(transactionRef, {
            status: "payment_submitted",
            paymentStatus: "submitted",
            paymentProvider: method,
            paymentMethod: method,
            deliveryMethod: "pickup",
            paymentReference: reference,
            paymentSubmittedAt: FieldValue.serverTimestamp(),
            devPaymentNote: note || (method === "cash"
              ? "Buyer confirmed cash payment arranged for pickup"
              : "Buyer submitted EFT proof of payment via WhatsApp"),
            lastActionBy: "buyer",
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "confirmCashPayment": {
          requireParticipant(uid, data, "seller");
          if (
            data.status !== "payment_submitted" ||
            data.paymentStatus !== "submitted" ||
            data.paymentMethod !== "cash"
          ) {
            throw new HttpsError("failed-precondition", "There is no cash payment awaiting your confirmation.");
          }
          const productRef = db.collection("products").doc(String(data.productId || ""));
          const productSnap = await firestoreTransaction.get(productRef);
          assertListingAvailable(productSnap.data(), String(data.sellerId || ""));
          await assertNoOtherSecuredTransaction(
            db,
            firestoreTransaction,
            String(data.productId || ""),
            transactionId
          );

          // Reserve the listing so the seller cannot delete or edit it while
          // a buyer has an open paid transaction.
          firestoreTransaction.update(productRef, { reservedTransactionId: transactionId });
          firestoreTransaction.update(transactionRef, {
            status: "paid_secure",
            paymentStatus: "paid",
            // Zama does not hold cash, so escrow does not apply.
            escrowStatus: "not_applicable",
            settlement: "direct_cash",
            paymentProvider: providerFor("cash").id,
            lastActionBy: "seller",
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "rejectCashPayment": {
          requireParticipant(uid, data, "seller");
          if (
            data.status !== "payment_submitted" ||
            data.paymentStatus !== "submitted" ||
            data.paymentMethod !== "cash"
          ) {
            throw new HttpsError("failed-precondition", "There is no cash payment awaiting your review.");
          }
          firestoreTransaction.update(transactionRef, {
            status: "awaiting_payment",
            paymentStatus: "failed",
            escrowStatus: "not_funded",
            lastActionBy: "seller",
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "approveEft": {
          if (!adminAction) {
            throw new HttpsError("permission-denied", "Administrator access is required.");
          }
          if (
            data.status !== "payment_submitted" ||
            data.paymentStatus !== "submitted" ||
            data.paymentMethod !== "eft"
          ) {
            throw new HttpsError("failed-precondition", "This EFT payment is not awaiting review.");
          }
          const productRef = db.collection("products").doc(String(data.productId || ""));
          const productSnap = await firestoreTransaction.get(productRef);
          assertListingAvailable(productSnap.data(), String(data.sellerId || ""));
          await assertNoOtherSecuredTransaction(
            db,
            firestoreTransaction,
            String(data.productId || ""),
            transactionId
          );

          firestoreTransaction.update(productRef, { reservedTransactionId: transactionId });
          firestoreTransaction.update(transactionRef, {
            status: "paid_secure",
            paymentStatus: "paid",
            escrowStatus: "held",
            settlement: "escrow",
            paymentProvider: providerFor("eft").id,
            lastActionBy: "admin",
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "rejectEft": {
          if (!adminAction) {
            throw new HttpsError("permission-denied", "Administrator access is required.");
          }
          if (
            data.status !== "payment_submitted" ||
            data.paymentStatus !== "submitted" ||
            data.paymentMethod !== "eft"
          ) {
            throw new HttpsError("failed-precondition", "This EFT payment is not awaiting review.");
          }
          firestoreTransaction.update(transactionRef, {
            status: "awaiting_payment",
            paymentStatus: "failed",
            escrowStatus: "not_funded",
            lastActionBy: "admin",
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        case "cancelPaidTransaction": {
          const isBuyer = data.buyerId === uid;
          const isSeller = data.sellerId === uid;
          if (!isBuyer && !isSeller && !adminCanCancel) {
            throw new HttpsError("permission-denied", "You are not part of this transaction.");
          }
          if (!SECURED_STATUSES.includes(String(data.status)) || !paymentIsSecured(data)) {
            throw new HttpsError("failed-precondition", "This transaction cannot be cancelled at this stage.");
          }
          const reason =
            typeof request.data?.reason === "string" ? request.data.reason.trim().slice(0, 300) : "";
          const productRef = db.collection("products").doc(String(data.productId || ""));
          const secretRef = db.collection("transactionMeetupSecrets").doc(transactionId);
          const productSnap = await firestoreTransaction.get(productRef);
          const role = isBuyer ? "buyer" : isSeller ? "seller" : "admin";

          // Cash was never held by Zama, so there is nothing to refund. An EFT
          // payment is held by Zama, so it moves to an admin-reviewed refund.
          const outcome =
            data.paymentMethod === "cash"
              ? { status: "cancelled", paymentStatus: "unpaid", escrowStatus: "not_applicable" }
              : { status: "refund_pending", escrowStatus: "held", refundRequestedBy: role };

          firestoreTransaction.update(transactionRef, {
            ...outcome,
            meetupStatus: "not_ready",
            cancelReason: reason,
            cancelledBy: role,
            lastActionBy: role,
            updatedAt: FieldValue.serverTimestamp(),
          });
          firestoreTransaction.delete(secretRef);
          if (productSnap.exists && productSnap.data()?.reservedTransactionId === transactionId) {
            firestoreTransaction.update(productRef, { reservedTransactionId: FieldValue.delete() });
          }
          break;
        }

        case "approveRefund": {
          if (!adminAction) {
            throw new HttpsError("permission-denied", "Administrator access is required.");
          }
          if (
            data.status !== "refund_pending" ||
            data.paymentMethod !== "eft" ||
            data.escrowStatus !== "held"
          ) {
            throw new HttpsError("failed-precondition", "This transaction is not awaiting a refund.");
          }
          firestoreTransaction.update(transactionRef, {
            status: "refunded",
            paymentStatus: "refunded",
            escrowStatus: "refunded",
            lastActionBy: "admin",
            refundedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
          break;
        }

        default:
          throw new HttpsError("invalid-argument", "Unsupported transaction action.");
      }
    });

    return { success: true };
  });

  const getMeetupCredentials = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to view meetup credentials.");
    }
    await assertActiveUser(db, request.auth!.uid);
    const transactionId = requireText(request.data?.transactionId, "Transaction ID");
    const transactionSnap = await db.collection("transactions").doc(transactionId).get();
    if (!transactionSnap.exists) {
      throw new HttpsError("not-found", "Transaction not found.");
    }
    const transaction = transactionSnap.data()!;
    requireParticipant(request.auth.uid, transaction, "buyer");
    if (
      transaction.paymentMethod === "cash" ||
      transaction.status !== "meetup_ready" ||
      transaction.meetupStatus !== "ready" ||
      !paymentIsSecured(transaction)
    ) {
      throw new HttpsError("failed-precondition", "Meetup credentials are not available.");
    }

    const secretSnap = await db.collection("transactionMeetupSecrets").doc(transactionId).get();
    if (!secretSnap.exists) {
      throw new HttpsError("not-found", "Meetup credentials are unavailable.");
    }
    const secret = secretSnap.data()!;
    if (secret.used === true || typeof secret.expiresAt !== "number" || Date.now() > secret.expiresAt) {
      throw new HttpsError("deadline-exceeded", "Meetup credentials have expired.");
    }

    return {
      qrCodeValue: secret.qrCodeValue,
      meetupPin: secret.meetupPin,
      qrExpiresAt: secret.expiresAt,
    };
  });

  return {
    createMarketplaceTransaction,
    manageTransaction,
    getMeetupCredentials,
  };
}
