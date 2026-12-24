// Payment confirmation: only an admin approves EFT, only the seller confirms
// cash, and two buyers can never both have their payment secured on one listing.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const { createTransactionWorkflow } = require("../lib/transactionWorkflow.js");

let db;
let manage;
const call = (uid, data) => manage.run({ auth: { uid }, data, rawRequest: {} });

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

function submitted(id, buyerId, method) {
  db.seed(`transactions/${id}`, {
    buyerId,
    sellerId: "seller-1",
    productId: "p1",
    status: "payment_submitted",
    paymentStatus: "submitted",
    paymentMethod: method,
    escrowStatus: "none",
    acceptedAmount: 1000,
    commissionAmount: 150,
  });
}

beforeEach(() => {
  db = createFakeDb();
  manage = createTransactionWorkflow(db).manageTransaction;
  db.seed("users/admin-1", { isAdmin: true });
  db.seed("users/seller-1", {});
  db.seed("products/p1", { sellerId: "seller-1", status: "active", isSold: false });
});

test("an admin approves an EFT payment and the listing is reserved", async () => {
  submitted("tx-1", "buyer-1", "eft");
  await call("admin-1", { action: "approveEft", transactionId: "tx-1" });

  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "paid_secure");
  assert.equal(transaction.escrowStatus, "held");
  assert.equal(db.read("products/p1").reservedTransactionId, "tx-1");
});

test("only an admin can approve an EFT payment", async () => {
  submitted("tx-1", "buyer-1", "eft");
  await assertCode(call("seller-1", { action: "approveEft", transactionId: "tx-1" }), "permission-denied");
  await assertCode(call("buyer-1", { action: "approveEft", transactionId: "tx-1" }), "permission-denied");
  assert.equal(db.read("transactions/tx-1").status, "payment_submitted");
});

test("only the seller can confirm a cash payment", async () => {
  submitted("tx-1", "buyer-1", "cash");
  await assertCode(call("buyer-1", { action: "confirmCashPayment", transactionId: "tx-1" }), "permission-denied");

  await call("seller-1", { action: "confirmCashPayment", transactionId: "tx-1" });
  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.status, "paid_secure");
  assert.equal(transaction.escrowStatus, "not_applicable"); // cash is never held by Zama
  assert.equal(transaction.settlement, "direct_cash");
});

test("a second buyer's payment cannot be secured on a listing that is already secured", async () => {
  submitted("tx-1", "buyer-1", "eft");
  submitted("tx-2", "buyer-2", "eft");
  await call("admin-1", { action: "approveEft", transactionId: "tx-1" });

  await assertCode(call("admin-1", { action: "approveEft", transactionId: "tx-2" }), "failed-precondition");
  assert.equal(db.read("transactions/tx-2").status, "payment_submitted");
});

test("the same protection applies across payment methods", async () => {
  submitted("tx-1", "buyer-1", "cash");
  submitted("tx-2", "buyer-2", "eft");
  await call("seller-1", { action: "confirmCashPayment", transactionId: "tx-1" });
  await assertCode(call("admin-1", { action: "approveEft", transactionId: "tx-2" }), "failed-precondition");
});

test("after the first deal is cancelled, the second buyer can be secured", async () => {
  submitted("tx-1", "buyer-1", "eft");
  submitted("tx-2", "buyer-2", "eft");
  await call("admin-1", { action: "approveEft", transactionId: "tx-1" });
  await call("buyer-1", { action: "cancelPaidTransaction", transactionId: "tx-1" });

  await call("admin-1", { action: "approveEft", transactionId: "tx-2" });
  assert.equal(db.read("transactions/tx-2").status, "paid_secure");
  assert.equal(db.read("products/p1").reservedTransactionId, "tx-2");
});

test("a sold or removed listing cannot have a payment secured", async () => {
  submitted("tx-1", "buyer-1", "eft");
  db.seed("products/p1", { sellerId: "seller-1", status: "active", isSold: true });
  await assertCode(call("admin-1", { action: "approveEft", transactionId: "tx-1" }), "failed-precondition");
});
