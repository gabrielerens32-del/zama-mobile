// Tests the real sendFoodMessage function and the contact-detail filter.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const { createFoodChat, containsBlockedContent } = require("../lib/foodChat.js");

let db;
let send;

const call = (uid, data) => send.run({ auth: { uid }, data, rawRequest: {} });
const messages = () =>
  [...db.entries()].filter(([path]) => path.startsWith("foodOrders/order-1/messages/")).map(([, value]) => value);

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

beforeEach(() => {
  db = createFakeDb();
  send = createFoodChat(db).sendFoodMessage;
  db.seed("foodOrders/order-1", { buyerId: "buyer-1", sellerId: "seller-1", status: "Accepted" });
});

test("the buyer and the seller can each send, with their own role", async () => {
  await call("buyer-1", { orderId: "order-1", text: "Is it still hot?" });
  await call("seller-1", { orderId: "order-1", text: "Yes, ready in 10 minutes" });

  const sent = messages();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent.map((m) => [m.senderId, m.senderRole]), [
    ["buyer-1", "buyer"],
    ["seller-1", "seller"],
  ]);
});

test("a sender and role in the request are ignored", async () => {
  await call("seller-1", { orderId: "order-1", text: "On my way", senderId: "buyer-1", senderRole: "buyer" });
  const [message] = messages();
  assert.equal(message.senderId, "seller-1");
  assert.equal(message.senderRole, "seller");
});

test("someone outside the order cannot post", async () => {
  await assertCode(call("outsider-1", { orderId: "order-1", text: "hello" }), "permission-denied");
  assert.equal(messages().length, 0);
});

test("a message with contact details is rejected and nothing is stored", async () => {
  await assertCode(call("buyer-1", { orderId: "order-1", text: "text me on 081 234 5678" }), "failed-precondition");
  assert.equal(messages().length, 0);
});

test("empty, whitespace and over-long messages are rejected", async () => {
  await assertCode(call("buyer-1", { orderId: "order-1", text: "   " }), "invalid-argument");
  await assertCode(call("buyer-1", { orderId: "order-1", text: "a".repeat(501) }), "invalid-argument");
  await assertCode(call("buyer-1", { orderId: "", text: "hi" }), "invalid-argument");
});

test("chat is closed once an order is cancelled", async () => {
  db.seed("foodOrders/order-1", { ...db.read("foodOrders/order-1"), status: "Cancelled" });
  await assertCode(call("buyer-1", { orderId: "order-1", text: "hello?" }), "failed-precondition");
});

test("the same person cannot flood the chat", async () => {
  await call("buyer-1", { orderId: "order-1", text: "one" });
  await assertCode(call("buyer-1", { orderId: "order-1", text: "two" }), "resource-exhausted");
  // The other party is not slowed down by it.
  await call("seller-1", { orderId: "order-1", text: "reply" });
  assert.equal(messages().length, 2);
});

test("a missing order is reported as not found", async () => {
  await assertCode(call("buyer-1", { orderId: "nope", text: "hi" }), "not-found");
});

test("the contact filter blocks the usual ways round it", () => {
  const blocked = [
    "call me on 0812345678",
    "081 234 5678",
    "081.234.5678",
    "+264 81 234 5678",
    "my number is 0 8 1 2 3 4 5 6 7 8", // spaced digits are joined only between neighbouring digits
    "add me on whatsapp",
    "What s App me",
    "w.h.a.t.s.a.p.p",
    "wa.me/26481234567",
    "find me on instagram",
    "my telegram is @someone",
    "t.me/someone",
    "email me at bob@gmail.com",
    "see https://example.com",
    "www.example.com",
    "DM me",
    "contact me later",
  ];
  for (const text of blocked) {
    assert.equal(containsBlockedContent(text), true, `should block: ${text}`);
  }
});

test("the contact filter lets ordinary order talk through", () => {
  const allowed = [
    "Is it still hot?",
    "Ready in 10 minutes",
    "I'm at the gate, blue door",
    "Total is N$150 for 2",
    "2 x 45 = 90",
    "Please add extra sauce",
    "Can you bring change for N$200?",
    "I'll be there at 18:30",
  ];
  for (const text of allowed) {
    assert.equal(containsBlockedContent(text), false, `should allow: ${text}`);
  }
});
