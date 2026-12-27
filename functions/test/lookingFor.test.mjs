import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const { createLookingFor } = require("../lib/lookingFor.js");

let db;
let create;
let respond;
let notices;

const callCreate = (uid, data, provider = "phone") => create.run({
  auth: uid ? { uid, token: { firebase: { sign_in_provider: provider } } } : null,
  data,
  rawRequest: {},
});
const call = (uid, data, provider = "phone") => respond.run({
  auth: uid ? { uid, token: { firebase: { sign_in_provider: provider } } } : null,
  data,
  rawRequest: {},
});
async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

beforeEach(() => {
  db = createFakeDb();
  notices = [];
  const workflow = createLookingFor(db, async (_db, userId, notice) => notices.push({ userId, notice }));
  create = workflow.createLookingForRequest;
  respond = workflow.respondToLookingFor;
  db.seed("users/buyer-1", { fullName: "Buyer One" });
  db.seed("lookingForRequests/request-1", {
    requesterId: "buyer-1",
    requesterName: "Buyer One",
    title: "Used laptop",
    status: "open",
  });
  db.seed("users/seller-1", { fullName: "Seller One" });
  db.seed("products/laptop-1", {
    sellerId: "seller-1",
    title: "Used laptop",
    price: 4200,
    status: "active",
    reservedTransactionId: null,
  });
});

test("a signed-in buyer can create a Looking For request using their saved profile name", async () => {
  const result = await callCreate("buyer-1", {
    title: "Used laptop",
    description: "Looking for a working laptop in good condition.",
    category: "Laptops",
    location: "Walvis Bay",
    university: "",
    maxPrice: 5000,
  });
  assert.equal(result.success, true);
  const saved = db.read(`lookingForRequests/${result.requestId}`);
  assert.equal(saved.requesterId, "buyer-1");
  assert.equal(saved.requesterName, "Buyer One");
  assert.equal(saved.title, "Used laptop");
  assert.equal(saved.status, "open");
});

test("anonymous users and contact details cannot create Looking For requests", async () => {
  await assertCode(callCreate("guest-1", {
    title: "Laptop", description: "Need a laptop", category: "Laptops", location: "Walvis Bay",
  }, "anonymous"), "unauthenticated");
  await assertCode(callCreate("buyer-1", {
    title: "Laptop", description: "WhatsApp me on 081 234 5678", category: "Laptops", location: "Walvis Bay",
  }), "failed-precondition");
  await assertCode(callCreate("buyer-1", {
    title: "", description: "Need a laptop", category: "Laptops", location: "Walvis Bay",
  }), "invalid-argument");
  await assertCode(callCreate("buyer-1", {
    title: "Laptop", description: "Need a laptop", category: "Laptops", location: "Walvis Bay", maxPrice: -5,
  }), "invalid-argument");
});

test("a signed-in seller can respond and the requester is notified", async () => {
  const result = await call("seller-1", { requestId: "request-1", message: "I have one in good condition.", productId: "laptop-1" });
  assert.equal(result.success, true);
  const saved = db.read("lookingForResponses/request-1_seller-1");
  assert.equal(saved.sellerId, "seller-1");
  assert.equal(saved.requesterId, "buyer-1");
  assert.equal(saved.sellerName, "Seller One");
  assert.equal(saved.message, "I have one in good condition.");
  assert.equal(saved.productId, "laptop-1");
  assert.equal(saved.productTitle, "Used laptop");
  assert.equal(saved.productPrice, 4200);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].userId, "buyer-1");
  assert.equal(notices[0].notice.type, "looking_for");
});

test("anonymous users cannot respond", async () => {
  await assertCode(call("guest-1", { requestId: "request-1", message: "I have one" }, "anonymous"), "unauthenticated");
});

test("a seller cannot respond to their own request", async () => {
  await assertCode(call("buyer-1", { requestId: "request-1", message: "I found one", productId: "laptop-1" }), "permission-denied");
  assert.equal(notices.length, 0);
});

test("closed and missing requests cannot receive responses", async () => {
  db.seed("lookingForRequests/closed", { requesterId: "buyer-1", title: "Desk", status: "closed" });
  await assertCode(call("seller-1", { requestId: "closed", message: "I have one", productId: "laptop-1" }), "failed-precondition");
  await assertCode(call("seller-1", { requestId: "missing", message: "I have one", productId: "laptop-1" }), "not-found");
});

test("a seller must attach an active listing they own", async () => {
  await assertCode(call("seller-1", { requestId: "request-1", message: "I have one" }), "invalid-argument");
  db.seed("products/not-mine", { sellerId: "other-seller", title: "Other item", price: 10, status: "active" });
  await assertCode(call("seller-1", { requestId: "request-1", message: "I have one", productId: "not-mine" }), "failed-precondition");
  db.seed("products/reserved", { sellerId: "seller-1", title: "Reserved", price: 10, status: "active", reservedTransactionId: "tx-1" });
  await assertCode(call("seller-1", { requestId: "request-1", message: "I have one", productId: "reserved" }), "failed-precondition");
  db.seed("products/no-price", { sellerId: "seller-1", title: "No price", price: 0, status: "active" });
  await assertCode(call("seller-1", { requestId: "request-1", message: "I have one", productId: "no-price" }), "failed-precondition");
  db.seed("products/hidden", { sellerId: "seller-1", title: "Hidden item", price: 100, status: "active", moderationStatus: "hidden" });
  await assertCode(call("seller-1", { requestId: "request-1", message: "I have one", productId: "hidden" }), "failed-precondition");
});

test("empty, overlong and contact-detail responses are rejected", async () => {
  await assertCode(call("seller-1", { requestId: "request-1", message: "  ", productId: "laptop-1" }), "invalid-argument");
  await assertCode(call("seller-1", { requestId: "request-1", message: "x".repeat(501), productId: "laptop-1" }), "invalid-argument");
  await assertCode(call("seller-1", { requestId: "request-1", message: "WhatsApp me on 081 234 5678", productId: "laptop-1" }), "failed-precondition");
  assert.equal(notices.length, 0);
});

test("retries do not create duplicate responses or notifications", async () => {
  await call("seller-1", { requestId: "request-1", message: "I have one", productId: "laptop-1" });
  const result = await call("seller-1", { requestId: "request-1", message: "I have another", productId: "laptop-1" });
  assert.equal(result.alreadyResponded, true);
  assert.equal(notices.length, 1);
  assert.equal([...db.entries()].filter(([path]) => path.startsWith("lookingForResponses/")).length, 1);
});
