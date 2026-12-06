// Exercises the real transaction workflow against a tiny in-memory Firestore
// fake. It covers the buyer-generates / seller-submits meetup handover.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { FieldValue } = require("firebase-admin/firestore");
const { createTransactionWorkflow } = require("../lib/transactionWorkflow.js");

const DELETE = FieldValue.delete();
const TIMESTAMP = FieldValue.serverTimestamp();

function createFakeDb() {
  const store = new Map();
  const key = (path) => path;
  const apply = (path, patch, merge) => {
    const current = store.get(key(path));
    const next = merge && current ? { ...current } : {};
    for (const [field, value] of Object.entries(patch)) {
      if (value === DELETE) delete next[field];
      else next[field] = value === TIMESTAMP ? new Date() : value;
    }
    store.set(key(path), next);
  };
  const ref = (collection, id) => {
    const path = `${collection}/${id}`;
    return {
      id,
      path,
      get: async () => ({ exists: store.has(path), id, data: () => store.get(path), ref: { path } }),
    };
  };
  let counter = 0;
  return {
    seed: (path, data) => store.set(path, data),
    read: (path) => store.get(path),
    collection: (name) => ({ doc: (id) => ref(name, id ?? `auto-${++counter}`) }),
    runTransaction: async (fn) => {
      const writes = [];
      const tx = {
        get: async (r) => r.get(),
        update: (r, data) => writes.push(() => apply(r.path, data, true)),
        set: (r, data) => writes.push(() => apply(r.path, data, false)),
        delete: (r) => writes.push(() => store.delete(r.path)),
        create: (r, data) => writes.push(() => apply(r.path, data, false)),
      };
      const result = await fn(tx); // a throw here discards every write
      writes.forEach((write) => write());
      return result;
    },
  };
}

let db;
let manage;
let credentials;

const call = (uid, data) => manage.run({ auth: { uid }, data, rawRequest: {} });
const prepare = () => call("buyer-1", { action: "prepareMeetup", transactionId: "tx-1" });
const complete = (uid, extra) => call(uid, { action: "completeMeetup", transactionId: "tx-1", ...extra });

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

beforeEach(async () => {
  db = createFakeDb();
  manage = createTransactionWorkflow(db).manageTransaction;
  db.seed("users/buyer-1", {});
  db.seed("users/seller-1", {});
  db.seed("products/product-1", { sellerId: "seller-1", status: "active", isSold: false, reservedTransactionId: "tx-1" });
  db.seed("transactions/tx-1", {
    buyerId: "buyer-1",
    sellerId: "seller-1",
    productId: "product-1",
    status: "paid_secure",
    paymentMethod: "eft",
    paymentStatus: "paid",
    escrowStatus: "held",
  });
  credentials = await prepare();
});

test("the buyer generates the code and the seller cannot", async () => {
  assert.match(credentials.qrCodeValue, /^ZAMAQR-tx-1-/);
  assert.match(credentials.meetupPin, /^\d{4}$/);
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");

  // The seller may not generate a code, and the PIN is never stored on the transaction.
  await assertCode(call("seller-1", { action: "prepareMeetup", transactionId: "tx-1" }), "permission-denied");
  assert.equal(db.read("transactions/tx-1").meetupPin, undefined);
});

test("the seller completes the deal with the buyer's PIN", async () => {
  await complete("seller-1", { pin: credentials.meetupPin });

  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "completed");
  assert.equal(transaction.escrowStatus, "ready_to_release");
  assert.equal(db.read("products/product-1").isSold, true);
  assert.equal(db.read("products/product-1").reservedTransactionId, undefined);
  assert.equal(db.read("transactionMeetupSecrets/tx-1"), undefined);
});

test("the seller completes the deal by scanning the buyer's QR", async () => {
  await complete("seller-1", { qrValue: credentials.qrCodeValue });
  assert.equal(db.read("transactions/tx-1").status, "completed");
});

test("the buyer cannot complete their own meetup", async () => {
  await assertCode(complete("buyer-1", { pin: credentials.meetupPin }), "permission-denied");
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");
});

test("a stranger cannot complete the meetup", async () => {
  await assertCode(complete("outsider-1", { pin: credentials.meetupPin }), "permission-denied");
});

test("a wrong PIN is rejected and not treated as a match", async () => {
  const wrong = credentials.meetupPin === "1234" ? "4321" : "1234";
  await assertCode(complete("seller-1", { pin: wrong }), "permission-denied");
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");
  // The failed guess is saved even though the call threw.
  assert.equal(db.read("transactionMeetupSecrets/tx-1").attempts, 1);
});

test("an empty submission is rejected", async () => {
  await assertCode(complete("seller-1", {}), "invalid-argument");
  await assertCode(complete("seller-1", { pin: "   " }), "invalid-argument");
});

test("five wrong guesses lock the code, even for the right PIN", async () => {
  const wrong = credentials.meetupPin === "1234" ? "4321" : "1234";
  for (let i = 0; i < 5; i += 1) {
    await assertCode(complete("seller-1", { pin: wrong }), "permission-denied");
  }
  await assertCode(complete("seller-1", { pin: credentials.meetupPin }), "resource-exhausted");
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");
});

test("the buyer can generate a fresh code after a lockout", async () => {
  const wrong = credentials.meetupPin === "1234" ? "4321" : "1234";
  for (let i = 0; i < 5; i += 1) {
    await assertCode(complete("seller-1", { pin: wrong }), "permission-denied");
  }

  const fresh = await prepare();
  assert.notEqual(fresh.qrCodeValue, credentials.qrCodeValue);
  assert.equal(db.read("transactionMeetupSecrets/tx-1").attempts, 0);

  // The old QR no longer works and the new PIN does.
  await assertCode(complete("seller-1", { qrValue: credentials.qrCodeValue }), "permission-denied");
  await complete("seller-1", { pin: fresh.meetupPin });
  assert.equal(db.read("transactions/tx-1").status, "completed");
});

test("an active unlocked code cannot be regenerated", async () => {
  await assertCode(prepare(), "failed-precondition");
});

test("only the buyer can read the meetup credentials", async () => {
  const getCredentials = createTransactionWorkflow(db).getMeetupCredentials;
  const read = (uid) => getCredentials.run({ auth: { uid }, data: { transactionId: "tx-1" }, rawRequest: {} });

  const result = await read("buyer-1");
  assert.equal(result.meetupPin, credentials.meetupPin);
  await assertCode(read("seller-1"), "permission-denied");
});

test("an expired code cannot be used", async () => {
  db.seed("transactionMeetupSecrets/tx-1", { ...db.read("transactionMeetupSecrets/tx-1"), expiresAt: Date.now() - 1000 });
  await assertCode(complete("seller-1", { pin: credentials.meetupPin }), "deadline-exceeded");
});

// ---- cancellation and refunds (same fake, same workflow) ----

test("cancelling a paid EFT deal moves it to refund_pending and frees the listing", async () => {
  await call("buyer-1", { action: "cancelPaidTransaction", transactionId: "tx-1", reason: "Item not as described" });

  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "refund_pending");
  assert.equal(transaction.escrowStatus, "held"); // money stays held until an admin refunds it
  assert.equal(transaction.cancelledBy, "buyer");
  assert.equal(db.read("transactionMeetupSecrets/tx-1"), undefined); // old code is dead
  assert.equal(db.read("products/product-1").reservedTransactionId, undefined); // listing released
});

test("only an administrator can mark a refund as paid", async () => {
  await call("seller-1", { action: "cancelPaidTransaction", transactionId: "tx-1" });
  const refund = (uid) => call(uid, { action: "approveRefund", transactionId: "tx-1" });

  await assertCode(refund("buyer-1"), "permission-denied");
  await assertCode(refund("seller-1"), "permission-denied");

  db.seed("users/admin-1", { isAdmin: true });
  await refund("admin-1");
  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "refunded");
  assert.equal(transaction.paymentStatus, "refunded");
  assert.equal(transaction.escrowStatus, "refunded");
});

test("a refund cannot be approved for a deal that was never cancelled", async () => {
  db.seed("users/admin-1", { isAdmin: true });
  await assertCode(call("admin-1", { action: "approveRefund", transactionId: "tx-1" }), "failed-precondition");
});

test("cancelling a paid cash deal cancels it with nothing to refund", async () => {
  db.seed("transactions/tx-1", {
    ...db.read("transactions/tx-1"),
    paymentMethod: "cash",
    escrowStatus: "not_applicable",
    settlement: "direct_cash",
  });
  await call("seller-1", { action: "cancelPaidTransaction", transactionId: "tx-1" });

  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "cancelled");
  assert.equal(transaction.paymentStatus, "unpaid");
  assert.equal(db.read("products/product-1").reservedTransactionId, undefined);
});

test("a stranger cannot cancel a paid deal, and a completed deal cannot be cancelled", async () => {
  await assertCode(call("outsider-1", { action: "cancelPaidTransaction", transactionId: "tx-1" }), "permission-denied");

  await complete("seller-1", { pin: credentials.meetupPin });
  await assertCode(call("buyer-1", { action: "cancelPaidTransaction", transactionId: "tx-1" }), "failed-precondition");
});

// ---- administrator override for stuck deals ----

test("an administrator can cancel a stuck paid deal and free the listing", async () => {
  db.seed("users/admin-1", { isAdmin: true });
  await call("admin-1", { action: "cancelPaidTransaction", transactionId: "tx-1", reason: "Both parties unresponsive" });

  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "refund_pending"); // EFT money is still refunded by an admin afterwards
  assert.equal(transaction.cancelledBy, "admin");
  assert.equal(db.read("products/product-1").reservedTransactionId, undefined);
});

test("a user whose isAdmin flag is false cannot use the override", async () => {
  db.seed("users/stranger-1", { isAdmin: false });
  await assertCode(call("stranger-1", { action: "cancelPaidTransaction", transactionId: "tx-1" }), "permission-denied");
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");
});
