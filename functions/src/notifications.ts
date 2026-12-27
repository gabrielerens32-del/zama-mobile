import * as crypto from "crypto";
import { FieldValue, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { HttpsError, onCall } from "firebase-functions/v2/https";

// ---- push delivery (Expo's push service, for Android and iOS) ----

export type PushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default";
  channelId?: string;
};

type PushTicket = { status: "ok" | "error"; details?: { error?: string } };
export type PushSender = (messages: PushMessage[]) => Promise<PushTicket[]>;

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export const expoPushSender: PushSender = async (messages) => {
  const tickets: PushTicket[] = [];
  // Expo accepts at most 100 messages per request.
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(chunk),
    });
    const body = (await response.json()) as { data?: PushTicket[] };
    tickets.push(...(body.data ?? chunk.map(() => ({ status: "error" as const }))));
  }
  return tickets;
};

export type Notice = {
  title: string;
  body: string;
  type: string;
  relatedId?: string;
  route?: string; // where the app opens when the notification is tapped
};

// Writes the in-app notification, then tries to push it to the person's
// devices. The in-app notification is the one that must succeed: a push can
// fail for ordinary reasons (no device registered, offline phone), so it never
// causes an error.
export async function notifyUser(
  db: Firestore,
  userId: string,
  notice: Notice,
  sender: PushSender = expoPushSender
): Promise<void> {
  if (!userId) return;

  await db.collection("notifications").add({
    userId,
    title: notice.title,
    body: notice.body,
    type: notice.type,
    relatedId: notice.relatedId ?? "",
    route: notice.route ?? "",
    read: false,
    createdAt: FieldValue.serverTimestamp(),
  });

  try {
    const tokens = await db.collection("pushTokens").where("userId", "==", userId).get();
    if (tokens.empty) return;

    const messages: PushMessage[] = tokens.docs.map((doc) => ({
      to: String(doc.data().token),
      title: notice.title,
      body: notice.body,
      sound: "default",
      channelId: "default",
      data: { route: notice.route ?? "", type: notice.type, relatedId: notice.relatedId ?? "" },
    }));
    const tickets = await sender(messages);

    // A device that has uninstalled the app or turned notifications off is
    // reported once; stop sending to it.
    await Promise.all(
      tickets.map((ticket, index) =>
        ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered"
          ? tokens.docs[index].ref.delete()
          : Promise.resolve()
      )
    );
  } catch (error) {
    logger.warn("Push notification could not be sent", { userId, error: String(error) });
  }
}

export async function notifyAdmins(db: Firestore, notice: Notice, sender?: PushSender): Promise<void> {
  const admins = await db.collection("users").where("isAdmin", "==", true).limit(50).get();
  await Promise.all(admins.docs.map((doc) => notifyUser(db, doc.id, notice, sender)));
}

// ---- device registration ----

const TOKEN_PATTERN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/;

export function createPushTokens(db: Firestore) {
  const tokenRef = (token: string) => db.collection("pushTokens").doc(crypto.createHash("sha256").update(token).digest("hex").slice(0, 40));

  const registerPushToken = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") throw new HttpsError("unauthenticated", "Please sign in to continue.");
    const token = typeof request.data?.token === "string" ? request.data.token.trim() : "";
    const platform = request.data?.platform;
    if (!TOKEN_PATTERN.test(token)) throw new HttpsError("invalid-argument", "That is not a valid push token.");
    if (platform !== "ios" && platform !== "android") throw new HttpsError("invalid-argument", "Unknown platform.");

    // A phone belongs to whoever is signed in on it now, so a token registered
    // by someone else earlier is taken over.
    await tokenRef(token).set({ userId: request.auth.uid, token, platform, updatedAt: Date.now() });
    return { success: true };
  });

  const unregisterPushToken = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") throw new HttpsError("unauthenticated", "Please sign in to continue.");
    const token = typeof request.data?.token === "string" ? request.data.token.trim() : "";
    if (!token) throw new HttpsError("invalid-argument", "A token is required.");
    const snap = await tokenRef(token).get();
    if (snap.exists && snap.data()?.userId === request.auth.uid) await tokenRef(token).delete();
    return { success: true };
  });

  return { registerPushToken, unregisterPushToken };
}

// ---- who should hear about what (pure, so it can be tested) ----

export type Planned = { userId: string; notice: Notice };

const ex = (text: unknown, max = 90) => String(text ?? "").slice(0, max);

export function planFoodOrderNotices(before: DocumentData | undefined, after: DocumentData, orderId: string): Planned[] {
  const food = ex(after.foodName, 60) || "your food";
  if (!before) {
    return [
      {
        userId: String(after.sellerId),
        notice: { title: "New food order", body: `${ex(after.quantity)} × ${food} ordered.`, type: "food_order", relatedId: orderId, route: "/seller-food-orders" },
      },
    ];
  }
  const planned: Planned[] = [];
  if (before.paymentStatus !== after.paymentStatus) {
    if (after.paymentStatus === "buyer_marked_paid") {
      planned.push({ userId: String(after.sellerId), notice: { title: "Food payment reported", body: "Buyer says they paid for " + food + ". Please check your account and confirm receipt.", type: "food_order", relatedId: orderId, route: "/seller-food-orders" } });
    } else if (after.paymentStatus === "paid") {
      planned.push({ userId: String(after.buyerId), notice: { title: "Food payment confirmed", body: "The seller confirmed receipt of payment for " + food + ".", type: "food_order", relatedId: orderId, route: "/food-orders" } });
    }
  }
  if (before.status === after.status) return planned;

  const buyerText: Record<string, string> = {
    Accepted: `The seller accepted your order for ${food}.`,
    Preparing: `Your ${food} is being prepared.`,
    Ready: `Your ${food} is ready.`,
    "On The Way": `Your ${food} is on the way.`,
    Delivered: `Your ${food} was delivered. Enjoy! You can now leave a review.`,
    Cancelled: `Your order for ${food} was cancelled.`,
  };
  if (buyerText[after.status]) {
    planned.push({
      userId: String(after.buyerId),
      notice: { title: `Order ${String(after.status).toLowerCase()}`, body: buyerText[after.status], type: "food_order", relatedId: orderId, route: "/food-orders" },
    });
  }
  // A buyer who cancels is telling the seller.
  if (after.status === "Cancelled") {
    planned.push({
      userId: String(after.sellerId),
      notice: { title: "Order cancelled", body: `An order for ${food} was cancelled.`, type: "food_order", relatedId: orderId, route: "/seller-food-orders" },
    });
  }
  return planned;
}

export function planChatNotice(order: DocumentData, message: DocumentData, orderId: string): Planned[] {
  const recipient = message.senderId === order.buyerId ? order.sellerId : order.buyerId;
  if (!recipient || recipient === message.senderId) return [];
  return [
    {
      userId: String(recipient),
      notice: { title: "New message", body: ex(message.text), type: "food_chat", relatedId: orderId, route: `/food-chat/${orderId}` },
    },
  ];
}

export function planInspectionNotices(before: DocumentData, after: DocumentData, id: string): Planned[] {
  const title = ex(after.productTitle, 60) || "an item";
  const to = (userId: unknown, notice: Notice): Planned[] => (userId ? [{ userId: String(userId), notice }] : []);
  const planned: Planned[] = [];

  if (before.feeStatus !== "paid" && after.feeStatus === "paid") {
    planned.push(...to(after.requesterId, { title: "Payment received", body: `Zama received your inspection fee for ${title}. An agent will be assigned.`, type: "inspection", relatedId: id, route: `/inspection/${id}` }));
  }
  if (after.status === "AGENT_ASSIGNED" && (before.status !== "AGENT_ASSIGNED" || before.agentId !== after.agentId)) {
    planned.push(...to(after.agentId, { title: "New inspection assigned", body: `${title} in ${ex(after.town)}.`, type: "inspection", relatedId: id, route: `/agent/inspection/${id}` }));
    if (before.agentId !== after.agentId && before.status === "INSPECTION_REQUESTED") {
      planned.push(...to(after.requesterId, { title: "Agent assigned", body: `A Zama Agent will inspect ${title}.`, type: "inspection", relatedId: id, route: `/inspection/${id}` }));
    }
  }
  if (before.reportStatus !== "rejected" && after.reportStatus === "rejected") {
    planned.push(...to(after.agentId, { title: "Changes requested", body: ex(after.reviewNote, 120) || "Zama asked you to look again.", type: "inspection", relatedId: id, route: `/agent/inspection/${id}` }));
  }
  if (before.status !== "INSPECTED" && after.status === "INSPECTED") {
    planned.push(...to(after.requesterId, { title: "Inspection report ready", body: `The report for ${title} is ready to read.`, type: "inspection", relatedId: id, route: `/inspection/${id}` }));
    planned.push(...to(after.sellerId, { title: "Your item was inspected", body: `${title} now shows the INSPECTED badge.`, type: "inspection", relatedId: id, route: `/inspection/${id}` }));
    planned.push(...to(after.agentId, { title: "Report approved", body: "Your inspection fee was added to your earnings.", type: "inspection", relatedId: id, route: "/seller-wallet" }));
  }
  if (before.status !== "INSPECTION_CANCELLED" && after.status === "INSPECTION_CANCELLED") {
    const refund = after.feeStatus === "refund_due" ? " Your fee will be refunded." : "";
    planned.push(...to(after.requesterId, { title: "Inspection cancelled", body: `The inspection of ${title} was cancelled.${refund}`, type: "inspection", relatedId: id, route: `/inspection/${id}` }));
  }
  return planned;
}

export function planWalletNotice(entry: DocumentData): Planned[] {
  const rands = (cents: number) => `N$ ${(Math.abs(cents) / 100).toFixed(2)}`;
  const messages: Record<string, { title: string; body: string }> = {
    escrow_release: { title: "Funds released", body: `${rands(entry.balanceDeltaCents)} was added to your available balance.` },
    payout: { title: "Payout recorded", body: `${rands(entry.balanceDeltaCents)} was paid out to you.` },
    debt_payment: { title: "Payment recorded", body: `Zama recorded your commission payment of ${rands(entry.debtDeltaCents)}.` },
    inspection_fee: { title: "Inspection fee earned", body: `${rands(entry.balanceDeltaCents)} was added to your earnings.` },
    agent_share_release: { title: "Commission share released", body: `${rands(entry.balanceDeltaCents)} is now available.` },
  };
  const message = messages[String(entry.type)];
  if (!message || !entry.sellerId) return [];
  return [{ userId: String(entry.sellerId), notice: { ...message, type: "wallet", relatedId: String(entry.id || ""), route: "/seller-wallet" } }];
}
