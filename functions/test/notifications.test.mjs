// Push delivery, device registration, and who is told about what.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const n = require("../lib/notifications.js");
const payments = require("../lib/payments.js");

let db;
const inApp = () => [...db.entries()].filter(([p]) => p.startsWith("notifications/")).map(([, v]) => v);

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

beforeEach(() => {
  db = createFakeDb();
});

const GOOD = "ExponentPushToken[abcdefghijklmnop12345]";
const notice = { title: "Hi", body: "There", type: "test", relatedId: "r1", route: "/x" };

// ---------------- delivery ----------------

test("a notification is saved in the app even when the person has no device registered", async () => {
  await n.notifyUser(db, "u1", notice, async () => assert.fail("nothing to push to"));
  assert.equal(inApp().length, 1);
  assert.equal(inApp()[0].userId, "u1");
  assert.equal(inApp()[0].read, false);
  assert.equal(inApp()[0].route, "/x");
});

test("a push is sent to every device the person has registered, and only theirs", async () => {
  db.seed("pushTokens/a", { userId: "u1", token: "ExponentPushToken[AAAAAAAAAAAA]" });
  db.seed("pushTokens/b", { userId: "u1", token: "ExponentPushToken[BBBBBBBBBBBB]" });
  db.seed("pushTokens/c", { userId: "someone-else", token: "ExponentPushToken[CCCCCCCCCCCC]" });

  let sent;
  await n.notifyUser(db, "u1", notice, async (messages) => {
    sent = messages;
    return messages.map(() => ({ status: "ok" }));
  });

  assert.equal(sent.length, 2);
  assert.deepEqual(sent.map((m) => m.to).sort(), ["ExponentPushToken[AAAAAAAAAAAA]", "ExponentPushToken[BBBBBBBBBBBB]"]);
  assert.equal(sent[0].title, "Hi");
  assert.equal(sent[0].data.route, "/x");
});

test("a failing push never stops the in-app notification", async () => {
  db.seed("pushTokens/a", { userId: "u1", token: GOOD });
  await n.notifyUser(db, "u1", notice, async () => {
    throw new Error("Expo is down");
  });
  assert.equal(inApp().length, 1);
});

test("a device that is no longer registered is forgotten", async () => {
  db.seed("pushTokens/dead", { userId: "u1", token: "ExponentPushToken[DEADDEADDEAD]" });
  db.seed("pushTokens/live", { userId: "u1", token: "ExponentPushToken[LIVELIVELIVE]" });

  await n.notifyUser(db, "u1", notice, async (messages) =>
    messages.map((m) => (m.to.includes("DEAD") ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" }))
  );
  assert.equal(db.read("pushTokens/dead"), undefined);
  assert.ok(db.read("pushTokens/live"));
});

test("a transient push error does not delete a device", async () => {
  db.seed("pushTokens/a", { userId: "u1", token: GOOD });
  await n.notifyUser(db, "u1", notice, async () => [{ status: "error", details: { error: "MessageRateExceeded" } }]);
  assert.ok(db.read("pushTokens/a"));
});

test("notifying nobody does nothing", async () => {
  await n.notifyUser(db, "", notice);
  assert.equal(inApp().length, 0);
});

test("admins are notified, and only admins", async () => {
  db.seed("users/admin-1", { isAdmin: true });
  db.seed("users/admin-2", { isAdmin: true });
  db.seed("users/normal", { isAdmin: false });
  await n.notifyAdmins(db, notice, async () => []);
  assert.deepEqual(inApp().map((x) => x.userId).sort(), ["admin-1", "admin-2"]);
});

// ---------------- device registration ----------------

const register = (uid, data) => n.createPushTokens(db).registerPushToken.run({ auth: uid ? { uid } : undefined, data, rawRequest: {} });
const unregister = (uid, data) => n.createPushTokens(db).unregisterPushToken.run({ auth: uid ? { uid } : undefined, data, rawRequest: {} });
const tokens = () => [...db.entries()].filter(([p]) => p.startsWith("pushTokens/")).map(([, v]) => v);

test("a signed-in person can register a device", async () => {
  await register("u1", { token: GOOD, platform: "android" });
  assert.equal(tokens().length, 1);
  assert.equal(tokens()[0].userId, "u1");
  assert.equal(tokens()[0].platform, "android");
});

test("registering needs sign-in, a real Expo token and a known platform", async () => {
  await assertCode(register(undefined, { token: GOOD, platform: "ios" }), "unauthenticated");
  await assertCode(register("u1", { token: "not-a-token", platform: "ios" }), "invalid-argument");
  await assertCode(register("u1", { token: "ExponentPushToken[x]", platform: "ios" }), "invalid-argument");
  await assertCode(register("u1", { token: GOOD, platform: "windows" }), "invalid-argument");
  await assertCode(register("u1", { platform: "ios" }), "invalid-argument");
  assert.equal(tokens().length, 0);
});

test("registering the same device twice keeps one record, and the new sign-in takes it over", async () => {
  await register("u1", { token: GOOD, platform: "ios" });
  await register("u2", { token: GOOD, platform: "ios" });
  assert.equal(tokens().length, 1);
  assert.equal(tokens()[0].userId, "u2");
});

test("someone can only remove their own device", async () => {
  await register("u1", { token: GOOD, platform: "ios" });
  await unregister("u2", { token: GOOD });
  assert.equal(tokens().length, 1);
  await unregister("u1", { token: GOOD });
  assert.equal(tokens().length, 0);
});

// ---------------- who is told about what ----------------

test("food: the seller hears about a new order, the buyer about each step", () => {
  const order = { sellerId: "s", buyerId: "b", foodName: "Kapana", quantity: 2 };
  const created = n.planFoodOrderNotices(undefined, order, "o1");
  assert.deepEqual(created.map((p) => p.userId), ["s"]);
  assert.equal(created[0].notice.route, "/seller-food-orders");

  const accepted = n.planFoodOrderNotices({ ...order, status: "Pending" }, { ...order, status: "Accepted" }, "o1");
  assert.deepEqual(accepted.map((p) => p.userId), ["b"]);
  assert.equal(accepted[0].notice.route, "/food-orders");

  assert.deepEqual(n.planFoodOrderNotices({ ...order, status: "Accepted" }, { ...order, status: "Accepted" }, "o1"), []);
});

test("food: payment reported by buyer alerts seller, and seller confirmation alerts buyer", () => {
  const order = { sellerId: "s", buyerId: "b", foodName: "Vetkoek", status: "Pending", paymentStatus: "awaiting_payment" };
  const reported = n.planFoodOrderNotices(order, { ...order, paymentStatus: "buyer_marked_paid" }, "o2");
  assert.deepEqual(reported.map((p) => p.userId), ["s"]);
  assert.equal(reported[0].notice.route, "/seller-food-orders");
  const confirmed = n.planFoodOrderNotices({ ...order, paymentStatus: "buyer_marked_paid" }, { ...order, paymentStatus: "paid" }, "o2");
  assert.deepEqual(confirmed.map((p) => p.userId), ["b"]);
  assert.equal(confirmed[0].notice.route, "/food-orders");
});

test("food: a cancelled order is reported to both sides", () => {
  const order = { sellerId: "s", buyerId: "b", foodName: "Kapana" };
  const planned = n.planFoodOrderNotices({ ...order, status: "Pending" }, { ...order, status: "Cancelled" }, "o1");
  assert.deepEqual(planned.map((p) => p.userId).sort(), ["b", "s"]);
});

test("chat: the other person is told, never the sender", () => {
  const order = { buyerId: "b", sellerId: "s" };
  assert.deepEqual(n.planChatNotice(order, { senderId: "b", text: "Hello" }, "o1").map((p) => p.userId), ["s"]);
  assert.deepEqual(n.planChatNotice(order, { senderId: "s", text: "Hello" }, "o1").map((p) => p.userId), ["b"]);
  assert.equal(n.planChatNotice(order, { senderId: "s", text: "x".repeat(500) }, "o1")[0].notice.body.length, 90);
});

const insp = { productTitle: "iPhone", town: "Windhoek", requesterId: "r", sellerId: "s", agentId: "a", status: "INSPECTION_REQUESTED", feeStatus: "unpaid" };

test("inspection: payment, assignment, approval and cancellation reach the right people", () => {
  assert.deepEqual(n.planInspectionNotices(insp, { ...insp, feeStatus: "paid" }, "i1").map((p) => p.userId), ["r"]);

  const assigned = n.planInspectionNotices({ ...insp, agentId: undefined }, { ...insp, status: "AGENT_ASSIGNED" }, "i1");
  assert.deepEqual(assigned.map((p) => p.userId).sort(), ["a", "r"]);
  assert.equal(assigned.find((p) => p.userId === "a").notice.route, "/agent/inspection/i1");

  const approved = n.planInspectionNotices({ ...insp, status: "INSPECTION_IN_PROGRESS" }, { ...insp, status: "INSPECTED" }, "i1");
  assert.deepEqual(approved.map((p) => p.userId).sort(), ["a", "r", "s"]);
  assert.equal(approved.find((p) => p.userId === "r").notice.title, "Inspection report ready");

  const cancelled = n.planInspectionNotices(insp, { ...insp, status: "INSPECTION_CANCELLED", feeStatus: "refund_due" }, "i1");
  assert.deepEqual(cancelled.map((p) => p.userId), ["r"]);
  assert.match(cancelled[0].notice.body, /refunded/);
});

test("inspection: a rejected report tells the agent what to fix, and nothing changes means no message", () => {
  const rejected = n.planInspectionNotices({ ...insp, reportStatus: "submitted" }, { ...insp, reportStatus: "rejected", reviewNote: "Blurry photos" }, "i1");
  assert.deepEqual(rejected.map((p) => p.userId), ["a"]);
  assert.equal(rejected[0].notice.body, "Blurry photos");
  assert.deepEqual(n.planInspectionNotices(insp, { ...insp }, "i1"), []);
});

test("wallet: money events are announced to the person they affect", () => {
  const release = n.planWalletNotice({ id: "e1", sellerId: "s", type: "escrow_release", balanceDeltaCents: 85000 });
  assert.equal(release[0].userId, "s");
  assert.match(release[0].notice.body, /N\$ 850\.00/);
  assert.match(n.planWalletNotice({ sellerId: "a", type: "agent_share_release", balanceDeltaCents: 4500 })[0].notice.body, /N\$ 45\.00/);
  // Internal bookkeeping entries stay silent.
  assert.deepEqual(n.planWalletNotice({ sellerId: "s", type: "sale_pending", pendingDeltaCents: 100 }), []);
  assert.deepEqual(n.planWalletNotice({ sellerId: "s", type: "debt_offset", debtDeltaCents: -100 }), []);
});

// ---------------- payment providers ----------------

test("payments: every method resolves to a provider that cannot release money by itself", () => {
  assert.equal(payments.providerFor("eft").id, "manual_eft");
  assert.equal(payments.providerFor("cash").id, "direct_cash");
  assert.equal(payments.providerFor(undefined).id, "manual_eft");
  assert.equal(payments.providerFor("eft").heldByZama, true);
  assert.equal(payments.providerFor("cash").heldByZama, false); // Zama never holds cash
  assert.equal(payments.providerFor("eft").confirmation, "manual");
});

test("payments: references are stable and never collide across kinds", () => {
  assert.equal(payments.paymentReference("inspection", "abcdef123456"), "ZAMA-INSP-123456");
  assert.equal(payments.paymentReference("commission", "abcdef123456"), "ZAMA-DEBT-123456");
  assert.notEqual(payments.paymentReference("inspection", "x12345"), payments.paymentReference("commission", "x12345"));
});
