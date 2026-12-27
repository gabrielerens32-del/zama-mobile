// Tests agents and inspections end to end against the in-memory Firestore fake:
// request, fee, assignment, report, review, expiry, and the money that follows.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const insp = require("../lib/inspections.js");
const { createTransactionWorkflow } = require("../lib/transactionWorkflow.js");
const { createWalletAdmin } = require("../lib/walletAdmin.js");

let db;
let inspect;
let manageAgent;
let manageTx;
let walletAdmin;

const call = (fn, uid, data) => fn.run({ auth: { uid }, data, rawRequest: {} });
const doInspect = (uid, data) => call(inspect, uid, data);
const wallet = (uid) => db.read(`sellerWallets/${uid}`);
const ledger = () => [...db.entries()].filter(([p]) => p.startsWith("walletLedger/")).map(([, v]) => v);

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

const checklistAll = (kind, value = "as_described") => Object.fromEntries(insp.CHECKLISTS[kind].map((k) => [k, value]));
const photos = (id, n = 3) => Array.from({ length: n }, (_, i) => `inspection-photos/${id}/p${i}.jpg`);

beforeEach(() => {
  db = createFakeDb();
  const accounts = {
    "seller-1": { displayName: "Sam Seller", phoneNumber: "+264811000001" },
    "buyer-1": { displayName: "Bea Buyer", phoneNumber: "+264811000002" },
  };
  const handlers = insp.createInspections(db, async (uid) => accounts[uid] ?? null);
  inspect = handlers.manageInspection;
  manageAgent = handlers.manageAgent;
  manageTx = createTransactionWorkflow(db).manageTransaction;
  walletAdmin = createWalletAdmin(db).manageWallet;

  db.seed("users/admin-1", { isAdmin: true });
  db.seed("users/buyer-1", {});
  db.seed("users/seller-1", {});
  db.seed("agents/agent-1", { name: "Agent One", phone: "+264810000001", towns: ["Windhoek"], status: "active", idVerified: true });
  db.seed("products/p1", {
    sellerId: "seller-1",
    title: "iPhone 12",
    category: "Phones",
    description: "Good condition",
    images: ["a.jpg", "b.jpg"],
    location: "Windhoek",
    price: 5000,
    status: "active",
    isSold: false,
  });
});

// Drives one inspection up to a chosen stage and returns its id.
async function inspectionAt(stage) {
  const { inspectionId: id } = await doInspect("buyer-1", { action: "requestInspection", productId: "p1" });
  if (stage === "requested") return id;
  await doInspect("admin-1", { action: "confirmFee", inspectionId: id, reference: "FNB-1" });
  if (stage === "paid") return id;
  await doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId: "agent-1" });
  if (stage === "assigned") return id;
  await doInspect("agent-1", { action: "startInspection", inspectionId: id });
  if (stage === "started") return id;
  await doInspect("agent-1", { action: "submitReport", inspectionId: id, checklist: checklistAll("device"), notes: "All good", photos: photos(id) });
  return id;
}

// ---------------- business rules ----------------

test("the fee and the agent share match the roadmap", () => {
  assert.equal(insp.INSPECTION_FEE_CENTS, 5000);
  // On a N$1,000 sale: Zama commission N$150, agent share N$45.
  assert.equal(Math.floor(15000 * insp.AGENT_COMMISSION_SHARE), 4500);
});

test("only devices and furniture can be inspected", () => {
  assert.equal(insp.inspectionKind("Phones"), "device");
  assert.equal(insp.inspectionKind("Laptops"), "device");
  assert.equal(insp.inspectionKind("Electronics"), "device");
  assert.equal(insp.inspectionKind("Furniture"), "furniture");
  assert.equal(insp.inspectionKind("Clothing"), null);
  assert.equal(insp.inspectionKind(undefined), null);
});

test("a price change keeps the inspection valid, a material change ends it", () => {
  const base = { title: "T", category: "Phones", description: "D", images: ["a", "b"], price: 100 };
  const inspected = { ...base, inspection: { status: "INSPECTED", snapshot: insp.materialSnapshot(base) } };

  assert.equal(insp.inspectionStillValid({ ...inspected, price: 1 }), true);
  assert.equal(insp.inspectionStillValid({ ...inspected, images: ["b", "a"] }), true); // reordered only
  assert.equal(insp.inspectionStillValid({ ...inspected, title: "Different" }), false);
  assert.equal(insp.inspectionStillValid({ ...inspected, description: "Now with a crack" }), false);
  assert.equal(insp.inspectionStillValid({ ...inspected, images: ["a", "c"] }), false);
  assert.equal(insp.inspectionStillValid({ ...inspected, category: "Laptops" }), false);
  assert.equal(insp.inspectionStillValid({ ...base }), true); // nothing to expire
});

// ---------------- requesting ----------------

test("a buyer can request an inspection of a phone", async () => {
  const id = await inspectionAt("requested");
  const record = db.read(`inspections/${id}`);
  assert.equal(record.status, "INSPECTION_REQUESTED");
  assert.equal(record.feeCents, 5000);
  assert.equal(record.feeStatus, "unpaid");
  assert.equal(record.kind, "device");
  assert.equal(record.town, "Windhoek");
  assert.equal(record.requesterId, "buyer-1");
});

test("an inspection cannot be requested for the wrong thing or by the wrong person", async () => {
  await assertCode(doInspect("seller-1", { action: "requestInspection", productId: "p1" }), "permission-denied");

  db.seed("products/shirt", { ...db.read("products/p1"), category: "Clothing" });
  await assertCode(doInspect("buyer-1", { action: "requestInspection", productId: "shirt" }), "failed-precondition");

  db.seed("products/sold", { ...db.read("products/p1"), isSold: true });
  await assertCode(doInspect("buyer-1", { action: "requestInspection", productId: "sold" }), "failed-precondition");

  await assertCode(doInspect("buyer-1", { action: "requestInspection", productId: "nope" }), "not-found");
});

test("only one inspection can be open on a listing at a time", async () => {
  await inspectionAt("requested");
  await assertCode(doInspect("buyer-1", { action: "requestInspection", productId: "p1" }), "failed-precondition");
});

// ---------------- fee and assignment ----------------

test("only an admin can confirm the fee, and an agent needs a paid fee", async () => {
  const id = await inspectionAt("requested");

  await assertCode(doInspect("buyer-1", { action: "confirmFee", inspectionId: id, reference: "x" }), "permission-denied");
  await assertCode(doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId: "agent-1" }), "failed-precondition");

  await doInspect("admin-1", { action: "confirmFee", inspectionId: id, reference: "FNB-1" });
  assert.equal(db.read(`inspections/${id}`).feeStatus, "paid");
  assert.equal(db.read(`inspectionPayments/${id}`).reference, "FNB-1");

  // Confirming twice is refused, so the payment record cannot be overwritten.
  await assertCode(doInspect("admin-1", { action: "confirmFee", inspectionId: id, reference: "FNB-2" }), "failed-precondition");
});

test("only an active, verified agent in the right town can be assigned", async () => {
  const id = await inspectionAt("paid");
  const assign = (agentId) => doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId });

  db.seed("agents/unverified", { name: "U", towns: ["Windhoek"], status: "active", idVerified: false });
  db.seed("agents/suspended", { name: "S", towns: ["Windhoek"], status: "suspended", idVerified: true });
  db.seed("agents/elsewhere", { name: "E", towns: ["Rundu"], status: "active", idVerified: true });

  await assertCode(assign("unverified"), "failed-precondition");
  await assertCode(assign("suspended"), "failed-precondition");
  await assertCode(assign("elsewhere"), "failed-precondition");
  await assertCode(assign("ghost"), "not-found");
  await assertCode(doInspect("buyer-1", { action: "assignAgent", inspectionId: id, agentId: "agent-1" }), "permission-denied");

  await assign("agent-1");
  assert.equal(db.read(`inspections/${id}`).status, "AGENT_ASSIGNED");
  assert.equal(db.read(`inspections/${id}`).agentId, "agent-1");
});

test("an agent cannot inspect their own listing or one they requested", async () => {
  const id = await inspectionAt("paid");
  db.seed("products/p1", { ...db.read("products/p1"), sellerId: "agent-1" });
  db.seed("inspections/" + id, { ...db.read(`inspections/${id}`), sellerId: "agent-1" });
  await assertCode(doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId: "agent-1" }), "failed-precondition");
});

// ---------------- the agent's work ----------------

test("only the assigned agent can start, and only an active one", async () => {
  const id = await inspectionAt("assigned");
  db.seed("agents/agent-2", { name: "Two", towns: ["Windhoek"], status: "active", idVerified: true });

  await assertCode(doInspect("agent-2", { action: "startInspection", inspectionId: id }), "permission-denied");
  await assertCode(doInspect("buyer-1", { action: "startInspection", inspectionId: id }), "permission-denied");

  db.seed("agents/agent-1", { ...db.read("agents/agent-1"), status: "suspended" });
  await assertCode(doInspect("agent-1", { action: "startInspection", inspectionId: id }), "permission-denied");

  db.seed("agents/agent-1", { ...db.read("agents/agent-1"), status: "active" });
  await doInspect("agent-1", { action: "startInspection", inspectionId: id });
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTION_IN_PROGRESS");
  assert.ok(db.read(`inspections/${id}`).snapshotAtStart);
});

test("a report must be complete, consistent and backed by photos", async () => {
  const id = await inspectionAt("started");
  const submit = (extra) =>
    doInspect("agent-1", { action: "submitReport", inspectionId: id, checklist: checklistAll("device"), notes: "ok", photos: photos(id), ...extra });

  const missing = checklistAll("device");
  delete missing.powers_on;
  await assertCode(submit({ checklist: missing }), "invalid-argument");
  await assertCode(submit({ checklist: { ...checklistAll("device"), powers_on: "maybe" } }), "invalid-argument");
  await assertCode(submit({ checklist: { ...checklistAll("device"), junk: "as_described" } }), "invalid-argument");
  await assertCode(submit({ checklist: { ...checklistAll("device"), powers_on: "fail" } }), "invalid-argument"); // no pass/fail any more
  await assertCode(submit({ notes: "" }), "invalid-argument"); // the written findings are always required
  await assertCode(submit({ notes: "   " }), "invalid-argument");
  await assertCode(submit({ photos: photos(id, 2) }), "invalid-argument");
  await assertCode(submit({ photos: photos(id, 13) }), "invalid-argument");
  await assertCode(submit({ photos: [...photos(id, 2), "inspection-photos/other-inspection/x.jpg"] }), "invalid-argument");
  await assertCode(submit({ photos: [...photos(id, 2), `inspection-photos/${id}/../../secret.jpg`] }), "invalid-argument");

  await submit({});
  assert.equal(db.read(`inspections/${id}`).reportStatus, "submitted");
  // A second submission while one awaits review is refused.
  await assertCode(submit({}), "failed-precondition");
});

test("another agent cannot submit someone else's report", async () => {
  const id = await inspectionAt("started");
  db.seed("agents/agent-2", { name: "Two", towns: ["Windhoek"], status: "active", idVerified: true });
  await assertCode(
    doInspect("agent-2", { action: "submitReport", inspectionId: id, checklist: checklistAll("device"), notes: "x", photos: photos(id) }),
    "permission-denied"
  );
});

// ---------------- review and money ----------------

test("approving a report gives the INSPECTED badge and pays the agent N$50", async () => {
  const id = await inspectionAt("submitted");
  await assertCode(doInspect("agent-1", { action: "reviewReport", inspectionId: id, decision: "approve" }), "permission-denied");
  assert.equal(wallet("agent-1"), undefined); // nothing is paid before approval

  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });

  assert.equal(db.read(`inspections/${id}`).status, "INSPECTED");
  const product = db.read("products/p1");
  assert.equal(product.inspection.status, "INSPECTED");
  assert.equal(product.inspection.agentId, "agent-1");
  assert.equal(product.inspection.inspectionId, id);
  assert.equal(product.inspection.snapshot, insp.materialSnapshot(product));
  assert.equal(wallet("agent-1").balanceCents, 5000);
  assert.equal(wallet("agent-1").totalSalesCents, 0); // the fee is not a sale
  assert.equal(wallet("agent-1").sellerPhone, "+264810000001");

  // Approving again cannot pay the agent twice.
  await assertCode(doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" }), "failed-precondition");
  assert.equal(wallet("agent-1").balanceCents, 5000);
});

test("a report that found problems still gets the INSPECTED badge and still pays the agent", async () => {
  const id = await inspectionAt("started");
  await doInspect("agent-1", {
    action: "submitReport",
    inspectionId: id,
    checklist: { ...checklistAll("device"), powers_on: "major_issue", screen_condition: "minor_issue", buttons_ports: "minor_issue" },
    notes: "Does not power on without the charger. Screen has two scratches.",
    photos: photos(id),
  });
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });

  // There is no pass or fail: the report describes what was found and the buyer decides.
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTED");
  assert.equal(db.read(`inspections/${id}`).report.majorIssues, 1);
  assert.equal(db.read(`inspections/${id}`).report.minorIssues, 2);
  assert.equal(db.read(`inspections/${id}`).report.result, undefined);
  const product = db.read("products/p1");
  assert.equal(product.inspection.status, "INSPECTED");
  assert.equal(product.inspection.majorIssues, 1);
  assert.equal(product.inspection.minorIssues, 2);
  // The agent earns the N$50 whatever condition the item was in.
  assert.equal(wallet("agent-1").balanceCents, 5000);
});

test("there is no INSPECTION_FAILED outcome anywhere", () => {
  const source = require("node:fs").readFileSync(new URL("../src/inspections.ts", import.meta.url), "utf8");
  assert.ok(!source.includes("INSPECTION_FAILED"));
  assert.ok(!/result\s*===\s*"(pass|fail)"/.test(source));
});

test("the checklist values describe condition, not pass or fail", () => {
  const found = new Set();
  const submitSource = require("node:fs").readFileSync(new URL("../src/inspections.ts", import.meta.url), "utf8");
  for (const word of ["as_described", "minor_issue", "major_issue", "na"]) {
    assert.ok(submitSource.includes(`"${word}"`), `${word} should be an allowed finding`);
    found.add(word);
  }
  assert.equal(found.size, 4);
});

test("an approved report can still be finished if the seller took the listing down after the agent did the work", async () => {
  const id = await inspectionAt("submitted");
  db.remove("products/p1");
  // The listing is gone, but the agent did the inspection, so they are still paid.
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTED");
  assert.equal(wallet("agent-1").balanceCents, 5000);
});

test("rejecting a report sends it back without paying anyone", async () => {
  const id = await inspectionAt("submitted");
  await assertCode(doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "reject" }), "invalid-argument");

  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "reject", note: "Photos are blurry" });
  const record = db.read(`inspections/${id}`);
  assert.equal(record.status, "AGENT_ASSIGNED");
  assert.equal(record.reportStatus, "rejected");
  assert.equal(record.reviewNote, "Photos are blurry");
  assert.equal(wallet("agent-1"), undefined);
  assert.equal(db.read("products/p1").inspection, undefined);
});

test("a report cannot be approved if the listing changed after the agent started", async () => {
  const id = await inspectionAt("submitted");
  db.seed("products/p1", { ...db.read("products/p1"), description: "Now has a cracked screen" });

  await assertCode(doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" }), "failed-precondition");
  assert.equal(db.read("products/p1").inspection, undefined);
  assert.equal(wallet("agent-1"), undefined);
});

test("the inspection stays on the listing if the buyer never buys", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  // Nothing about a buyer walking away touches the badge.
  assert.equal(insp.inspectionStillValid(db.read("products/p1")), true);
  assert.equal(db.read("products/p1").inspection.status, "INSPECTED");
});

test("an inspected listing cannot be inspected again while it is valid", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  await assertCode(doInspect("buyer-1", { action: "requestInspection", productId: "p1" }), "failed-precondition");
});

// ---------------- the seller removes the item ----------------

const removed = (productId = "p1") => insp.cancelOpenInspectionsForProduct(db, productId, "The seller removed the item.");

test("if the seller removes the item before the inspection, the buyer is owed the full N$50", async () => {
  const id = await inspectionAt("assigned"); // fee paid, agent assigned, nothing inspected yet
  assert.equal(await removed(), 1);

  const record = db.read(`inspections/${id}`);
  assert.equal(record.status, "INSPECTION_CANCELLED");
  assert.equal(record.feeStatus, "refund_due");
  assert.equal(record.cancelledBy, "system");

  // An admin then pays it back and records it.
  await doInspect("admin-1", { action: "markFeeRefunded", inspectionId: id, reference: "REF-1" });
  assert.equal(db.read(`inspections/${id}`).feeStatus, "refunded");
});

test("an inspection that was never paid for is cancelled without anything to refund", async () => {
  const id = await inspectionAt("requested");
  await removed();
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTION_CANCELLED");
  assert.equal(db.read(`inspections/${id}`).feeStatus, "unpaid");
});

test("an inspection already under way is also cancelled and refunded if the item disappears", async () => {
  const id = await inspectionAt("started");
  await removed();
  assert.equal(db.read(`inspections/${id}`).feeStatus, "refund_due");
});

test("a completed inspection's fee is never refunded: removal does not touch it", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  assert.equal(await removed(), 0);

  assert.equal(db.read(`inspections/${id}`).status, "INSPECTED");
  assert.equal(db.read(`inspections/${id}`).feeStatus, "paid");
  await assertCode(doInspect("admin-1", { action: "markFeeRefunded", inspectionId: id, reference: "R" }), "failed-precondition");
  await assertCode(doInspect("admin-1", { action: "cancelInspection", inspectionId: id, reason: "x" }), "failed-precondition");
});

test("a report that was already submitted is left for an admin to finish, not auto-cancelled", async () => {
  const id = await inspectionAt("submitted");
  assert.equal(await removed(), 0);
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTION_IN_PROGRESS");
  assert.equal(db.read(`inspections/${id}`).reportStatus, "submitted");
});

test("removing one listing does not touch another listing's inspection", async () => {
  const id = await inspectionAt("paid");
  assert.equal(await removed("some-other-product"), 0);
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTION_REQUESTED");
});

test("anyone can read an approved report, so a later buyer does not need to pay for another", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  // The listing now carries the inspection, and a new inspection cannot be requested.
  await assertCode(doInspect("buyer-1", { action: "requestInspection", productId: "p1" }), "failed-precondition");
  assert.equal(db.read("products/p1").inspection.inspectionId, id);
});

// ---------------- cancelling and refunds ----------------

test("an admin can cancel a paid request and record the refund", async () => {
  const id = await inspectionAt("paid");
  await assertCode(doInspect("buyer-1", { action: "cancelInspection", inspectionId: id, reason: "x" }), "permission-denied");

  await doInspect("admin-1", { action: "cancelInspection", inspectionId: id, reason: "Seller withdrew the item" });
  assert.equal(db.read(`inspections/${id}`).status, "INSPECTION_CANCELLED");
  assert.equal(db.read(`inspections/${id}`).feeStatus, "refund_due");

  await doInspect("admin-1", { action: "markFeeRefunded", inspectionId: id, reference: "REF-9" });
  assert.equal(db.read(`inspections/${id}`).feeStatus, "refunded");
  assert.equal(db.read(`inspectionPayments/${id}`).refundReference, "REF-9");
  await assertCode(doInspect("admin-1", { action: "markFeeRefunded", inspectionId: id, reference: "REF-9" }), "failed-precondition");

  // The listing is free to be inspected again.
  await doInspect("buyer-1", { action: "requestInspection", productId: "p1" });
});

test("a finished inspection cannot be cancelled", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  await assertCode(doInspect("admin-1", { action: "cancelInspection", inspectionId: id, reason: "x" }), "failed-precondition");
});

test("an admin can reassign an inspection to another agent", async () => {
  const id = await inspectionAt("started");
  db.seed("agents/agent-2", { name: "Two", towns: ["Windhoek"], status: "active", idVerified: true });
  await doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId: "agent-2" });
  const record = db.read(`inspections/${id}`);
  assert.equal(record.agentId, "agent-2");
  assert.equal(record.status, "AGENT_ASSIGNED");
  await assertCode(doInspect("agent-1", { action: "startInspection", inspectionId: id }), "permission-denied");
});

// ---------------- agent management ----------------

test("only an admin can manage agents", async () => {
  await assertCode(call(manageAgent, "buyer-1", { action: "setAgentStatus", agentId: "agent-1", status: "suspended" }), "permission-denied");

  await call(manageAgent, "admin-1", { action: "setAgentStatus", agentId: "agent-1", status: "suspended" });
  assert.equal(db.read("agents/agent-1").status, "suspended");

  await assertCode(call(manageAgent, "admin-1", { action: "setAgentStatus", agentId: "agent-1", status: "hacker" }), "invalid-argument");
  await call(manageAgent, "admin-1", { action: "updateAgent", agentId: "agent-1", towns: ["Windhoek", "Swakopmund"] });
  assert.deepEqual(db.read("agents/agent-1").towns, ["Windhoek", "Swakopmund"]);
  await call(manageAgent, "admin-1", { action: "verifyAgentId", agentId: "agent-1", verified: false });
  assert.equal(db.read("agents/agent-1").idVerified, false);
  await assertCode(call(manageAgent, "admin-1", { action: "updateAgent", agentId: "ghost", name: "x" }), "not-found");
  await assertCode(call(manageAgent, "admin-1", { action: "updateAgent", agentId: "agent-1", towns: [] }), "invalid-argument");
});

// ---------------- the agent's share of a sale ----------------

function seedSale(id, { method = "eft", amount = 1000, commission = 150, sellerId = "seller-1", buyerId = "buyer-1", inspection } = {}) {
  db.seed(`products/sale-${id}`, { sellerId, status: "active", isSold: false, category: "Phones", ...(method === "cash" ? { reservedTransactionId: id } : {}), ...(inspection ? { inspection } : {}) });
  db.seed(`transactions/${id}`, {
    buyerId,
    sellerId,
    productId: `sale-${id}`,
    sellerPhone: "+264811111111",
    status: method === "cash" ? "paid_secure" : "meetup_ready",
    meetupStatus: method === "cash" ? "not_ready" : "ready",
    paymentMethod: method,
    paymentStatus: "paid",
    escrowStatus: method === "cash" ? "not_applicable" : "held",
    acceptedAmount: amount,
    commissionAmount: commission,
  });
  if (method !== "cash") {
    db.seed(`transactionMeetupSecrets/${id}`, { qrCodeValue: `QR-${id}`, meetupPin: "4821", attempts: 0, used: false, expiresAt: Date.now() + 60000 });
  }
}
const complete = (id, uid = "seller-1") => call(manageTx, uid, {
  action: db.read(`transactions/${id}`).paymentMethod === "cash" ? "completeCashSale" : "completeMeetup",
  transactionId: id,
  pin: "4821",
});
const inspected = { status: "INSPECTED", inspectionId: "insp-1", agentId: "agent-1" };

const releaseFunds = (id) => call(walletAdmin, "admin-1", { action: "releaseEscrow", transactionId: id });
const payDebt = (seller, amount, requestId) =>
  call(walletAdmin, "admin-1", { action: "recordDebtPayment", sellerId: seller, amount, reference: "EFT-1", requestId });
const agentWallet = () => wallet("agent-1") ?? { balanceCents: 0, pendingCents: 0, debtCents: 0 };

test("an online sale gives the agent 30% of Zama's commission, pending until the funds are released", async () => {
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("tx-1", { inspection: inspected });
  await complete("tx-1");

  assert.equal(agentWallet().pendingCents, 4500); // N$45 of N$150
  assert.equal(agentWallet().balanceCents, 0); // nothing is available yet
  const transaction = db.read("transactions/tx-1");
  assert.equal(transaction.agentShareCents, 4500);
  assert.equal(transaction.agentShareStatus, "pending");
  assert.equal(db.read("inspections/insp-1").commissionShareTransactionId, "tx-1");
  assert.equal(wallet("seller-1").pendingCents, 85000); // the share comes out of Zama's cut, not the seller's

  await releaseFunds("tx-1");
  assert.equal(agentWallet().pendingCents, 0);
  assert.equal(agentWallet().balanceCents, 4500);
  assert.equal(db.read("transactions/tx-1").agentShareStatus, "released");

  // Releasing is not repeatable, so the agent cannot be paid twice.
  await assert.rejects(releaseFunds("tx-1"));
  assert.equal(agentWallet().balanceCents, 4500);
});

test("the roadmap example adds up: the agent earns N$50 for the inspection and N$45 on the sale", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  assert.equal(agentWallet().balanceCents, 5000); // the fee is available straight away

  const badge = db.read("products/p1").inspection;
  seedSale("tx-1", { inspection: badge });
  await complete("tx-1");
  await releaseFunds("tx-1");

  assert.equal(agentWallet().balanceCents, 5000 + 4500);
});

test("a cash sale does NOT pay the agent until Zama has collected the commission", async () => {
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("tx-1", { method: "cash", inspection: inspected });
  await complete("tx-1");

  // The seller owes N$150 and Zama has collected none of it, so Zama has paid the agent nothing.
  assert.equal(wallet("seller-1").debtCents, 15000);
  assert.equal(agentWallet().pendingCents, 4500);
  assert.equal(agentWallet().balanceCents, 0);
  assert.equal(db.read("commissionReceivables/tx_tx-1").collectedCents, 0);
});

test("the agent's share is released in proportion as the seller pays the commission", async () => {
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("tx-1", { method: "cash", inspection: inspected });
  await complete("tx-1");

  await payDebt("seller-1", 75, "req-00000001"); // half of N$150
  assert.equal(db.read("commissionReceivables/tx_tx-1").collectedCents, 7500);
  assert.equal(agentWallet().balanceCents, 2250); // half of N$45
  assert.equal(agentWallet().pendingCents, 2250);

  await payDebt("seller-1", 75, "req-00000002"); // the rest
  assert.equal(db.read("commissionReceivables/tx_tx-1").open, false);
  assert.equal(agentWallet().balanceCents, 4500);
  assert.equal(agentWallet().pendingCents, 0);
});

test("a cash commission paid from the seller's balance frees the agent's share at once", async () => {
  // The seller already has N$850 available from an earlier online sale.
  seedSale("earlier");
  await complete("earlier");
  await releaseFunds("earlier");
  assert.equal(wallet("seller-1").balanceCents, 85000);

  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("tx-1", { method: "cash", inspection: inspected });
  await complete("tx-1");

  // Zama collects the N$150 from the balance immediately, so the agent is paid immediately.
  assert.equal(wallet("seller-1").debtCents, 0);
  assert.equal(wallet("seller-1").balanceCents, 85000 - 15000);
  assert.equal(agentWallet().balanceCents, 4500);
  assert.equal(agentWallet().pendingCents, 0);
});

test("money collected is applied to the oldest sale first", async () => {
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("old", { method: "cash", inspection: inspected });
  await complete("old");
  await new Promise((resolve) => setTimeout(resolve, 5)); // real sales never share a millisecond
  seedSale("new", { method: "cash" });
  await complete("new");

  await payDebt("seller-1", 150, "req-00000003"); // exactly the older sale's commission
  assert.equal(db.read("commissionReceivables/tx_old").open, false);
  assert.equal(db.read("commissionReceivables/tx_new").collectedCents, 0);
  assert.equal(agentWallet().balanceCents, 4500); // the old sale had the agent
});

test("there is no share for an uninspected, expired or self-dealing sale", async () => {
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });

  seedSale("plain");
  await complete("plain");
  seedSale("expired", { inspection: { ...inspected, status: "INSPECTION_EXPIRED" } });
  await complete("expired");
  seedSale("self-seller", { sellerId: "agent-1", inspection: inspected });
  await complete("self-seller", "agent-1");
  seedSale("self-buyer", { buyerId: "agent-1", inspection: inspected });
  await complete("self-buyer");

  // No commission share was ever created. (The agent is the seller in one of these
  // sales, so their wallet legitimately holds that sale's proceeds.)
  assert.equal(ledger().filter((e) => e.type.startsWith("agent_share")).length, 0);
});

test("a sale cannot be completed twice, so the share cannot be recorded twice", async () => {
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("tx-1", { inspection: inspected });
  await complete("tx-1");
  await assert.rejects(complete("tx-1"));
  assert.equal(agentWallet().pendingCents, 4500);
});

test("the agent's wallet always equals the sum of its ledger entries", async () => {
  const id = await inspectionAt("submitted");
  await doInspect("admin-1", { action: "reviewReport", inspectionId: id, decision: "approve" });
  db.seed("inspections/insp-1", { status: "INSPECTED", agentId: "agent-1" });
  seedSale("tx-1", { method: "cash", inspection: inspected });
  await complete("tx-1");
  await payDebt("seller-1", 100, "req-00000004");

  const mine = ledger().filter((e) => e.sellerId === "agent-1");
  const sum = (key) => mine.reduce((total, e) => total + (e[key] || 0), 0);
  const now = agentWallet();
  assert.equal(sum("balanceDeltaCents"), now.balanceCents);
  assert.equal(sum("pendingDeltaCents"), now.pendingCents);
  // Fee (5000) is available; of the 4500 share, 100/150 has been collected = 3000 released.
  assert.equal(now.balanceCents, 5000 + 3000);
  assert.equal(now.pendingCents, 1500);
});

// ---------------- contact details for the agent ----------------

test("the agent gets the seller's and buyer's numbers in a private record, not on the inspection", async () => {
  const id = await inspectionAt("assigned");

  const contacts = db.read(`inspectionContacts/${id}`);
  assert.equal(contacts.agentId, "agent-1");
  assert.equal(contacts.sellerPhone, "+264811000001");
  assert.equal(contacts.requesterPhone, "+264811000002");
  assert.equal(contacts.town, "Windhoek");

  // The inspection itself, which becomes public once it passes, carries no phone numbers.
  const record = JSON.stringify(db.read(`inspections/${id}`));
  assert.ok(!record.includes("+2648110000"), "inspection must not contain phone numbers");
});

test("reassigning an inspection moves the contact record to the new agent", async () => {
  const id = await inspectionAt("assigned");
  db.seed("agents/agent-2", { name: "Two", towns: ["Windhoek"], status: "active", idVerified: true });
  await doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId: "agent-2" });
  assert.equal(db.read(`inspectionContacts/${id}`).agentId, "agent-2");
});

test("a refused assignment leaves no contact record behind", async () => {
  const id = await inspectionAt("paid");
  db.seed("agents/elsewhere", { name: "E", towns: ["Rundu"], status: "active", idVerified: true });
  await assertCode(doInspect("admin-1", { action: "assignAgent", inspectionId: id, agentId: "elsewhere" }), "failed-precondition");
  assert.equal(db.read(`inspectionContacts/${id}`), undefined);
});
