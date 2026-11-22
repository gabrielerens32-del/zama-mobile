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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAccount = exports.onTransactionChange = exports.verifyMeetup = exports.generateMeetupCode = exports.confirmPayment = exports.createPayment = exports.verifyOtp = exports.sendOtp = void 0;
const cors_1 = __importDefault(require("cors"));
const crypto = __importStar(require("crypto"));
const admin = __importStar(require("firebase-admin"));
const functions = __importStar(require("firebase-functions"));
const params_1 = require("firebase-functions/params");
const firestore_1 = require("firebase-functions/v2/firestore");
const https_1 = require("firebase-functions/v2/https");
admin.initializeApp();
const db = admin.firestore();
const corsHandler = (0, cors_1.default)({ origin: true });
const twilioAccountSid = (0, params_1.defineSecret)("TWILIO_ACCOUNT_SID");
const twilioAuthToken = (0, params_1.defineSecret)("TWILIO_AUTH_TOKEN");
const twilioPhoneNumber = (0, params_1.defineSecret)("TWILIO_PHONE_NUMBER");
const OTP_TTL_MS = 5 * 60 * 1000; // code expires 5 minutes after it's sent
const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // must wait 45s between sends to the same number
const MAX_VERIFY_ATTEMPTS = 5; // lock the code after this many wrong tries
const MAX_SENDS_PER_DAY = 10; // per phone number, resets every 24h from first send that day
const DAY_MS = 24 * 60 * 60 * 1000;
function hashCode(code, phoneNumber) {
    return crypto.createHash("sha256").update(`${phoneNumber}:${code}`).digest("hex");
}
/**
 * Generates a 6-digit code, stores its hash (with expiry + attempt count)
 * in Firestore, and texts it via plain Twilio SMS. Client calls this when
 * the user taps "Get OTP".
 */
exports.sendOtp = (0, https_1.onCall)({ secrets: [twilioAccountSid, twilioAuthToken, twilioPhoneNumber] }, async (request) => {
    var _a;
    const phoneNumber = (_a = request.data) === null || _a === void 0 ? void 0 : _a.phoneNumber;
    if (!phoneNumber || typeof phoneNumber !== "string" || !/^\+[1-9]\d{6,14}$/.test(phoneNumber)) {
        throw new https_1.HttpsError("invalid-argument", "A valid phoneNumber in +E.164 format is required.");
    }
    const otpRef = db.collection("otps").doc(phoneNumber);
    const rateLimitRef = db.collection("otpRateLimits").doc(phoneNumber);
    const [existingOtp, rateLimitSnap] = await Promise.all([
        otpRef.get(),
        rateLimitRef.get(),
    ]);
    if (existingOtp.exists) {
        const data = existingOtp.data();
        const age = Date.now() - data.createdAt;
        if (age < OTP_RESEND_COOLDOWN_MS) {
            throw new https_1.HttpsError("resource-exhausted", "Please wait a moment before requesting another code.");
        }
    }
    const now = Date.now();
    let sendCount = 1;
    let windowStart = now;
    if (rateLimitSnap.exists) {
        const rateLimitData = rateLimitSnap.data();
        const windowAge = now - rateLimitData.windowStart;
        if (windowAge < DAY_MS) {
            if (rateLimitData.count >= MAX_SENDS_PER_DAY) {
                throw new https_1.HttpsError("resource-exhausted", "Too many verification codes requested for this number today. Please try again tomorrow.");
            }
            sendCount = rateLimitData.count + 1;
            windowStart = rateLimitData.windowStart;
        }
    }
    const code = crypto.randomInt(100000, 999999).toString();
    await Promise.all([
        otpRef.set({
            hash: hashCode(code, phoneNumber),
            createdAt: now,
            expiresAt: now + OTP_TTL_MS,
            attempts: 0,
        }),
        rateLimitRef.set({
            count: sendCount,
            windowStart,
        }),
    ]);
    const client = require("twilio")(twilioAccountSid.value(), twilioAuthToken.value());
    try {
        await client.messages.create({
            to: phoneNumber,
            from: twilioPhoneNumber.value(),
            body: `Your ZAMA verification code is ${code}. It expires in 5 minutes.`,
        });
        return { success: true };
    }
    catch (error) {
        console.error("sendOtp error:", error);
        await otpRef.delete().catch(() => { });
        throw new https_1.HttpsError("internal", "Could not send the verification code. Please try again.");
    }
});
/**
 * Checks the code the user entered against the hash stored in Firestore.
 * On success, finds or creates the matching Firebase Auth user by phone
 * number and mints a custom token so the client can sign in.
 */
exports.verifyOtp = (0, https_1.onCall)(async (request) => {
    var _a;
    const { phoneNumber, code } = (_a = request.data) !== null && _a !== void 0 ? _a : {};
    if (!phoneNumber || !code) {
        throw new https_1.HttpsError("invalid-argument", "phoneNumber and code are required.");
    }
    const otpRef = db.collection("otps").doc(phoneNumber);
    const snap = await otpRef.get();
    if (!snap.exists) {
        throw new https_1.HttpsError("invalid-argument", "Request a new code and try again.");
    }
    const data = snap.data();
    if (Date.now() > data.expiresAt) {
        await otpRef.delete();
        throw new https_1.HttpsError("invalid-argument", "That code has expired. Request a new one.");
    }
    if (data.attempts >= MAX_VERIFY_ATTEMPTS) {
        await otpRef.delete();
        throw new https_1.HttpsError("invalid-argument", "Too many attempts. Request a new code.");
    }
    if (hashCode(String(code).trim(), phoneNumber) !== data.hash) {
        await otpRef.update({ attempts: admin.firestore.FieldValue.increment(1) });
        throw new https_1.HttpsError("invalid-argument", "Incorrect code.");
    }
    await otpRef.delete();
    let userRecord;
    try {
        userRecord = await admin.auth().getUserByPhoneNumber(phoneNumber);
    }
    catch (error) {
        if (error.code === "auth/user-not-found") {
            userRecord = await admin.auth().createUser({ phoneNumber });
        }
        else {
            console.error("verifyOtp user lookup error:", error);
            throw new https_1.HttpsError("internal", "Could not complete sign-in. Please try again.");
        }
    }
    const token = await admin.auth().createCustomToken(userRecord.uid);
    return { token, uid: userRecord.uid };
});
exports.createPayment = functions.https.onRequest((req, res) => {
    corsHandler(req, res, async () => {
        try {
            const { productId, buyerId, sellerId, amount } = req.body;
            const paymentRef = `ZAMA-${Date.now()}`;
            await db.collection("transactions").doc(paymentRef).set({
                productId,
                buyerId,
                sellerId,
                amount,
                status: "pending",
                meetupStatus: "not_started",
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            res.status(200).json({
                success: true,
                paymentRef,
                message: "Payment session created",
            });
        }
        catch (error) {
            console.error("createPayment error:", error);
            res.status(500).json({
                success: false,
                error: "Failed to create payment",
            });
        }
    });
});
exports.confirmPayment = functions.https.onRequest((req, res) => {
    corsHandler(req, res, async () => {
        try {
            const { paymentRef } = req.body;
            await db.collection("transactions").doc(paymentRef).update({
                status: "paid",
            });
            res.status(200).json({
                success: true,
                message: "Payment confirmed",
            });
        }
        catch (error) {
            console.error("confirmPayment error:", error);
            res.status(500).json({
                success: false,
                error: "Payment confirmation failed",
            });
        }
    });
});
exports.generateMeetupCode = functions.https.onRequest((req, res) => {
    corsHandler(req, res, async () => {
        try {
            const { paymentRef } = req.body;
            const code = Math.floor(100000 + Math.random() * 900000).toString();
            await db.collection("transactions").doc(paymentRef).update({
                meetupCode: code,
                meetupStatus: "waiting",
            });
            res.status(200).json({
                success: true,
                code,
            });
        }
        catch (error) {
            console.error("generateMeetupCode error:", error);
            res.status(500).json({
                success: false,
                error: "Failed to generate meetup code",
            });
        }
    });
});
exports.verifyMeetup = functions.https.onRequest((req, res) => {
    corsHandler(req, res, async () => {
        try {
            const { paymentRef, code } = req.body;
            const doc = await db.collection("transactions").doc(paymentRef).get();
            if (!doc.exists) {
                res.status(404).json({
                    success: false,
                    error: "Transaction not found",
                });
                return;
            }
            const data = doc.data();
            if (!data || data.meetupCode !== code) {
                res.status(400).json({
                    success: false,
                    error: "Invalid code",
                });
                return;
            }
            await db.collection("transactions").doc(paymentRef).update({
                status: "completed",
                meetupStatus: "done",
            });
            res.status(200).json({
                success: true,
                message: "Transaction completed",
            });
        }
        catch (error) {
            console.error("verifyMeetup error:", error);
            res.status(500).json({
                success: false,
                error: "Verification failed",
            });
        }
    });
});
/**
 * Real in-app notifications — no push/FCM/dev-build required. Watches
 * every write to `transactions` and writes a notification document for
 * whichever party needs to know.
 */
exports.onTransactionChange = (0, firestore_1.onDocumentWritten)("transactions/{transactionId}", async (event) => {
    var _a, _b, _c, _d;
    const before = (_b = (_a = event.data) === null || _a === void 0 ? void 0 : _a.before) === null || _b === void 0 ? void 0 : _b.data();
    const after = (_d = (_c = event.data) === null || _c === void 0 ? void 0 : _c.after) === null || _d === void 0 ? void 0 : _d.data();
    if (!after)
        return;
    const transactionId = event.params.transactionId;
    const productTitle = after.productTitle || "an item";
    const notify = async (userId, title, body) => {
        if (!userId)
            return;
        await db.collection("notifications").add({
            userId,
            title,
            body,
            type: "transaction",
            relatedId: transactionId,
            read: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    };
    if (!before) {
        if (after.mode === "buy_now") {
            await notify(after.sellerId, "New purchase request", `Someone wants to buy "${productTitle}" now.`);
        }
        else {
            await notify(after.sellerId, "New offer received", `You received an offer on "${productTitle}".`);
        }
        return;
    }
    if (before.status === after.status)
        return;
    switch (after.status) {
        case "awaiting_buyer_response":
            await notify(after.buyerId, "Counter-offer received", `The seller sent a counter-offer on "${productTitle}".`);
            break;
        case "awaiting_payment":
            if (after.lastActionBy === "seller") {
                await notify(after.buyerId, "Offer accepted", `Your offer on "${productTitle}" was accepted. Payment is now due.`);
            }
            break;
        case "payment_submitted":
            await notify(after.sellerId, "Payment submitted", `Buyer confirmed payment for "${productTitle}".`);
            break;
        case "paid_secure":
            await notify(after.buyerId, "Payment confirmed", `Your payment for "${productTitle}" was confirmed by the seller.`);
            break;
        case "meetup_ready":
            await notify(after.buyerId, "Meetup ready", `The seller is ready to meet up for "${productTitle}".`);
            break;
        case "completed":
            await notify(after.buyerId, "Transaction completed", `Your deal for "${productTitle}" is complete.`);
            await notify(after.sellerId, "Transaction completed", `Your deal for "${productTitle}" is complete.`);
            break;
        case "cancelled":
        case "rejected": {
            const otherParty = after.lastActionBy === "buyer" ? after.sellerId : after.buyerId;
            await notify(otherParty, "Transaction ended", `The deal for "${productTitle}" was ${after.status}.`);
            break;
        }
    }
});
/**
 * Real account deletion — required by your own Privacy Policy and by
 * Google Play / Apple for any app with accounts. Deletes the user's
 * profile, their active product listings, their uploaded files, and their
 * Firebase Auth account itself. Transaction history is deliberately kept
 * (matches the retention language already drafted in the Privacy Policy:
 * financial records, fraud prevention, and dispute resolution reasons) —
 * only the live account and its active listings are removed.
 */
exports.deleteAccount = (0, https_1.onCall)(async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "You must be signed in to delete your account.");
    }
    const uid = request.auth.uid;
    try {
        const productsSnap = await db
            .collection("products")
            .where("sellerId", "==", uid)
            .get();
        const batch = db.batch();
        productsSnap.docs.forEach((docItem) => batch.delete(docItem.ref));
        batch.delete(db.collection("users").doc(uid));
        await batch.commit();
    }
    catch (error) {
        console.error("deleteAccount Firestore cleanup error:", error);
        throw new https_1.HttpsError("internal", "Could not delete your account data. Please try again.");
    }
    try {
        const bucket = admin.storage().bucket();
        await bucket.deleteFiles({ prefix: `profile-images/${uid}/` });
        await bucket.deleteFiles({ prefix: `product-images/${uid}/` });
        await bucket.deleteFiles({ prefix: `product-videos/${uid}/` });
    }
    catch (error) {
        console.error("deleteAccount storage cleanup error:", error);
        // Non-fatal — proceed with account deletion even if file cleanup fails.
    }
    await admin.auth().deleteUser(uid);
    return { success: true };
});
//# sourceMappingURL=index.js.map