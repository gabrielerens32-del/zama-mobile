import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, beforeEach, after, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

const PROJECT_ID = "demo-zama-rules-test";
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", "admin-1"), { isAdmin: true, verified: true });
    await setDoc(doc(db, "users", "buyer-1"), { isAdmin: false, verified: false });
    await setDoc(doc(db, "users", "seller-1"), { isAdmin: false, verified: false });
    await setDoc(doc(db, "users", "outsider-1"), { isAdmin: false, verified: false });
    await setDoc(doc(db, "transactions", "tx-1"), {
      buyerId: "buyer-1",
      sellerId: "seller-1",
      status: "awaiting_payment",
    });
    await setDoc(doc(db, "products", "product-1"), {
      sellerId: "seller-1",
      title: "Test device",
      status: "active",
    });
    await setDoc(doc(db, "foods", "food-1"), {
      sellerId: "seller-1",
      name: "Test meal",
      rating: 4,
      reviews: 1,
      reviewList: [],
    });
    await setDoc(doc(db, "foodOrders", "food-order-1"), {
      buyerId: "buyer-1",
      sellerId: "seller-1",
      foodId: "food-1",
      totalPrice: 100,
      status: "pending",
    });
    await setDoc(doc(db, "transactionMeetupSecrets", "tx-1"), {
      qrToken: "private-test-token",
      sellerPin: "1234",
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

const dbFor = (uid) => testEnv.authenticatedContext(uid).firestore();
const signedOutDb = () => testEnv.unauthenticatedContext().firestore();

test("transaction reads are limited to buyer, seller, and admin", async () => {
  await assertSucceeds(getDoc(doc(dbFor("buyer-1"), "transactions", "tx-1")));
  await assertSucceeds(getDoc(doc(dbFor("seller-1"), "transactions", "tx-1")));
  await assertSucceeds(getDoc(doc(dbFor("admin-1"), "transactions", "tx-1")));
  await assertFails(getDoc(doc(dbFor("outsider-1"), "transactions", "tx-1")));
  await assertFails(getDoc(doc(signedOutDb(), "transactions", "tx-1")));
});

test("transaction queries must constrain results to the signed-in participant", async () => {
  const buyerQuery = query(
    collection(dbFor("buyer-1"), "transactions"),
    where("buyerId", "==", "buyer-1"),
  );
  const sellerQuery = query(
    collection(dbFor("seller-1"), "transactions"),
    where("sellerId", "==", "seller-1"),
  );
  const broadQuery = collection(dbFor("outsider-1"), "transactions");

  await assertSucceeds(getDocs(buyerQuery));
  await assertSucceeds(getDocs(sellerQuery));
  await assertFails(getDocs(broadQuery));
});

test("clients cannot create, update, or delete transaction documents", async () => {
  const buyerDb = dbFor("buyer-1");
  const transaction = doc(buyerDb, "transactions", "tx-1");

  await assertFails(setDoc(doc(buyerDb, "transactions", "tx-new"), {
    buyerId: "buyer-1",
    sellerId: "seller-1",
    status: "paid_secure",
  }));
  await assertFails(updateDoc(transaction, { status: "paid_secure" }));
  await assertFails(deleteDoc(transaction));
});

test("meetup QR and PIN secrets are inaccessible to all client roles", async () => {
  for (const uid of ["buyer-1", "seller-1", "admin-1", "outsider-1"]) {
    const db = dbFor(uid);
    await assertFails(getDoc(doc(db, "transactionMeetupSecrets", "tx-1")));
    await assertFails(setDoc(doc(db, "transactionMeetupSecrets", "fake"), {
      qrToken: "attacker-token",
    }));
  }
});

test("users cannot promote themselves to admin or change verification status", async () => {
  const buyerDb = dbFor("buyer-1");
  const profile = doc(buyerDb, "users", "buyer-1");

  await assertFails(updateDoc(profile, { isAdmin: true }));
  await assertFails(updateDoc(profile, { verified: true }));
  await assertFails(setDoc(doc(buyerDb, "users", "buyer-1"), {
    isAdmin: true,
    verified: false,
  }));
});

test("a seller may edit their listing but cannot transfer its ownership", async () => {
  const sellerDb = dbFor("seller-1");
  const product = doc(sellerDb, "products", "product-1");

  await assertSucceeds(updateDoc(product, { title: "Updated device" }));
  await assertFails(updateDoc(product, { sellerId: "outsider-1" }));
  await assertFails(updateDoc(product, { sellerPhone: "0812345678" }));
  await assertFails(deleteDoc(doc(dbFor("outsider-1"), "products", "product-1")));
});

test("food listing owners cannot transfer seller ownership", async () => {
  const sellerDb = dbFor("seller-1");
  const food = doc(sellerDb, "foods", "food-1");

  await assertSucceeds(updateDoc(food, { name: "Updated meal" }));
  await assertFails(updateDoc(food, { sellerId: "outsider-1" }));
  await assertFails(deleteDoc(doc(dbFor("outsider-1"), "foods", "food-1")));
});

test("food order participant access remains functional", async () => {
  const buyerDb = dbFor("buyer-1");
  const order = doc(buyerDb, "foodOrders", "food-order-1");

  await assertSucceeds(getDoc(order));
  await assertSucceeds(updateDoc(order, { status: "accepted" }));
  await assertFails(updateDoc(order, { buyerId: "outsider-1" }));
  await assertFails(getDoc(doc(dbFor("outsider-1"), "foodOrders", "food-order-1")));
});

test("unlisted collections remain denied", async () => {
  await assertFails(getDoc(doc(dbFor("buyer-1"), "privateInternalData", "secret")));
});
