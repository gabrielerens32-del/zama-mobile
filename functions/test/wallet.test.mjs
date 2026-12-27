// Tests the wallet ledger: pure money rules first, then the real functions
// (completeMeetup, manageWallet) running against the in-memory Firestore fake.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const ledger = require("../lib/walletLedger.js");
const { createTransactionWorkflow } = require("../lib/transactionWorkflow.js");

const W = (over = {}) => ({ ...ledger.EMPTY_WALLET, ...over });

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

// ---------------- pure money rules ----------------

test("toCents avoids floating point drift", () => {
  assert.equal(ledger.toCents(0.1 + 0.2), 30);
  assert.equal(ledger.toCents(1000), 100000);
  assert.equal(ledger.toCents(19.99), 1999);
});

test("buyer-added commission is calculated on top and seller receives full listed price", () => {
  assert.deepEqual(ledger.settlementAmounts({ acceptedAmount: 1000, commissionAmount: 150, buyerTotalAmount: 1150, commissionModel: "buyer_add_on_v1" }), {
    grossCents: 115000,
    commissionCents: 15000,
    netCents: 100000,
  });
  assert.deepEqual(ledger.settlementAmounts({ acceptedAmount: 1000, commissionAmount: 150, commissionModel: "buyer_add_on_v1" }), {
    grossCents: 115000,
    commissionCents: 15000,
    netCents: 100000,
  });
  assert.deepEqual(ledger.settlementAmounts({ acceptedAmount: 1000, commissionAmount: 150 }), {
    grossCents: 100000,
    commissionCents: 15000,
    netCents: 85000,
  });
  // Without a stored commission, legacy documents retain their original 15% deduction model. gross equals commission + net.
  const odd = ledger.settlementAmounts({ acceptedAmount: 33.33 });
  assert.equal(odd.commissionCents + odd.netCents, odd.grossCents);
});

test("a deal with no agreed amount cannot be settled", () => {
  assert.throws(() => ledger.settlementAmounts({}), /no agreed amount/);
  assert.throws(() => ledger.settlementAmounts({ acceptedAmount: 0 }), /no agreed amount/);
});

test("an online sale is held as pending, not available", () => {
  const entries = ledger.planSale(W(), { sellerId: "s", transactionId: "t1", paymentMethod: "eft", grossCents: 115000, commissionCents: 15000 });
  assert.deepEqual(ledger.applyEntries(W(), entries), W({ pendingCents: 100000, totalSalesCents: 100000 }));
});

test("a cash sale adds the commission as debt and nothing to the balance", () => {
  const entries = ledger.planSale(W(), { sellerId: "s", transactionId: "t1", paymentMethod: "cash", grossCents: 115000, commissionCents: 15000 });
  assert.deepEqual(ledger.applyEntries(W(), entries), W({ debtCents: 15000, totalSalesCents: 100000 }));
});

test("releasing escrow moves pending to balance and pays debt down first", () => {
  const start = W({ pendingCents: 100000, debtCents: 15000, totalSalesCents: 200000 });
  const entries = ledger.planRelease(start, { sellerId: "s", transactionId: "t1", netCents: 100000, createdBy: "admin" });
  assert.deepEqual(ledger.applyEntries(start, entries), W({ balanceCents: 85000, debtCents: 0, totalSalesCents: 200000 }));
});

test("a cash sale is paid from an existing balance straight away", () => {
  const start = W({ balanceCents: 10000, totalSalesCents: 100000 });
  const entries = ledger.planSale(start, { sellerId: "s", transactionId: "t2", paymentMethod: "cash", grossCents: 115000, commissionCents: 15000 });
  assert.deepEqual(ledger.applyEntries(start, entries), W({ balanceCents: 0, debtCents: 5000, totalSalesCents: 200000 }));
});

test("payouts and debt payments cannot exceed what is there", () => {
  const rich = W({ balanceCents: 5000 });
  assert.throws(() => ledger.planPayout(rich, { sellerId: "s", amountCents: 5001, requestId: "r1", reference: "x", createdBy: "a" }), /more than the seller's available balance/);
  assert.equal(ledger.planPayout(rich, { sellerId: "s", amountCents: 5000, requestId: "r1", reference: "x", createdBy: "a" }).length, 1);

  const owing = W({ debtCents: 3000 });
  assert.throws(() => ledger.planDebtPayment(owing, { sellerId: "s", amountCents: 3001, requestId: "r1", reference: "x", createdBy: "a" }), /more than the seller owes/);
});

test("random sequences never break the wallet invariants", () => {
  // Property check: after any mix of sales, releases and repayments, the
  // wallet is never negative and never has both a balance and a debt.
  let seed = 12345;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let run = 0; run < 200; run += 1) {
    let wallet = W();
    let ledgerSum = W();
    const pendingNet = [];
    for (let step = 0; step < 25; step += 1) {
      const id = `t${run}_${step}`;
      let entries = [];
      const choice = rand(5);
      if (choice <= 1) {
        const gross = 100 + rand(500000);
        const commission = Math.round(gross * 0.15);
        const method = rand(2) ? "cash" : "eft";
        entries = ledger.planSale(wallet, { sellerId: "s", transactionId: id, paymentMethod: method, grossCents: gross, commissionCents: commission });
        if (method === "eft") pendingNet.push(gross - commission);
      } else if (choice === 2 && pendingNet.length) {
        entries = ledger.planRelease(wallet, { sellerId: "s", transactionId: id, netCents: pendingNet.shift(), createdBy: "a" });
      } else if (choice === 3 && wallet.balanceCents > 0) {
        entries = ledger.planPayout(wallet, { sellerId: "s", amountCents: 1 + rand(wallet.balanceCents), requestId: id, reference: "r", createdBy: "a" });
      } else if (choice === 4 && wallet.debtCents > 0) {
        entries = ledger.planDebtPayment(wallet, { sellerId: "s", amountCents: 1 + rand(wallet.debtCents), requestId: id, reference: "r", createdBy: "a" });
      }
      wallet = ledger.applyEntries(wallet, entries);
      ledgerSum = ledger.applyEntries(ledgerSum, entries);
      assert.ok(wallet.balanceCents >= 0 && wallet.pendingCents >= 0 && wallet.debtCents >= 0);
      assert.ok(!(wallet.balanceCents > 0 && wallet.debtCents > 0), "balance and debt at once");
    }
    assert.deepEqual(wallet, ledgerSum); // wallet always equals the sum of its ledger entries
  }
});

// ---------------- the real functions ----------------

let db;
let manage;
let admin;
const callManage = (uid, data) => manage.run({ auth: { uid }, data, rawRequest: {} });
const callAdmin = (uid, data) => admin.run({ auth: { uid }, data, rawRequest: {} });

function seedDeal(id, { method = "eft", amount = 1000, commission = 150 } = {}) {
  db.seed(`products/p-${id}`, { sellerId: "seller-1", status: "active", isSold: false, ...(method === "cash" ? { reservedTransactionId: id } : {}) });
  db.seed(`transactions/${id}`, {
    buyerId: "buyer-1",
    sellerId: "seller-1",
    productId: `p-${id}`,
    sellerPhone: "+264811111111",
    status: method === "cash" ? "paid_secure" : "meetup_ready",
    meetupStatus: method === "cash" ? "not_ready" : "ready",
    paymentMethod: method,
    paymentStatus: "paid",
    escrowStatus: method === "cash" ? "not_applicable" : "held",
    acceptedAmount: amount,
    commissionAmount: commission,
    buyerTotalAmount: amount + commission,
    commissionModel: "buyer_add_on_v1",
  });
  if (method !== "cash") {
    db.seed(`transactionMeetupSecrets/${id}`, { qrCodeValue: `QR-${id}`, meetupPin: "4821", attempts: 0, used: false, expiresAt: Date.now() + 60000 });
  }
}

const finish = (id) => callManage("seller-1", {
  action: db.read(`transactions/${id}`).paymentMethod === "cash" ? "completeCashSale" : "completeMeetup",
  transactionId: id,
  pin: "4821",
});
const wallet = () => db.read("sellerWallets/seller-1");
const ledgerEntries = () => [...db.entries()].filter(([path]) => path.startsWith("walletLedger/")).map(([, v]) => v);

beforeEach(() => {
  db = createFakeDb();
  const workflow = createTransactionWorkflow(db);
  manage = workflow.manageTransaction;
  admin = require("../lib/walletAdmin.js").createWalletAdmin(db).manageWallet;
  db.seed("users/admin-1", { isAdmin: true });
  db.seed("users/seller-1", {});
});

test("completing an online sale records a pending credit and a ledger entry", async () => {
  seedDeal("tx-1");
  await finish("tx-1");

  assert.equal(wallet().pendingCents, 100000);
  assert.equal(wallet().balanceCents, 0);
  assert.equal(wallet().totalSalesCents, 100000);
  assert.equal(wallet().sellerPhone, "+264811111111");
  assert.equal(ledgerEntries().length, 1);
  assert.equal(db.read("transactions/tx-1").ledgerNetCents, 100000);
});

test("completing a cash sale records commission debt", async () => {
  seedDeal("tx-1", { method: "cash" });
  await finish("tx-1");

  assert.equal(wallet().debtCents, 15000);
  assert.equal(wallet().pendingCents, 0);
  assert.equal(wallet().totalSalesCents, 100000);
  assert.equal(db.read("transactions/tx-1").ledgerGrossCents, 115000);
  assert.equal(db.read("transactions/tx-1").ledgerNetCents, 100000);
});

test("a wrong PIN records no money at all", async () => {
  seedDeal("tx-1");
  await assertCode(callManage("seller-1", { action: "completeMeetup", transactionId: "tx-1", pin: "0000" }), "permission-denied");
  assert.equal(wallet(), undefined);
  assert.equal(ledgerEntries().length, 0);
});

test("a deal with no agreed amount cannot complete", async () => {
  seedDeal("tx-1");
  db.seed("transactions/tx-1", { ...db.read("transactions/tx-1"), acceptedAmount: undefined, currentAmount: undefined });
  await assertCode(finish("tx-1"), "failed-precondition");
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");
});

test("only an administrator can release funds, and only once", async () => {
  seedDeal("tx-1");
  await finish("tx-1");

  await assertCode(callAdmin("seller-1", { action: "releaseEscrow", transactionId: "tx-1" }), "permission-denied");
  assert.equal(wallet().balanceCents, 0);

  await callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" });
  assert.equal(wallet().balanceCents, 100000);
  assert.equal(wallet().pendingCents, 0);
  assert.equal(db.read("transactions/tx-1").escrowStatus, "released");

  // A second release must not pay the seller twice.
  await assertCode(callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" }), "failed-precondition");
  assert.equal(wallet().balanceCents, 100000);
});

test("a cash debt is repaid from the next online sale when it is released", async () => {
  seedDeal("cash-1", { method: "cash" });
  await finish("cash-1");
  assert.equal(wallet().debtCents, 15000);

  seedDeal("eft-1");
  await finish("eft-1");
  await callAdmin("admin-1", { action: "releaseEscrow", transactionId: "eft-1" });

  assert.equal(wallet().debtCents, 0);
  assert.equal(wallet().balanceCents, 100000 - 15000);
});

test("payouts need an admin, a reference, a unique request and enough balance", async () => {
  seedDeal("tx-1");
  await finish("tx-1");
  await callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" });

  const payout = (uid, extra) => callAdmin(uid, { action: "recordPayout", sellerId: "seller-1", amount: 100, reference: "FNB-1", requestId: "req-00000001", ...extra });

  await assertCode(payout("seller-1"), "permission-denied");
  await assertCode(payout("admin-1", { amount: 99999 }), "failed-precondition");
  await assertCode(payout("admin-1", { amount: -5 }), "invalid-argument");
  await assertCode(payout("admin-1", { amount: 10.005 }), "invalid-argument");
  await assertCode(payout("admin-1", { reference: "" }), "invalid-argument");
  await assertCode(payout("admin-1", { requestId: "short" }), "invalid-argument");

  await payout("admin-1");
  assert.equal(wallet().balanceCents, 100000 - 10000);

  // Sending the same request again (a double tap) must not pay twice.
  await assert.rejects(payout("admin-1"));
  assert.equal(wallet().balanceCents, 100000 - 10000);
});

test("recording a debt payment reduces what the seller owes", async () => {
  seedDeal("cash-1", { method: "cash" });
  await finish("cash-1");

  await callAdmin("admin-1", { action: "recordDebtPayment", sellerId: "seller-1", amount: 100, reference: "EFT-77", requestId: "debt-0000001" });
  assert.equal(wallet().debtCents, 5000);
  await assertCode(callAdmin("admin-1", { action: "recordDebtPayment", sellerId: "seller-1", amount: 51, reference: "EFT-78", requestId: "debt-0000002" }), "failed-precondition");
});

test("the wallet always equals the sum of its ledger entries", async () => {
  seedDeal("cash-1", { method: "cash" });
  seedDeal("eft-1");
  await finish("cash-1");
  await finish("eft-1");
  await callAdmin("admin-1", { action: "releaseEscrow", transactionId: "eft-1" });
  await callAdmin("admin-1", { action: "recordPayout", sellerId: "seller-1", amount: 300, reference: "FNB-9", requestId: "req-00000002" });

  const total = ledgerEntries().reduce(
    (sum, e) => ({
      balanceCents: sum.balanceCents + e.balanceDeltaCents,
      pendingCents: sum.pendingCents + e.pendingDeltaCents,
      debtCents: sum.debtCents + e.debtDeltaCents,
      totalSalesCents: sum.totalSalesCents + e.totalSalesDeltaCents,
    }),
    { balanceCents: 0, pendingCents: 0, debtCents: 0, totalSalesCents: 0 }
  );
  const { balanceCents, pendingCents, debtCents, totalSalesCents } = wallet();
  assert.deepEqual(total, { balanceCents, pendingCents, debtCents, totalSalesCents });
});

test("releasing one sale twice cannot take money from another pending sale", async () => {
  seedDeal("tx-1");
  seedDeal("tx-2");
  await finish("tx-1");
  await finish("tx-2");
  assert.equal(wallet().pendingCents, 200000);

  await callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" });
  await assertCode(callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" }), "failed-precondition");

  // tx-2's money is untouched and still waiting for its own release.
  assert.equal(wallet().pendingCents, 100000);
  assert.equal(wallet().balanceCents, 100000);
  assert.equal(db.read("transactions/tx-2").escrowStatus, "ready_to_release");
});

// ---------------- buyer authorisation ----------------

test("completing a deal with the buyer's code records the buyer's authorisation to release", async () => {
  seedDeal("tx-1");
  await finish("tx-1");
  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.releaseAuthorisation, "buyer_code");
  assert.ok(transaction.releaseAuthorisedAt);
});

test("an administrator cannot release a seller's money without the buyer's authorisation", async () => {
  seedDeal("tx-1");
  await finish("tx-1");
  // The same deal, but with no record that the buyer authorised it.
  const { releaseAuthorisation, releaseAuthorisedAt, ...unauthorised } = db.read("transactions/tx-1");
  db.seed("transactions/tx-1", unauthorised);

  await assertCode(callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" }), "failed-precondition");
  assert.equal(wallet().balanceCents, 0);
  assert.equal(wallet().pendingCents, 100000); // still held
  assert.equal(db.read("transactions/tx-1").escrowStatus, "ready_to_release");
});

test("a deal the buyer never authorised stays held, however old it is", async () => {
  seedDeal("tx-1");
  // Paid and meeting-ready, but the buyer never hands over the code.
  db.seed("transactions/tx-1", { ...db.read("transactions/tx-1"), updatedAt: new Date(Date.now() - 400 * 24 * 3600 * 1000) });
  assert.equal(db.read("transactions/tx-1").status, "meetup_ready");
  assert.equal(db.read("transactions/tx-1").escrowStatus, "held");
  assert.equal(wallet(), undefined);

  // Nobody, including an admin, can complete it or release it without the buyer.
  await assertCode(callAdmin("admin-1", { action: "releaseEscrow", transactionId: "tx-1" }), "failed-precondition");
  await assertCode(callManage("admin-1", { action: "completeMeetup", transactionId: "tx-1", pin: "4821" }), "permission-denied");
  assert.equal(db.read("transactions/tx-1").escrowStatus, "held");
});

test("no timer, schedule or deadline exists anywhere that could release money automatically", () => {
  const { readdirSync, readFileSync } = require("node:fs");
  const dir = new URL("../src/", import.meta.url);
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
    const source = readFileSync(new URL(file, dir), "utf8");
    assert.ok(!/onSchedule|pubsub\.schedule|setInterval|setTimeout|firebase-functions\/v2\/scheduler/.test(source), `${file} must not use a timer or schedule`);
  }
  // And the release code never compares time against a deadline.
  const release = readFileSync(new URL("walletAdmin.ts", dir), "utf8");
  assert.ok(!/Date\.now\(\)|days?\b.*release|auto/i.test(release.replace(/\/\/.*$/gm, "")), "release must not depend on elapsed time");
});
