"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTransactionWorkflow = createTransactionWorkflow;
const crypto = __importStar(require("crypto"));
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const MIN_NEGOTIATION_PERCENT = 0.5;
const MEETUP_TTL_MS = 30 * 60 * 1000;
function requireText(value, field) {
    if (typeof value !== "string" || !value.trim()) {
        throw new https_1.HttpsError("invalid-argument", `${field} is required.`);
    }
    return value.trim();
}
function requireParticipant(uid, transaction, role) {
    if (transaction[`${role}Id`] !== uid) {
        throw new https_1.HttpsError("permission-denied", "You are not allowed to perform this action.");
    }
}
function listedPriceFor(transaction) {
    const listedPrice = Number(transaction.listedPrice);
    if (!Number.isFinite(listedPrice) || listedPrice <= 0) {
        throw new https_1.HttpsError("failed-precondition", "This transaction has an invalid listed price.");
    }
    return listedPrice;
}
function validAmount(value, minimum, maximum) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0 || amount < minimum || amount > maximum) {
        throw new https_1.HttpsError("invalid-argument", "The transaction amount is invalid.");
    }
    return amount;
}
function createTransactionWorkflow(db) {
    const createMarketplaceTransaction = (0, https_1.onCall)(async (request) => {
        if (!request.auth) {
            throw new https_1.HttpsError("unauthenticated", "Please sign in to start a transaction.");
        }
        const buyerId = request.auth.uid;
        const productId = requireText(request.data?.productId, "Product ID");
        const mode = request.data?.mode;
        if (mode !== "buy_now" && mode !== "offer") {
            throw new https_1.HttpsError("invalid-argument", "Transaction mode is invalid.");
        }
        const productRef = db.collection("products").doc(productId);
        const initialProductSnap = await productRef.get();
        if (!initialProductSnap.exists) {
            throw new https_1.HttpsError("not-found", "This listing no longer exists.");
        }
        const initialProduct = initialProductSnap.data();
        const sellerId = String(initialProduct.sellerId || "");
        if (!sellerId || sellerId === buyerId) {
            throw new https_1.HttpsError("permission-denied", "You cannot buy or negotiate your own listing.");
        }
        const buyerRecord = await (0, auth_1.getAuth)().getUser(buyerId);
        let sellerPhone = "";
        try {
            const sellerRecord = await (0, auth_1.getAuth)().getUser(sellerId);
            sellerPhone = sellerRecord.phoneNumber || "";
        }
        catch {
            sellerPhone = "";
        }
        const transactionRef = db.collection("transactions").doc();
        const created = await db.runTransaction(async (firestoreTransaction) => {
            const productSnap = await firestoreTransaction.get(productRef);
            if (!productSnap.exists) {
                throw new https_1.HttpsError("not-found", "This listing no longer exists.");
            }
            const product = productSnap.data();
            const currentSellerId = String(product.sellerId || "");
            const listedPrice = Number(product.price);
            if (currentSellerId !== sellerId ||
                product.isSold === true ||
                product.status !== "active") {
                throw new https_1.HttpsError("failed-precondition", "This listing is no longer available.");
            }
            if (!Number.isFinite(listedPrice) || listedPrice <= 0) {
                throw new https_1.HttpsError("failed-precondition", "This listing has an invalid price.");
            }
            const amount = mode === "buy_now"
                ? listedPrice
                : validAmount(request.data?.amount, listedPrice * MIN_NEGOTIATION_PERCENT, listedPrice);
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
                createdAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            };
            firestoreTransaction.create(transactionRef, payload);
            return payload.status;
        });
        return { success: true, transactionId: transactionRef.id, status: created };
    });
    const manageTransaction = (0, https_1.onCall)(async (request) => {
        if (!request.auth) {
            throw new https_1.HttpsError("unauthenticated", "Please sign in to continue.");
        }
        const uid = request.auth.uid;
        const action = request.data?.action;
        const allowedActions = [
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
            "prepareMeetup",
            "completeMeetup",
        ];
        if (!allowedActions.includes(action)) {
            throw new https_1.HttpsError("invalid-argument", "Unknown transaction action.");
        }
        const adminAction = action === "approveEft" || action === "rejectEft";
        if (adminAction) {
            const adminSnap = await db.collection("users").doc(uid).get();
            if (!adminSnap.exists || adminSnap.data()?.isAdmin !== true) {
                throw new https_1.HttpsError("permission-denied", "Only an authorised Zama administrator can review EFT payments.");
            }
        }
        const transactionId = requireText(request.data?.transactionId, "Transaction ID");
        const transactionRef = db.collection("transactions").doc(transactionId);
        const now = Date.now();
        if (action === "prepareMeetup") {
            const qrCodeValue = `ZAMAQR-${transactionId}-${crypto.randomBytes(32).toString("hex")}`;
            const sellerPin = crypto.randomInt(1000, 10000).toString();
            const expiresAt = now + MEETUP_TTL_MS;
            const secretRef = db.collection("transactionMeetupSecrets").doc(transactionId);
            await db.runTransaction(async (firestoreTransaction) => {
                const transactionSnap = await firestoreTransaction.get(transactionRef);
                if (!transactionSnap.exists) {
                    throw new https_1.HttpsError("not-found", "Transaction not found.");
                }
                const data = transactionSnap.data();
                requireParticipant(uid, data, "seller");
                const paymentIsSecured = data.paymentStatus === "paid" && data.escrowStatus === "held";
                if (!paymentIsSecured) {
                    throw new https_1.HttpsError("failed-precondition", "Payment must be confirmed before preparing the meetup.");
                }
                if (data.status === "meetup_ready") {
                    const existingSecret = await firestoreTransaction.get(secretRef);
                    const existing = existingSecret.data();
                    if (existingSecret.exists &&
                        existing?.used !== true &&
                        typeof existing?.expiresAt === "number" &&
                        Date.now() <= existing.expiresAt) {
                        throw new https_1.HttpsError("failed-precondition", "A meetup QR code is already active.");
                    }
                }
                else if (data.status !== "paid_secure") {
                    throw new https_1.HttpsError("failed-precondition", "This transaction is not ready for meetup preparation.");
                }
                firestoreTransaction.set(secretRef, {
                    qrCodeValue,
                    sellerPin,
                    expiresAt,
                    used: false,
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                });
                firestoreTransaction.update(transactionRef, {
                    status: "meetup_ready",
                    meetupStatus: "ready",
                    qrExpiresAt: expiresAt,
                    qrCodeValue: firestore_1.FieldValue.delete(),
                    sellerPin: firestore_1.FieldValue.delete(),
                    lastActionBy: "seller",
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            });
            return { success: true, qrCodeValue, sellerPin, qrExpiresAt: expiresAt };
        }
        if (action === "completeMeetup") {
            const qrValue = requireText(request.data?.qrValue, "Meetup QR value");
            const secretRef = db.collection("transactionMeetupSecrets").doc(transactionId);
            await db.runTransaction(async (firestoreTransaction) => {
                const transactionSnap = await firestoreTransaction.get(transactionRef);
                if (!transactionSnap.exists) {
                    throw new https_1.HttpsError("not-found", "Transaction not found.");
                }
                const data = transactionSnap.data();
                requireParticipant(uid, data, "buyer");
                if (data.status !== "meetup_ready" || data.meetupStatus !== "ready") {
                    throw new https_1.HttpsError("failed-precondition", "This meetup is not ready to complete.");
                }
                const productRef = db.collection("products").doc(String(data.productId || ""));
                const [secretSnap, productSnap] = await Promise.all([
                    firestoreTransaction.get(secretRef),
                    firestoreTransaction.get(productRef),
                ]);
                if (!secretSnap.exists) {
                    throw new https_1.HttpsError("failed-precondition", "Meetup credentials are unavailable. Ask the seller to prepare the meetup again.");
                }
                const secret = secretSnap.data();
                if (secret.used === true || secret.qrCodeValue !== qrValue) {
                    throw new https_1.HttpsError("permission-denied", "The meetup QR code is invalid or has already been used.");
                }
                if (typeof secret.expiresAt !== "number" || Date.now() > secret.expiresAt) {
                    throw new https_1.HttpsError("deadline-exceeded", "The meetup QR code has expired. Ask the seller to prepare a new meetup.");
                }
                if (!productSnap.exists) {
                    throw new https_1.HttpsError("not-found", "The product listing could not be found.");
                }
                const product = productSnap.data();
                if (product.sellerId !== data.sellerId ||
                    product.isSold === true ||
                    product.status !== "active") {
                    throw new https_1.HttpsError("failed-precondition", "This listing is no longer available.");
                }
                firestoreTransaction.update(transactionRef, {
                    status: "completed",
                    meetupStatus: "done",
                    escrowStatus: "ready_to_release",
                    lastActionBy: "buyer",
                    completedAt: firestore_1.FieldValue.serverTimestamp(),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                firestoreTransaction.update(productRef, {
                    status: "sold",
                    isSold: true,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                firestoreTransaction.delete(secretRef);
            });
            return { success: true };
        }
        await db.runTransaction(async (firestoreTransaction) => {
            const transactionSnap = await firestoreTransaction.get(transactionRef);
            if (!transactionSnap.exists) {
                throw new https_1.HttpsError("not-found", "Transaction not found.");
            }
            const data = transactionSnap.data();
            switch (action) {
                case "acceptOffer": {
                    requireParticipant(uid, data, "seller");
                    if (data.status !== "awaiting_seller_response" || data.mode !== "offer") {
                        throw new https_1.HttpsError("failed-precondition", "There is no offer waiting for your response.");
                    }
                    const amount = validAmount(data.buyerOfferAmount ?? data.currentAmount, listedPriceFor(data) * MIN_NEGOTIATION_PERCENT, listedPriceFor(data));
                    firestoreTransaction.update(transactionRef, {
                        acceptedAmount: amount,
                        currentAmount: amount,
                        status: "awaiting_payment",
                        paymentStatus: "unpaid",
                        lastActionBy: "seller",
                        canCounter: false,
                        canBuyerRespondToCounter: false,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "rejectOffer": {
                    requireParticipant(uid, data, "seller");
                    if (data.status !== "awaiting_seller_response" || data.mode !== "offer") {
                        throw new https_1.HttpsError("failed-precondition", "There is no offer waiting for your response.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "rejected",
                        lastActionBy: "seller",
                        canCounter: false,
                        canBuyerRespondToCounter: false,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "counterOffer": {
                    requireParticipant(uid, data, "seller");
                    if (data.status !== "awaiting_seller_response" || data.mode !== "offer") {
                        throw new https_1.HttpsError("failed-precondition", "There is no offer waiting for a counter-offer.");
                    }
                    const amount = validAmount(request.data?.amount, listedPriceFor(data) * MIN_NEGOTIATION_PERCENT, listedPriceFor(data));
                    firestoreTransaction.update(transactionRef, {
                        counterOfferAmount: amount,
                        currentAmount: amount,
                        status: "awaiting_buyer_response",
                        lastActionBy: "seller",
                        negotiationRound: Number(data.negotiationRound || 0) + 1,
                        canCounter: true,
                        canBuyerRespondToCounter: true,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "acceptCounter": {
                    requireParticipant(uid, data, "buyer");
                    if (data.status !== "awaiting_buyer_response" || data.canBuyerRespondToCounter !== true) {
                        throw new https_1.HttpsError("failed-precondition", "There is no counter-offer waiting for your response.");
                    }
                    const amount = validAmount(data.counterOfferAmount ?? data.currentAmount, listedPriceFor(data) * MIN_NEGOTIATION_PERCENT, listedPriceFor(data));
                    firestoreTransaction.update(transactionRef, {
                        acceptedAmount: amount,
                        currentAmount: amount,
                        status: "awaiting_payment",
                        paymentStatus: "unpaid",
                        lastActionBy: "buyer",
                        canCounter: false,
                        canBuyerRespondToCounter: false,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "rejectCounter": {
                    requireParticipant(uid, data, "buyer");
                    if (data.status !== "awaiting_buyer_response" || data.canBuyerRespondToCounter !== true) {
                        throw new https_1.HttpsError("failed-precondition", "There is no counter-offer waiting for your response.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "cancelled",
                        lastActionBy: "buyer",
                        canCounter: false,
                        canBuyerRespondToCounter: false,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "cancelBuyNow": {
                    requireParticipant(uid, data, "buyer");
                    if (data.mode !== "buy_now" || data.status !== "awaiting_payment") {
                        throw new https_1.HttpsError("failed-precondition", "This purchase can no longer be cancelled.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "cancelled",
                        lastActionBy: "buyer",
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "submitPayment": {
                    requireParticipant(uid, data, "buyer");
                    const method = request.data?.paymentMethod;
                    const deliveryMethod = request.data?.deliveryMethod;
                    if (data.status !== "awaiting_payment" || data.paymentStatus === "paid") {
                        throw new https_1.HttpsError("failed-precondition", "This transaction is not ready for payment.");
                    }
                    if (method !== "cash" && method !== "eft") {
                        throw new https_1.HttpsError("invalid-argument", "Choose Cash or EFT.");
                    }
                    if (deliveryMethod !== "pickup") {
                        throw new https_1.HttpsError("failed-precondition", "Only in-person pickup is currently available.");
                    }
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
                        paymentSubmittedAt: firestore_1.FieldValue.serverTimestamp(),
                        devPaymentNote: note || (method === "cash"
                            ? "Buyer confirmed cash payment arranged for pickup"
                            : "Buyer submitted EFT proof of payment via WhatsApp"),
                        lastActionBy: "buyer",
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "confirmCashPayment": {
                    requireParticipant(uid, data, "seller");
                    if (data.status !== "payment_submitted" ||
                        data.paymentStatus !== "submitted" ||
                        data.paymentMethod !== "cash") {
                        throw new https_1.HttpsError("failed-precondition", "There is no cash payment awaiting your confirmation.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "paid_secure",
                        paymentStatus: "paid",
                        escrowStatus: "held",
                        lastActionBy: "seller",
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "rejectCashPayment": {
                    requireParticipant(uid, data, "seller");
                    if (data.status !== "payment_submitted" ||
                        data.paymentStatus !== "submitted" ||
                        data.paymentMethod !== "cash") {
                        throw new https_1.HttpsError("failed-precondition", "There is no cash payment awaiting your review.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "awaiting_payment",
                        paymentStatus: "failed",
                        escrowStatus: "not_funded",
                        lastActionBy: "seller",
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "approveEft": {
                    if (!adminAction) {
                        throw new https_1.HttpsError("permission-denied", "Administrator access is required.");
                    }
                    if (data.status !== "payment_submitted" ||
                        data.paymentStatus !== "submitted" ||
                        data.paymentMethod !== "eft") {
                        throw new https_1.HttpsError("failed-precondition", "This EFT payment is not awaiting review.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "paid_secure",
                        paymentStatus: "paid",
                        escrowStatus: "held",
                        lastActionBy: "admin",
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                case "rejectEft": {
                    if (!adminAction) {
                        throw new https_1.HttpsError("permission-denied", "Administrator access is required.");
                    }
                    if (data.status !== "payment_submitted" ||
                        data.paymentStatus !== "submitted" ||
                        data.paymentMethod !== "eft") {
                        throw new https_1.HttpsError("failed-precondition", "This EFT payment is not awaiting review.");
                    }
                    firestoreTransaction.update(transactionRef, {
                        status: "awaiting_payment",
                        paymentStatus: "failed",
                        escrowStatus: "not_funded",
                        lastActionBy: "admin",
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    break;
                }
                default:
                    throw new https_1.HttpsError("invalid-argument", "Unsupported transaction action.");
            }
        });
        return { success: true };
    });
    const getMeetupCredentials = (0, https_1.onCall)(async (request) => {
        if (!request.auth) {
            throw new https_1.HttpsError("unauthenticated", "Please sign in to view meetup credentials.");
        }
        const transactionId = requireText(request.data?.transactionId, "Transaction ID");
        const transactionSnap = await db.collection("transactions").doc(transactionId).get();
        if (!transactionSnap.exists) {
            throw new https_1.HttpsError("not-found", "Transaction not found.");
        }
        const transaction = transactionSnap.data();
        requireParticipant(request.auth.uid, transaction, "seller");
        if (transaction.status !== "meetup_ready" || transaction.meetupStatus !== "ready") {
            throw new https_1.HttpsError("failed-precondition", "Meetup credentials are not available.");
        }
        const secretSnap = await db.collection("transactionMeetupSecrets").doc(transactionId).get();
        if (!secretSnap.exists) {
            throw new https_1.HttpsError("not-found", "Meetup credentials are unavailable.");
        }
        const secret = secretSnap.data();
        if (secret.used === true || typeof secret.expiresAt !== "number" || Date.now() > secret.expiresAt) {
            throw new https_1.HttpsError("deadline-exceeded", "Meetup credentials have expired.");
        }
        return {
            qrCodeValue: secret.qrCodeValue,
            sellerPin: secret.sellerPin,
            qrExpiresAt: secret.expiresAt,
        };
    });
    return {
        createMarketplaceTransaction,
        manageTransaction,
        getMeetupCredentials,
    };
}
//# sourceMappingURL=transactionWorkflow.js.map