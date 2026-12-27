// Random sequences of sales, releases, repayments and payouts, run through the
// real functions. After every step the money must still add up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const { createTransactionWorkflow } = require("../lib/transactionWorkflow.js");
const { createWalletAdmin } = require("../lib/walletAdmin.js");
const { createFoodWorkflow } = require("../lib/foodWorkflow.js");

const SELLERS = ["seller-1", "seller-2"];
const AGENTS = ["agent-1", "agent-2"];

// mulberry32: a small generator with good randomness in every bit. (A plain
// linear generator's low bits repeat with a very short cycle, which made the
// "random" sequences nearly identical.)
function rng(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

function run(seed, steps) {
  return (async () => {
    const rand = rng(seed);
    const db = createFakeDb();
    const tx = createTransactionWorkflow(db).manageTransaction;
    const admin = createWalletAdmin(db).manageWallet;
    const food = createFoodWorkflow(db, async (uid) => ({ displayName: uid, phoneNumber: "+264810000000" }));
    const call = (fn, uid, data) => fn.run({ auth: { uid }, data, rawRequest: {} });

    db.seed("users/admin-1", { isAdmin: true });
    for (const id of AGENTS) db.seed(`inspections/insp-${id}`, { status: "INSPECTED", agentId: id });

    let counter = 0;
    const completedEft = []; // sales whose funds are still held

    const sale = async (method) => {
      const id = `t${++counter}`;
      const seller = SELLERS[rand(SELLERS.length)];
      const agent = rand(3) === 0 ? null : AGENTS[rand(AGENTS.length)];
      const amount = 10 + rand(5000);
      const commission = Math.round(amount * 15) / 100;
      db.seed(`products/p-${id}`, {
        sellerId: seller,
        status: "active",
        isSold: false,
        ...(method === "cash" ? { reservedTransactionId: id } : {}),
        ...(agent ? { inspection: { status: "INSPECTED", inspectionId: `insp-${agent}`, agentId: agent } } : {}),
      });
      db.seed(`transactions/${id}`, {
        buyerId: "buyer-1",
        sellerId: seller,
        productId: `p-${id}`,
        status: method === "cash" ? "paid_secure" : "meetup_ready",
        meetupStatus: method === "cash" ? "not_ready" : "ready",
        paymentMethod: method,
        paymentStatus: "paid",
        escrowStatus: method === "cash" ? "not_applicable" : "held",
        acceptedAmount: amount,
        commissionAmount: commission,
      });
      if (method !== "cash") {
        db.seed(`transactionMeetupSecrets/${id}`, { qrCodeValue: "q", meetupPin: "4821", attempts: 0, used: false, expiresAt: Date.now() + 60000 });
      }
      await call(tx, seller, {
        action: method === "cash" ? "completeCashSale" : "completeMeetup",
        transactionId: id,
        pin: "4821",
      });
      if (method === "eft") completedEft.push(id);
    };

    const foodOrder = async () => {
      const seller = SELLERS[rand(SELLERS.length)];
      const foodId = `f${++counter}`;
      db.seed(`foods/${foodId}`, { sellerId: seller, name: "Meal", price: `N$${5 + rand(200)}`, quantity: 10, available: true, delivery: "Pickup" });
      const { orderId } = await call(food.placeFoodOrder, "buyer-1", { foodId, quantity: 1 + rand(3) });
      for (const status of ["Accepted", "Preparing", "Ready"]) {
        await call(food.updateFoodOrderStatus, seller, { orderId, status });
      }
      await call(food.confirmFoodPayment, seller, { orderId });
      await call(food.updateFoodOrderStatus, seller, { orderId, status: "Delivered" });
    };

    const wallets = () => [...db.entries()].filter(([p]) => p.startsWith("sellerWallets/")).map(([p, v]) => [p.split("/")[1], v]);
    const receivables = () => [...db.entries()].filter(([p]) => p.startsWith("commissionReceivables/")).map(([, v]) => v);
    const ledger = () => [...db.entries()].filter(([p]) => p.startsWith("walletLedger/")).map(([, v]) => v);

    function checkInvariants(label) {
      const rs = receivables();
      const ls = ledger();

      for (const [uid, w] of wallets()) {
        // No negative money, ever.
        assert.ok(w.balanceCents >= 0 && w.pendingCents >= 0 && w.debtCents >= 0, `${label}: negative wallet ${uid}`);
        // A wallet never holds a balance and a debt at the same time.
        assert.ok(!(w.balanceCents > 0 && w.debtCents > 0), `${label}: balance and debt together for ${uid}`);
        // The wallet is exactly the sum of its ledger.
        const mine = ls.filter((e) => e.sellerId === uid);
        for (const [field, key] of [["balanceCents", "balanceDeltaCents"], ["pendingCents", "pendingDeltaCents"], ["debtCents", "debtDeltaCents"], ["totalSalesCents", "totalSalesDeltaCents"]]) {
          assert.equal(w[field], mine.reduce((sum, e) => sum + (e[key] || 0), 0), `${label}: ${uid} ${field} != ledger`);
        }
        // What a seller owes is exactly what their open receivables still owe.
        const owed = rs.filter((r) => r.sellerId === uid).reduce((sum, r) => sum + (r.commissionCents - r.collectedCents), 0);
        assert.equal(w.debtCents, owed, `${label}: ${uid} debt != receivables`);
      }

      // Agents only ever receive money through these routes, so nothing can reach
      // an agent's balance except a released share (or a payout out of it).
      const agentEntries = ls.filter((e) => AGENTS.includes(e.sellerId));
      for (const e of agentEntries) {
        assert.ok(["agent_share_pending", "agent_share_release", "payout"].includes(e.type), `${label}: unexpected agent entry ${e.type}`);
      }
      const earned = agentEntries.filter((e) => e.type === "agent_share_pending").reduce((sum, e) => sum + e.pendingDeltaCents, 0);
      const released = agentEntries.filter((e) => e.type === "agent_share_release").reduce((sum, e) => sum + e.balanceDeltaCents, 0);
      const agentPending = AGENTS.reduce((sum, id) => sum + (db.read(`sellerWallets/${id}`)?.pendingCents ?? 0), 0);
      assert.equal(agentPending, earned - released, `${label}: agents' pending shares do not add up`);

      // Every cent released to an agent is backed by commission Zama really collected:
      // either collected from a seller (cash) or held online funds that were released.
      const backedByCash = rs.reduce((sum, r) => sum + r.agentReleasedCents, 0);
      const backedByEft = [...db.entries()]
        .filter(([p, v]) => p.startsWith("transactions/") && v.agentShareStatus === "released")
        .reduce((sum, [, v]) => sum + v.agentShareCents, 0);
      assert.equal(released, backedByCash + backedByEft, `${label}: agents were paid money Zama has not collected`);

      for (const r of rs) {
        assert.ok(r.collectedCents >= 0 && r.collectedCents <= r.commissionCents, `${label}: bad collection on ${r.id}`);
        assert.equal(r.open, r.collectedCents < r.commissionCents);
        // Zama never advances an agent more than it has collected for that sale.
        assert.ok(r.agentReleasedCents <= Math.floor((r.agentShareCents * r.collectedCents) / r.commissionCents), `${label}: ${r.id} agent paid ahead of collection`);
        if (r.collectedCents === r.commissionCents) assert.equal(r.agentReleasedCents, r.agentShareCents, `${label}: ${r.id} share not freed once collected`);
      }
    }

    for (let step = 0; step < steps; step += 1) {
      const choice = rand(8);
      if (choice <= 1) await sale("cash");
      else if (choice <= 3) await sale("eft");
      else if (choice === 4 && completedEft.length) {
        const id = completedEft.splice(rand(completedEft.length), 1)[0];
        await call(admin, "admin-1", { action: "releaseEscrow", transactionId: id });
      } else if (choice === 5) {
        const owing = wallets().filter(([, w]) => w.debtCents > 0);
        if (owing.length) {
          const [uid, w] = owing[rand(owing.length)];
          const cents = 1 + rand(w.debtCents);
          await call(admin, "admin-1", { action: "recordDebtPayment", sellerId: uid, amount: cents / 100, reference: "R", requestId: `req-${seed}-${step}` });
        }
      } else if (choice === 6) {
        await foodOrder();
      } else {
        const rich = wallets().filter(([, w]) => w.balanceCents > 0);
        if (rich.length) {
          const [uid, w] = rich[rand(rich.length)];
          await call(admin, "admin-1", { action: "recordPayout", sellerId: uid, amount: (1 + rand(w.balanceCents)) / 100, reference: "R", requestId: `pay-${seed}-${step}` });
        }
      }
      checkInvariants(`seed ${seed} step ${step}`);
    }

    // Finally: collect everything owed and release everything held. Every agent
    // share must end up fully paid, and every receivable closed.
    for (const id of completedEft) await call(admin, "admin-1", { action: "releaseEscrow", transactionId: id });
    for (const [uid, w] of wallets()) {
      if (w.debtCents > 0) await call(admin, "admin-1", { action: "recordDebtPayment", sellerId: uid, amount: w.debtCents / 100, reference: "R", requestId: `end-${seed}-${uid}` });
    }
    checkInvariants(`seed ${seed} final`);
    assert.ok(receivables().every((r) => r.open === false), `seed ${seed}: a receivable is still open`);
    for (const [, w] of wallets()) assert.equal(w.debtCents, 0);

    // All agent shares are now paid out and none is stuck pending.
    for (const id of AGENTS) {
      const w = db.read(`sellerWallets/${id}`);
      if (w) assert.equal(w.pendingCents, 0, `seed ${seed}: ${id} still has pending money`);
    }
  })();
}

test("money stays correct across 60 random sequences of sales, releases, repayments, food and payouts", async () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    await run(seed * 7919, 16);
  }
});
