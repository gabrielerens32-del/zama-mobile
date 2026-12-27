// Tests the food order and review functions: server-side pricing and stock,
// role-based status changes, and verified reviews.
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { createRequire } from "node:module";
import { createFakeDb } from "./fakeDb.mjs";

const require = createRequire(import.meta.url);
const { createFoodWorkflow, parseFoodPrice } = require("../lib/foodWorkflow.js");
const { planFoodSale, applyEntries } = require("../lib/walletLedger.js");

let db;
let place;
let setStatus;
let review;
let confirmPayment;
let getPaymentOptions;
let markPayment;

const accounts = {
  "buyer-1": { displayName: "Buyer One", phoneNumber: "+264811111111" },
  "buyer-2": { displayName: "Buyer Two", phoneNumber: "+264822222222" },
  "seller-1": { displayName: "Real Seller", phoneNumber: "+264833333333" },
};
const lookup = async (uid) => accounts[uid] ?? null;

const run = (fn, uid, data) => fn.run({ auth: uid ? { uid } : undefined, data, rawRequest: {} });

async function assertCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

const orders = () => [...db.entries()].filter(([p]) => p.startsWith("foodOrders/") && !p.includes("/messages/"));
const food = () => db.read("foods/food-1");

beforeEach(() => {
  db = createFakeDb();
  const workflow = createFoodWorkflow(db, lookup);
  place = workflow.placeFoodOrder;
  setStatus = workflow.updateFoodOrderStatus;
  review = workflow.submitFoodReview;
  confirmPayment = workflow.confirmFoodPayment;
  getPaymentOptions = workflow.getFoodPaymentOptions;
  markPayment = workflow.markFoodPaymentSent;
  db.seed("foods/food-1", {
    sellerId: "seller-1",
    sellerName: "Listed Name",
    sellerPhone: "0812345678", // a fake number on the listing must never reach an order
    name: "Kapana",
    price: "N$45",
    image: "https://example.com/k.jpg",
    delivery: "Pickup",
    quantity: 5,
    available: true,
    rating: 0,
    reviews: 0,
    reviewList: [],
  });
});

test("prices parse from display strings and bad prices are refused", () => {
  assert.equal(parseFoodPrice("N$45"), 45);
  assert.equal(parseFoodPrice("45.50"), 45.5);
  for (const bad of ["free", "", "N$0", "-5", undefined]) {
    assert.throws(() => parseFoodPrice(bad), (e) => e.code === "failed-precondition");
  }
});

// ---------------- placing an order ----------------

test("the server sets the price and takes the seller's real phone from their account", async () => {
  const { orderId } = await run(place, "buyer-1", { foodId: "food-1", quantity: 2, totalPrice: 0, sellerPhone: "000" });
  const order = db.read(`foodOrders/${orderId}`);

  assert.equal(order.totalPrice, 90); // a total sent by the client is ignored
  assert.equal(order.unitPrice, 45);
  assert.equal(order.sellerPhone, "+264833333333"); // not the fake number on the listing
  assert.equal(order.buyerPhone, "+264811111111");
  assert.equal(order.sellerName, "Real Seller");
  assert.equal(order.buyerId, "buyer-1");
  assert.equal(order.sellerId, "seller-1");
  assert.equal(order.status, "Pending");
});

test("buyers see enabled payment method names, while the order receives the seller's private details", async () => {
  db.seed("foodSellerPaymentProfiles/seller-1", {
    sellerId: "seller-1",
    methods: {
      EasyWallet: { enabled: true, number: "0812345678" },
      BlueVoucher: { enabled: false, number: "0819999999" },
    },
  });
  const options = await run(getPaymentOptions, "buyer-1", { foodId: "food-1" });
  assert.deepEqual(options.methods, ["Cash", "EasyWallet"]);

  const { orderId } = await run(place, "buyer-1", {
    foodId: "food-1", quantity: 1, paymentMethod: "EasyWallet",
  });
  const order = db.read(`foodOrders/${orderId}`);
  assert.equal(order.paymentMethod, "EasyWallet");
  assert.equal(order.paymentDetails.number, "0812345678");
  assert.equal(order.paymentStatus, "awaiting_payment");
  await assertCode(run(place, "buyer-2", { foodId: "food-1", quantity: 1, paymentMethod: "EFT" }), "failed-precondition");
});

test("buyer reports a direct payment and only the seller can confirm receipt", async () => {
  db.seed("foodSellerPaymentProfiles/seller-1", {
    sellerId: "seller-1",
    methods: { Pay2Cell: { enabled: true, number: "0812345678" } },
  });
  const { orderId } = await run(place, "buyer-1", { foodId: "food-1", quantity: 1, paymentMethod: "Pay2Cell" });
  await assertCode(run(markPayment, "seller-1", { orderId }), "permission-denied");
  await run(markPayment, "buyer-1", { orderId, reference: "PAY-123" });
  assert.equal(db.read(`foodOrders/${orderId}`).paymentStatus, "buyer_marked_paid");
  await assertCode(run(confirmPayment, "buyer-1", { orderId }), "permission-denied");
  await run(confirmPayment, "seller-1", { orderId });
  assert.equal(db.read(`foodOrders/${orderId}`).paymentStatus, "paid");
  assert.equal(db.read(`foodOrders/${orderId}`).paymentReference, "PAY-123");
});

test("cash is confirmed by the seller and paid orders cannot be cancelled", async () => {
  const { orderId } = await run(place, "buyer-1", { foodId: "food-1", quantity: 1 });
  assert.equal(db.read(`foodOrders/${orderId}`).paymentStatus, "cash_due");
  await assertCode(run(markPayment, "buyer-1", { orderId }), "failed-precondition");
  await run(confirmPayment, "seller-1", { orderId });
  assert.equal(db.read(`foodOrders/${orderId}`).paymentStatus, "paid");
  await assertCode(move("buyer-1", orderId, "Cancelled"), "failed-precondition");
});

test("placing an order takes stock, and the last portion marks the food unavailable", async () => {
  await run(place, "buyer-1", { foodId: "food-1", quantity: 3 });
  assert.equal(food().quantity, 2);
  assert.equal(food().available, true);

  await run(place, "buyer-2", { foodId: "food-1", quantity: 2 });
  assert.equal(food().quantity, 0);
  assert.equal(food().available, false);
});

test("ordering more than the stock, or from an unavailable listing, is refused", async () => {
  await assertCode(run(place, "buyer-1", { foodId: "food-1", quantity: 6 }), "failed-precondition");
  db.seed("foods/food-1", { ...food(), available: false });
  await assertCode(run(place, "buyer-1", { foodId: "food-1", quantity: 1 }), "failed-precondition");
  assert.equal(orders().length, 0);
});

test("two buyers cannot take the same last portion", async () => {
  db.seed("foods/food-1", { ...food(), quantity: 1 });
  await run(place, "buyer-1", { foodId: "food-1", quantity: 1 });
  await assertCode(run(place, "buyer-2", { foodId: "food-1", quantity: 1 }), "failed-precondition");
  assert.equal(orders().length, 1);
});

test("quantity, ownership, sign-in and missing listings are validated", async () => {
  for (const quantity of [0, -1, 1.5, 21, "x"]) {
    await assertCode(run(place, "buyer-1", { foodId: "food-1", quantity }), "invalid-argument");
  }
  await assertCode(run(place, "seller-1", { foodId: "food-1", quantity: 1 }), "permission-denied");
  await assertCode(run(place, undefined, { foodId: "food-1", quantity: 1 }), "unauthenticated");
  await assertCode(run(place, "buyer-1", { foodId: "nope", quantity: 1 }), "not-found");
  await assertCode(run(place, "buyer-1", { quantity: 1 }), "invalid-argument");
});

// ---------------- order status ----------------

async function newOrder(quantity = 2) {
  return (await run(place, "buyer-1", { foodId: "food-1", quantity })).orderId;
}
const move = (uid, orderId, status) => run(setStatus, uid, { orderId, status });
const confirm = (orderId) => run(confirmPayment, "seller-1", { orderId });

test("the seller moves an order through the normal steps", async () => {
  const id = await newOrder();
  for (const status of ["Accepted", "Preparing", "Ready"]) {
    await move("seller-1", id, status);
    assert.equal(db.read(`foodOrders/${id}`).status, status);
  }
  await confirm(id);
  await move("seller-1", id, "Delivered");
  assert.equal(db.read(`foodOrders/${id}`).status, "Delivered");
  assert.ok(db.read(`foodOrders/${id}`).deliveredAt);
});

test("a buyer cannot accept, deliver or skip steps, and a stranger cannot touch an order", async () => {
  const id = await newOrder();
  await assertCode(move("buyer-1", id, "Accepted"), "failed-precondition");
  await assertCode(move("buyer-1", id, "Delivered"), "failed-precondition");
  await assertCode(move("seller-1", id, "Delivered"), "failed-precondition"); // cannot skip ahead
  await assertCode(move("buyer-2", id, "Cancelled"), "permission-denied");
  await assertCode(move("seller-1", id, "Banana"), "invalid-argument");
  assert.equal(db.read(`foodOrders/${id}`).status, "Pending");
});

test("a buyer can cancel only before the seller accepts, and stock comes back", async () => {
  const id = await newOrder(2);
  assert.equal(food().quantity, 3);

  await move("buyer-1", id, "Cancelled");
  assert.equal(db.read(`foodOrders/${id}`).status, "Cancelled");
  assert.equal(food().quantity, 5);
  assert.equal(food().available, true);

  const second = await newOrder(1);
  await move("seller-1", second, "Accepted");
  await assertCode(move("buyer-1", second, "Cancelled"), "failed-precondition");
});

test("cancelling the last portions makes the food available again", async () => {
  db.seed("foods/food-1", { ...food(), quantity: 1 });
  const id = await newOrder(1);
  assert.equal(food().available, false);
  await move("seller-1", id, "Cancelled");
  assert.equal(food().quantity, 1);
  assert.equal(food().available, true);
});

test("delivered and cancelled orders are final", async () => {
  const id = await newOrder();
  for (const s of ["Accepted", "Preparing", "Ready"]) await move("seller-1", id, s);
  await confirm(id);
  await move("seller-1", id, "Delivered");
  await assertCode(move("seller-1", id, "Cancelled"), "failed-precondition");
  await assertCode(move("seller-1", id, "Pending"), "failed-precondition");
});

// ---------------- reviews ----------------

async function deliveredOrder(buyer = "buyer-1") {
  const { orderId } = await run(place, buyer, { foodId: "food-1", quantity: 1 });
  for (const s of ["Accepted", "Preparing", "Ready"]) await move("seller-1", orderId, s);
  await confirm(orderId);
  await move("seller-1", orderId, "Delivered");
  return orderId;
}
const rate = (uid, rating, comment = "Tasty", extra = {}) =>
  run(review, uid, { foodId: "food-1", rating, comment, userName: "Buyer", ...extra });

test("only a buyer with a delivered order can review", async () => {
  await assertCode(rate("buyer-1", 5), "permission-denied"); // never ordered

  const { orderId } = await run(place, "buyer-1", { foodId: "food-1", quantity: 1 });
  await assertCode(rate("buyer-1", 5), "permission-denied"); // ordered, not delivered yet
  await move("seller-1", orderId, "Accepted");
  await assertCode(rate("buyer-1", 5), "permission-denied");
});

test("a delivered order can be reviewed, and the average is worked out on the server", async () => {
  await deliveredOrder("buyer-1");
  await deliveredOrder("buyer-2");
  await rate("buyer-1", 5);
  await rate("buyer-2", 2);

  assert.equal(food().reviews, 2);
  assert.equal(food().rating, 3.5);
  assert.equal(food().reviewList.length, 2);
});

test("a buyer's second review replaces their first instead of adding another", async () => {
  await deliveredOrder("buyer-1");
  await rate("buyer-1", 1, "Cold");
  await rate("buyer-1", 5, "Reheated, great");

  assert.equal(food().reviews, 1);
  assert.equal(food().rating, 5);
  assert.equal(food().reviewList[0].comment, "Reheated, great");
});

test("the reviewer's identity comes from their login, not the request", async () => {
  await deliveredOrder("buyer-1");
  await rate("buyer-1", 4, "Good", { userId: "buyer-2", rating2: 1 });
  assert.equal(food().reviewList[0].userId, "buyer-1");
});

test("ratings and comments are validated and the seller cannot review their own food", async () => {
  await deliveredOrder("buyer-1");
  for (const rating of [0, 6, 2.5, "five", undefined]) {
    await assertCode(rate("buyer-1", rating), "invalid-argument");
  }
  await assertCode(rate("buyer-1", 5, "   "), "invalid-argument");
  await assertCode(run(review, undefined, { foodId: "food-1", rating: 5, comment: "x" }), "unauthenticated");
  await assertCode(rate("seller-1", 5), "permission-denied");
  assert.equal(food().reviews, 0);
});

// ---------------- commission-free food orders ----------------

test("the food ledger ignores any caller-supplied commission and never adds food debt", () => {
  const before = { balanceCents: 0, pendingCents: 0, debtCents: 0, totalSalesCents: 0 };
  const entries = planFoodSale(before, {
    sellerId: "seller-1",
    orderId: "direct-ledger-test",
    grossCents: 10000,
    commissionCents: 1500, // malicious or stale caller input must have no effect
  });

  assert.equal(entries[0].debtDeltaCents, 0);
  assert.equal(entries[0].commissionCents, 0);
  assert.equal(applyEntries(before, entries).debtCents, 0);
  assert.equal(applyEntries(before, entries).totalSalesCents, 10000);
});

const wallet = () => db.read("sellerWallets/seller-1");
const deliver = async (id) => {
  for (const s of ["Accepted", "Preparing", "Ready"]) await move("seller-1", id, s);
  await confirm(id);
  await move("seller-1", id, "Delivered");
};

test("a delivered food order records sales but charges no commission or debt", async () => {
  const id = await newOrder(2); // 2 x N$45 = N$90
  await deliver(id);

  const order = db.read(`foodOrders/${id}`);
  assert.equal(wallet().debtCents, 0);
  assert.equal(wallet().totalSalesCents, 9000);
  assert.equal(order.commissionCents, 0);
  assert.equal(order.commissionRate, 0);
  assert.equal(db.read(`commissionReceivables/food_${id}`), undefined);
  const ledger = [...db.entries()].find(([path]) => path === `walletLedger/foodsale_${id}`)?.[1];
  assert.equal(ledger.type, "food_sale_no_commission");
  assert.equal(ledger.commissionCents, 0);
  assert.equal(wallet().balanceCents, 0); // cash goes directly to the seller
});

test("nothing is recorded until the order is actually delivered, or if it is cancelled", async () => {
  const id = await newOrder(2);
  for (const s of ["Accepted", "Preparing", "Ready"]) await move("seller-1", id, s);
  assert.equal(wallet(), undefined);

  const second = await newOrder(1);
  await move("seller-1", second, "Cancelled");
  assert.equal(wallet(), undefined);
  assert.equal(db.read(`commissionReceivables/food_${second}`), undefined);
});

test("food has zero commission even on smaller orders", async () => {
  const id = await newOrder(1);
  await deliver(id);
  assert.equal(wallet().debtCents, 0);
  assert.equal(db.read(`foodOrders/${id}`).commissionCents, 0);
  assert.equal(db.read(`commissionReceivables/food_${id}`), undefined);
});

test("a food order cannot be delivered twice or create a second sales entry", async () => {
  const id = await newOrder(1);
  await deliver(id);
  await assertCode(move("seller-1", id, "Delivered"), "failed-precondition");
  assert.equal(wallet().debtCents, 0);
  assert.equal(wallet().totalSalesCents, 4500);
  assert.equal([...db.entries()].filter(([path]) => path === `walletLedger/foodsale_${id}`).length, 1);
});

test("a commission-free food sale never reduces the seller's existing balance", async () => {
  db.seed("sellerWallets/seller-1", { sellerId: "seller-1", balanceCents: 1000, pendingCents: 0, debtCents: 0, totalSalesCents: 0 });
  const id = await newOrder(2);
  await deliver(id);

  assert.equal(wallet().debtCents, 0);
  assert.equal(wallet().balanceCents, 1000);
  assert.equal(wallet().totalSalesCents, 9000);
  assert.equal(db.read(`commissionReceivables/food_${id}`), undefined);
});
