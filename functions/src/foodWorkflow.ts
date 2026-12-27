import { getAuth } from "firebase-admin/auth";
import { FieldValue, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { LedgerBatch, addSellerEntries } from "./commissions";
import { FOOD_COMMISSION_RATE, planFoodSale, toCents } from "./walletLedger";
import { assertActiveUser } from "./adminAuth";

const MAX_ORDER_QUANTITY = 20;
const MAX_REVIEW_LENGTH = 500;

type FoodOrderStatus =
  | "Pending"
  | "Accepted"
  | "Preparing"
  | "Ready"
  | "On The Way"
  | "Delivered"
  | "Cancelled";

const ORDER_STATUSES: FoodOrderStatus[] = [
  "Pending",
  "Accepted",
  "Preparing",
  "Ready",
  "On The Way",
  "Delivered",
  "Cancelled",
];

// Which statuses each role may move an order to, from each current status.
// Delivered and Cancelled are final.
const SELLER_TRANSITIONS: Record<string, FoodOrderStatus[]> = {
  Pending: ["Accepted", "Cancelled"],
  Accepted: ["Preparing", "Cancelled"],
  Preparing: ["Ready", "On The Way", "Cancelled"],
  Ready: ["On The Way", "Delivered", "Cancelled"],
  "On The Way": ["Delivered"],
};

// A buyer may only cancel before the seller has accepted the order.
const BUYER_TRANSITIONS: Record<string, FoodOrderStatus[]> = {
  Pending: ["Cancelled"],
};

const STATUS_TIMESTAMP_FIELD: Partial<Record<FoodOrderStatus, string>> = {
  Accepted: "acceptedAt",
  Preparing: "preparingAt",
  Ready: "readyAt",
  "On The Way": "onTheWayAt",
  Delivered: "deliveredAt",
  Cancelled: "cancelledAt",
};

function requireText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpsError("invalid-argument", `${field} is required.`);
  }
  return value.trim();
}

// Food prices are stored as display strings such as "N$45" or "45.50".
export function parseFoodPrice(value: unknown): number {
  const text = String(value ?? "");
  const price = Number(text.replace(/[^0-9.]/g, ""));
  if (text.includes("-") || !Number.isFinite(price) || price <= 0) {
    throw new HttpsError("failed-precondition", "This food item has an invalid price.");
  }
  return Math.round(price * 100) / 100;
}

type UserLookup = (uid: string) => Promise<{ displayName?: string | null; phoneNumber?: string | null } | null>;

const defaultLookup: UserLookup = (uid) => getAuth().getUser(uid).catch(() => null);

export function createFoodWorkflow(db: Firestore, lookupUser: UserLookup = defaultLookup) {
  const placeFoodOrder = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to place an order.");
    }
    await assertActiveUser(db, request.auth!.uid);
    const buyerId = request.auth.uid;
    const foodId = requireText(request.data?.foodId, "Food ID");
    const quantity = Number(request.data?.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ORDER_QUANTITY) {
      throw new HttpsError("invalid-argument", "The order quantity is invalid.");
    }

    const foodRef = db.collection("foods").doc(foodId);
    const orderRef = db.collection("foodOrders").doc();
    const buyerRecord = await lookupUser(buyerId);
    const buyerPhone = buyerRecord?.phoneNumber || "";

    // Phone numbers come from the account, never from the listing, so a
    // seller cannot publish someone else's number (or a fake one).
    const listing = await foodRef.get();
    if (!listing.exists) {
      throw new HttpsError("not-found", "This food item no longer exists.");
    }
    const listedSellerId = String(listing.data()?.sellerId || "");
    const sellerRecord = listedSellerId ? await lookupUser(listedSellerId) : null;

    const orderId = await db.runTransaction(async (tx) => {
      const foodSnap = await tx.get(foodRef);
      if (!foodSnap.exists) {
        throw new HttpsError("not-found", "This food item no longer exists.");
      }
      const food = foodSnap.data()!;
      const sellerId = String(food.sellerId || "");
      if (sellerId !== listedSellerId) {
        throw new HttpsError("aborted", "This listing changed. Please try again.");
      }
      if (!sellerId) {
        throw new HttpsError("failed-precondition", "This food item has no seller.");
      }
      if (sellerId === buyerId) {
        throw new HttpsError("permission-denied", "You cannot order your own food.");
      }
      const stock = Number(food.quantity);
      if (food.moderationStatus === "hidden" || food.available === false || !Number.isFinite(stock) || stock < quantity) {
        throw new HttpsError("failed-precondition", "This item is out of stock.");
      }

      const unitPrice = parseFoodPrice(food.price);
      const remaining = stock - quantity;
      const sellerPhone = sellerRecord?.phoneNumber || "";

      tx.update(foodRef, { quantity: remaining, available: remaining > 0 });
      tx.create(orderRef, {
        id: orderRef.id,
        foodId,
        foodName: String(food.name || "Food item"),
        foodImage: String(food.image || ""),
        quantity,
        unitPrice,
        totalPrice: Math.round(unitPrice * quantity * 100) / 100,
        buyerId,
        buyerName: buyerRecord?.displayName || "Buyer",
        buyerPhone,
        sellerId,
        sellerName: sellerRecord?.displayName || String(food.sellerName || "Seller"),
        sellerPhone,
        paymentMethod: "Cash",
        deliveryMethod: String(food.delivery || "Pickup"),
        status: "Pending",
        createdAt: Date.now(),
      });
      return orderRef.id;
    });

    return { success: true, orderId };
  });

  const updateFoodOrderStatus = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to continue.");
    }
    await assertActiveUser(db, request.auth!.uid);
    const uid = request.auth.uid;
    const orderId = requireText(request.data?.orderId, "Order ID");
    const nextStatus = request.data?.status as FoodOrderStatus;
    if (!ORDER_STATUSES.includes(nextStatus)) {
      throw new HttpsError("invalid-argument", "The order status is invalid.");
    }

    const orderRef = db.collection("foodOrders").doc(orderId);

    await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new HttpsError("not-found", "Order not found.");
      }
      const order = orderSnap.data() as DocumentData;
      const isSeller = order.sellerId === uid;
      const isBuyer = order.buyerId === uid;
      if (!isSeller && !isBuyer) {
        throw new HttpsError("permission-denied", "You are not allowed to update this order.");
      }

      const allowed = isSeller
        ? SELLER_TRANSITIONS[order.status] ?? []
        : BUYER_TRANSITIONS[order.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new HttpsError(
          "failed-precondition",
          `This order cannot move from ${order.status} to ${nextStatus}.`
        );
      }

      const updates: DocumentData = {
        status: nextStatus,
        updatedAt: FieldValue.serverTimestamp(),
      };
      const timestampField = STATUS_TIMESTAMP_FIELD[nextStatus];
      if (timestampField) updates[timestampField] = Date.now();

      // Food is paid in cash to the seller. Completed food orders are commission-free;
      // only the seller's gross sales total is recorded.
      if (nextStatus === "Delivered") {
        const sellerId = String(order.sellerId);
        const grossCents = toCents(Number(order.totalPrice));
        const commissionCents = Math.round(grossCents * FOOD_COMMISSION_RATE);

        const batch = new LedgerBatch(db, tx);
        await batch.load(sellerId);
        await addSellerEntries(batch, {
          sellerId,
          sellerPhone: typeof order.sellerPhone === "string" ? order.sellerPhone : undefined,
          entries: planFoodSale(batch.current(sellerId), { sellerId, orderId, grossCents }),
          newReceivable:
            commissionCents > 0
              ? {
                  id: `food_${orderId}`,
                  sellerId,
                  source: "food",
                  sourceId: orderId,
                  commissionCents,
                  collectedCents: 0,
                  agentId: null,
                  agentShareCents: 0,
                  agentReleasedCents: 0,
                  createdAt: Date.now(),
                }
              : undefined,
          createdBy: "system",
        });
        batch.flush();
        updates.commissionCents = commissionCents;
        updates.commissionRate = FOOD_COMMISSION_RATE;
      }

      // A cancelled order returns its stock to the listing.
      if (nextStatus === "Cancelled") {
        const foodRef = db.collection("foods").doc(String(order.foodId || ""));
        const foodSnap = await tx.get(foodRef);
        if (foodSnap.exists) {
          const restored = Number(foodSnap.data()?.quantity || 0) + Number(order.quantity || 0);
          tx.update(foodRef, { quantity: restored, available: restored > 0 });
        }
      }

      tx.update(orderRef, updates);
    });

    return { success: true };
  });

  const submitFoodReview = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to leave a review.");
    }
    await assertActiveUser(db, request.auth!.uid);
    const uid = request.auth.uid;
    const foodId = requireText(request.data?.foodId, "Food ID");
    const rating = Number(request.data?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new HttpsError("invalid-argument", "Rating must be a whole number from 1 to 5.");
    }
    const comment = requireText(request.data?.comment, "Review comment").slice(0, MAX_REVIEW_LENGTH);
    const userName =
      typeof request.data?.userName === "string" && request.data.userName.trim()
        ? request.data.userName.trim().slice(0, 60)
        : "Zama User";

    // Only buyers whose order was delivered can review.
    const delivered = await db
      .collection("foodOrders")
      .where("buyerId", "==", uid)
      .where("foodId", "==", foodId)
      .where("status", "==", "Delivered")
      .limit(1)
      .get();
    if (delivered.empty) {
      throw new HttpsError("permission-denied", "You can review this food after your order is delivered.");
    }

    const foodRef = db.collection("foods").doc(foodId);
    await db.runTransaction(async (tx) => {
      const foodSnap = await tx.get(foodRef);
      if (!foodSnap.exists) {
        throw new HttpsError("not-found", "This food item no longer exists.");
      }
      const food = foodSnap.data()!;
      if (food.sellerId === uid) {
        throw new HttpsError("permission-denied", "You cannot review your own food.");
      }

      // One review per buyer: a new review replaces that buyer's earlier one.
      const existing: DocumentData[] = Array.isArray(food.reviewList) ? food.reviewList : [];
      const reviewList = [
        ...existing.filter((item) => item?.userId !== uid),
        { userId: uid, userName, comment, rating, createdAt: Date.now() },
      ];
      const average =
        reviewList.reduce((sum, item) => sum + Number(item.rating || 0), 0) / reviewList.length;

      tx.update(foodRef, {
        reviewList,
        reviews: reviewList.length,
        rating: Math.round(average * 10) / 10,
      });
    });

    return { success: true };
  });

  return { placeFoodOrder, updateFoodOrderStatus, submitFoodReview };
}
