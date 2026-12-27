import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, beforeEach, after, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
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
    await setDoc(doc(db, "users", "buyer-1"), { isAdmin: false, verified: false, fullName: "Buyer One" });
    await setDoc(doc(db, "users", "seller-1"), { isAdmin: false, verified: false, fullName: "Seller One" });
    await setDoc(doc(db, "users", "outsider-1"), { isAdmin: false, verified: false });
    await setDoc(doc(db, "users", "suspended-1"), { isAdmin: false, verified: false, accountStatus: "suspended" });
    await setDoc(doc(db, "adminModerationLogs", "log-1"), { actorId: "admin-1", action: "user_suspended" });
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
    await setDoc(doc(db, "products", "product-reserved"), {
      sellerId: "seller-1",
      title: "Paid-for device",
      status: "active",
      price: 1000,
      reservedTransactionId: "tx-paid",
    });
    await setDoc(doc(db, "foodOrders", "food-order-1", "messages", "msg-1"), {
      orderId: "food-order-1",
      senderId: "buyer-1",
      senderRole: "buyer",
      text: "Is it still hot?",
      createdAt: 1,
    });
    await setDoc(doc(db, "foodMessages", "legacy-msg"), { orderId: "food-order-1", text: "old chat" });
    await setDoc(doc(db, "sellerWallets", "seller-1"), {
      sellerId: "seller-1",
      balanceCents: 5000,
      pendingCents: 0,
      debtCents: 0,
      totalSalesCents: 5000,
    });
    await setDoc(doc(db, "walletLedger", "entry-1"), {
      sellerId: "seller-1",
      type: "escrow_release",
      balanceDeltaCents: 5000,
    });
    await setDoc(doc(db, "agents", "agent-1"), { name: "Agent One", status: "active", idVerified: true, towns: ["Windhoek"] });
    await setDoc(doc(db, "inspections", "insp-open"), {
      productId: "product-1",
      requesterId: "buyer-1",
      sellerId: "seller-1",
      agentId: "agent-1",
      status: "INSPECTION_IN_PROGRESS",
    });
    await setDoc(doc(db, "inspections", "insp-done"), {
      productId: "product-1",
      requesterId: "buyer-1",
      sellerId: "seller-1",
      agentId: "agent-1",
      status: "INSPECTED",
    });
    await setDoc(doc(db, "inspectionPayments", "insp-open"), { reference: "FNB-1", amountCents: 5000 });
    await setDoc(doc(db, "inspectionContacts", "insp-open"), { agentId: "agent-1", sellerPhone: "+264811000001" });
    await setDoc(doc(db, "commissionReceivables", "tx_t1"), { sellerId: "seller-1", commissionCents: 15000, collectedCents: 0, open: true });
    await setDoc(doc(db, "pushTokens", "tok-1"), { userId: "buyer-1", token: "ExponentPushToken[abcdefghij12]" });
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
      meetupPin: "1234",
    });
    await setDoc(doc(db, "lookingForRequests", "request-1"), {
      requesterId: "buyer-1",
      requesterName: "Buyer One",
      title: "Used laptop",
      description: "Looking for a working laptop.",
      category: "Laptops",
      location: "Walvis Bay",
      university: null,
      maxPrice: 5000,
      status: "open",
      createdAt: 1,
      updatedAt: 1,
    });
    await setDoc(doc(db, "lookingForResponses", "response-1"), {
      requestId: "request-1",
      requesterId: "buyer-1",
      sellerId: "seller-1",
      sellerName: "Seller One",
      message: "I have one available.",
      createdAt: 1,
    });
  });
});

after(async () => {
  await testEnv.cleanup();
});

const dbFor = (uid) => testEnv.authenticatedContext(uid).firestore();
const signedOutDb = () => testEnv.unauthenticatedContext().firestore();

test("anonymous guests can browse public listings but cannot access registered-user actions", async () => {
  const guestDb = testEnv.authenticatedContext("guest-1", {
    firebase: { sign_in_provider: "anonymous" },
  }).firestore();

  await assertSucceeds(getDoc(doc(guestDb, "products", "product-1")));
  await assertSucceeds(getDocs(collection(guestDb, "products")));
  await assertSucceeds(getDoc(doc(guestDb, "foods", "food-1")));
  await assertSucceeds(getDocs(collection(guestDb, "foods")));

  await assertFails(getDoc(doc(guestDb, "users", "buyer-1")));
  await assertFails(setDoc(doc(guestDb, "users", "guest-1"), {
    fullName: "Guest", verified: false, isAdmin: false,
  }));
  await assertFails(setDoc(doc(guestDb, "products", "guest-product"), {
    sellerId: "guest-1", title: "Guest listing", status: "active",
  }));
  await assertFails(setDoc(doc(guestDb, "foods", "guest-food"), {
    sellerId: "guest-1", name: "Guest food", rating: 0, reviews: 0, reviewList: [],
  }));

  await assertFails(getDoc(doc(guestDb, "transactions", "tx-1")));
  await assertFails(getDoc(doc(guestDb, "sellerWallets", "seller-1")));
  await assertFails(getDoc(doc(guestDb, "commissionReceivables", "tx_t1")));
  await assertFails(getDoc(doc(guestDb, "inspections", "insp-open")));
  await assertFails(getDoc(doc(guestDb, "inspections", "insp-done")));
  await assertFails(getDoc(doc(guestDb, "inspectionContacts", "insp-open")));
  await assertFails(getDoc(doc(guestDb, "inspectionPayments", "insp-open")));
});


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

test("a listing with an open paid transaction cannot be edited or deleted by the seller", async () => {
  const sellerDb = dbFor("seller-1");
  const reserved = doc(sellerDb, "products", "product-reserved");

  await assertFails(updateDoc(reserved, { price: 1 }));
  await assertFails(updateDoc(reserved, { status: "removed" }));
  await assertFails(deleteDoc(reserved));
  // The seller cannot lift the reservation themselves either.
  await assertFails(updateDoc(reserved, { reservedTransactionId: null }));
});

test("sellers cannot set or fake a reservation on their own listing", async () => {
  const sellerDb = dbFor("seller-1");

  await assertFails(updateDoc(doc(sellerDb, "products", "product-1"), { reservedTransactionId: "fake" }));
  await assertFails(
    setDoc(doc(sellerDb, "products", "product-new"), {
      sellerId: "seller-1",
      title: "New",
      reservedTransactionId: "fake",
    })
  );
  // An unreserved listing remains fully editable and deletable.
  await assertSucceeds(updateDoc(doc(sellerDb, "products", "product-1"), { title: "Renamed" }));
  await assertSucceeds(deleteDoc(doc(sellerDb, "products", "product-1")));
});

test("admins can read transactions for refund review", async () => {
  await assertSucceeds(getDoc(doc(dbFor("admin-1"), "transactions", "tx-1")));
  await assertFails(getDoc(doc(dbFor("outsider-1"), "transactions", "tx-1")));
});

test("only admins can list open paid deals across all users", async () => {
  const openDeals = (uid) =>
    getDocs(
      query(collection(dbFor(uid), "transactions"), where("status", "in", ["paid_secure", "meetup_ready"]))
    );

  await assertSucceeds(openDeals("admin-1"));
  // A normal user running the same query is denied, because it would match other people's deals.
  await assertFails(openDeals("buyer-1"));
});

test("only the buyer and seller of an order can read its chat", async () => {
  const thread = (uid) => collection(dbFor(uid), "foodOrders", "food-order-1", "messages");

  await assertSucceeds(getDocs(query(thread("buyer-1"), orderBy("createdAt", "asc"))));
  await assertSucceeds(getDocs(thread("seller-1")));
  await assertFails(getDocs(thread("outsider-1")));
});

test("chat messages cannot be written, edited or deleted from the client", async () => {
  const buyerDb = dbFor("buyer-1");
  const sellerDb = dbFor("seller-1");

  await assertFails(
    addDoc(collection(buyerDb, "foodOrders", "food-order-1", "messages"), {
      senderId: "seller-1",
      senderRole: "seller",
      text: "forged",
      createdAt: 2,
    })
  );
  await assertFails(updateDoc(doc(buyerDb, "foodOrders", "food-order-1", "messages", "msg-1"), { text: "edited" }));
  await assertFails(deleteDoc(doc(sellerDb, "foodOrders", "food-order-1", "messages", "msg-1")));
});

test("the old whole-collection chat is closed", async () => {
  await assertFails(getDocs(collection(dbFor("buyer-1"), "foodMessages")));
  await assertFails(getDoc(doc(dbFor("buyer-1"), "foodMessages", "legacy-msg")));
  await assertFails(addDoc(collection(dbFor("buyer-1"), "foodMessages"), { text: "hi" }));
});

test("a seller can read their own wallet and statement but nobody else's", async () => {
  const sellerDb = dbFor("seller-1");

  await assertSucceeds(getDoc(doc(sellerDb, "sellerWallets", "seller-1")));
  await assertSucceeds(
    getDocs(query(collection(sellerDb, "walletLedger"), where("sellerId", "==", "seller-1")))
  );

  await assertFails(getDoc(doc(dbFor("buyer-1"), "sellerWallets", "seller-1")));
  await assertFails(getDoc(doc(dbFor("buyer-1"), "walletLedger", "entry-1")));
  await assertFails(getDocs(collection(sellerDb, "walletLedger"))); // unfiltered listing is denied
});

test("administrators can read every wallet and statement", async () => {
  const adminDb = dbFor("admin-1");

  await assertSucceeds(getDoc(doc(adminDb, "sellerWallets", "seller-1")));
  await assertSucceeds(getDocs(collection(adminDb, "sellerWallets")));
  await assertSucceeds(getDocs(collection(adminDb, "walletLedger")));
});

test("wallet and ledger money can never be written from the client", async () => {
  const sellerDb = dbFor("seller-1");
  const adminDb = dbFor("admin-1");

  await assertFails(updateDoc(doc(sellerDb, "sellerWallets", "seller-1"), { balanceCents: 99999999 }));
  await assertFails(updateDoc(doc(sellerDb, "sellerWallets", "seller-1"), { debtCents: 0 }));
  await assertFails(setDoc(doc(sellerDb, "sellerWallets", "seller-2"), { sellerId: "seller-2", balanceCents: 1 }));
  await assertFails(deleteDoc(doc(sellerDb, "walletLedger", "entry-1")));
  await assertFails(addDoc(collection(sellerDb, "walletLedger"), { sellerId: "seller-1", balanceDeltaCents: 100000 }));
  // Not even an administrator edits money directly; they go through the manageWallet function.
  await assertFails(updateDoc(doc(adminDb, "sellerWallets", "seller-1"), { balanceCents: 1 }));
  await assertFails(addDoc(collection(adminDb, "walletLedger"), { sellerId: "seller-1", balanceDeltaCents: 1 }));
});

test("a seller sees their own commission receivables, administrators see all, nobody can edit them", async () => {
  const sellerDb = dbFor("seller-1");

  await assertSucceeds(getDoc(doc(sellerDb, "commissionReceivables", "tx_t1")));
  await assertSucceeds(getDocs(query(collection(sellerDb, "commissionReceivables"), where("sellerId", "==", "seller-1"))));
  await assertSucceeds(getDocs(collection(dbFor("admin-1"), "commissionReceivables")));
  await assertFails(getDoc(doc(dbFor("buyer-1"), "commissionReceivables", "tx_t1")));
  await assertFails(getDocs(collection(sellerDb, "commissionReceivables"))); // unfiltered

  // A seller cannot wipe what they owe.
  await assertFails(updateDoc(doc(sellerDb, "commissionReceivables", "tx_t1"), { collectedCents: 15000, open: false }));
  await assertFails(deleteDoc(doc(sellerDb, "commissionReceivables", "tx_t1")));
  await assertFails(updateDoc(doc(dbFor("admin-1"), "commissionReceivables", "tx_t1"), { collectedCents: 1 }));
});

test("push tokens are private: nobody can read, write or list them from the app", async () => {
  await assertFails(getDoc(doc(dbFor("buyer-1"), "pushTokens", "tok-1")));
  await assertFails(getDocs(collection(dbFor("buyer-1"), "pushTokens")));
  await assertFails(setDoc(doc(dbFor("buyer-1"), "pushTokens", "mine"), { userId: "buyer-1", token: "ExponentPushToken[abcdefghij12]" }));
  await assertFails(getDoc(doc(dbFor("admin-1"), "pushTokens", "tok-1")));
});

test("agent records are visible to the agent and administrators only", async () => {
  await assertSucceeds(getDoc(doc(dbFor("agent-1"), "agents", "agent-1")));
  await assertSucceeds(getDoc(doc(dbFor("admin-1"), "agents", "agent-1")));
  await assertFails(getDoc(doc(dbFor("buyer-1"), "agents", "agent-1")));
  await assertFails(getDocs(collection(dbFor("buyer-1"), "agents")));
});

test("nobody can create or change an agent or an inspection from the app", async () => {
  const agentDb = dbFor("agent-1");
  const adminDb = dbFor("admin-1");

  await assertFails(setDoc(doc(dbFor("buyer-1"), "agents", "buyer-1"), { status: "active", idVerified: true, towns: ["Windhoek"] }));
  await assertFails(updateDoc(doc(agentDb, "agents", "agent-1"), { idVerified: false, towns: ["Rundu"] }));
  await assertFails(updateDoc(doc(adminDb, "agents", "agent-1"), { status: "suspended" }));
  await assertFails(updateDoc(doc(agentDb, "inspections", "insp-open"), { status: "INSPECTED" }));
  await assertFails(updateDoc(doc(dbFor("buyer-1"), "inspections", "insp-open"), { status: "INSPECTED", feeStatus: "paid" }));
  await assertFails(deleteDoc(doc(adminDb, "inspections", "insp-open")));
  await assertFails(addDoc(collection(dbFor("buyer-1"), "inspections"), { requesterId: "buyer-1", status: "INSPECTED" }));
});

test("an inspection is private to the people involved until it has passed", async () => {
  const open = (uid) => getDoc(doc(dbFor(uid), "inspections", "insp-open"));

  await assertSucceeds(open("buyer-1")); // the requester
  await assertSucceeds(open("seller-1")); // the seller
  await assertSucceeds(open("agent-1")); // the assigned agent
  await assertSucceeds(open("admin-1"));
  await assertFails(open("outsider-1"));

  // A passed inspection backs the INSPECTED badge, so any signed-in user may read it.
  await assertSucceeds(getDoc(doc(dbFor("outsider-1"), "inspections", "insp-done")));
});

test("agents, buyers and sellers can list only their own inspections", async () => {
  const mine = (uid, field) => getDocs(query(collection(dbFor(uid), "inspections"), where(field, "==", uid)));

  await assertSucceeds(mine("agent-1", "agentId"));
  await assertSucceeds(mine("buyer-1", "requesterId"));
  await assertSucceeds(mine("seller-1", "sellerId"));
  await assertSucceeds(getDocs(collection(dbFor("admin-1"), "inspections")));
  await assertFails(getDocs(collection(dbFor("buyer-1"), "inspections"))); // unfiltered
  // Asking for another person's inspections is denied, even with a filter.
  await assertFails(
    getDocs(query(collection(dbFor("outsider-1"), "inspections"), where("requesterId", "==", "buyer-1")))
  );
  await assertFails(
    getDocs(query(collection(dbFor("buyer-1"), "inspections"), where("agentId", "==", "agent-1")))
  );
});

test("who paid for an inspection is visible to administrators only", async () => {
  await assertSucceeds(getDoc(doc(dbFor("admin-1"), "inspectionPayments", "insp-open")));
  await assertFails(getDoc(doc(dbFor("buyer-1"), "inspectionPayments", "insp-open")));
  await assertFails(getDoc(doc(dbFor("agent-1"), "inspectionPayments", "insp-open")));
  await assertFails(updateDoc(doc(dbFor("admin-1"), "inspectionPayments", "insp-open"), { amountCents: 1 }));
});

test("contact numbers are visible to the assigned agent and administrators only", async () => {
  const contacts = (uid) => getDoc(doc(dbFor(uid), "inspectionContacts", "insp-open"));

  await assertSucceeds(contacts("agent-1"));
  await assertSucceeds(contacts("admin-1"));
  await assertFails(contacts("seller-1"));
  await assertFails(contacts("buyer-1"));
  await assertFails(contacts("outsider-1"));
  await assertFails(updateDoc(doc(dbFor("agent-1"), "inspectionContacts", "insp-open"), { sellerPhone: "x" }));
});

test("a seller cannot give their own listing an INSPECTED badge", async () => {
  const sellerDb = dbFor("seller-1");
  const fakeBadge = { status: "INSPECTED", agentId: "agent-1", inspectionId: "insp-done" };

  await assertFails(updateDoc(doc(sellerDb, "products", "product-1"), { inspection: fakeBadge }));
  await assertFails(updateDoc(doc(sellerDb, "products", "product-1"), { "inspection.status": "INSPECTED" }));
  await assertFails(
    setDoc(doc(sellerDb, "products", "product-new"), { sellerId: "seller-1", title: "Phone", inspection: fakeBadge })
  );
  // Ordinary edits are unaffected.
  await assertSucceeds(updateDoc(doc(sellerDb, "products", "product-1"), { title: "Edited", price: 10 }));
});

test("a seller cannot remove or alter a real badge either", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "products", "product-badged"), {
      sellerId: "seller-1",
      title: "Inspected phone",
      inspection: { status: "INSPECTED", agentId: "agent-1", inspectionId: "insp-done" },
    });
  });
  const sellerDb = dbFor("seller-1");

  await assertFails(updateDoc(doc(sellerDb, "products", "product-badged"), { inspection: { status: "INSPECTION_FAILED" } }));
  await assertFails(updateDoc(doc(sellerDb, "products", "product-badged"), { "inspection.agentId": "someone-else" }));
  // Editing the listing is allowed; the server withdraws the badge if the change is material.
  await assertSucceeds(updateDoc(doc(sellerDb, "products", "product-badged"), { title: "Inspected phone, now with case" }));
});

test("food ratings and reviews cannot be written from the client", async () => {
  const outsiderDb = dbFor("outsider-1");
  const sellerDb = dbFor("seller-1");

  // A signed-in user who is not the seller can no longer touch reviews or ratings.
  await assertFails(updateDoc(doc(outsiderDb, "foods", "food-1"), { rating: 5 }));
  await assertFails(
    updateDoc(doc(outsiderDb, "foods", "food-1"), {
      reviewList: [{ userId: "outsider-1", rating: 5, comment: "great" }],
      reviews: 2,
    })
  );

  // The seller cannot fake their own rating either.
  await assertFails(updateDoc(doc(sellerDb, "foods", "food-1"), { rating: 5 }));
  await assertFails(updateDoc(doc(sellerDb, "foods", "food-1"), { reviewList: [], reviews: 0 }));
});

test("food listings cannot start with pre-filled reviews", async () => {
  const sellerDb = dbFor("seller-1");

  await assertSucceeds(
    setDoc(doc(sellerDb, "foods", "food-new"), {
      sellerId: "seller-1",
      name: "New meal",
      rating: 0,
      reviews: 0,
      reviewList: [],
    })
  );
  // A new listing starts unrated, and cannot publish a phone number of its own.
  await assertFails(
    setDoc(doc(sellerDb, "foods", "food-five-star"), {
      sellerId: "seller-1",
      name: "Pre-rated",
      rating: 5,
      reviews: 0,
      reviewList: [],
    })
  );
  await assertFails(
    setDoc(doc(sellerDb, "foods", "food-with-phone"), {
      sellerId: "seller-1",
      name: "Phone",
      rating: 0,
      reviews: 0,
      reviewList: [],
      sellerPhone: "0812345678",
    })
  );
  await assertFails(
    setDoc(doc(sellerDb, "foods", "food-fake-reviews"), {
      sellerId: "seller-1",
      name: "Fake reviews",
      rating: 5,
      reviews: 20,
      reviewList: [{ userId: "x", rating: 5, comment: "great" }],
    })
  );
});

test("Food seller payment details are private to the seller", async () => {
  const sellerDb = dbFor("seller-1");
  const buyerDb = dbFor("buyer-1");
  const profile = doc(sellerDb, "foodSellerPaymentProfiles", "seller-1");
  await assertSucceeds(setDoc(profile, {
    sellerId: "seller-1",
    methods: { Pay2Cell: { enabled: true, number: "0812345678" } },
    updatedAt: 10,
  }));
  await assertSucceeds(getDoc(profile));
  await assertFails(getDoc(doc(buyerDb, "foodSellerPaymentProfiles", "seller-1")));
  await assertFails(getDocs(collection(buyerDb, "foodSellerPaymentProfiles")));
  await assertFails(setDoc(doc(buyerDb, "foodSellerPaymentProfiles", "seller-1"), {
    sellerId: "seller-1", methods: { Pay2Cell: { enabled: true, number: "fake" } },
  }));
  await assertFails(setDoc(doc(sellerDb, "foodSellerPaymentProfiles", "seller-2"), {
    sellerId: "seller-2", methods: {},
  }));
});

test("food orders are read-only for participants and written by Cloud Functions", async () => {
  const buyerDb = dbFor("buyer-1");
  const sellerDb = dbFor("seller-1");
  const order = doc(buyerDb, "foodOrders", "food-order-1");

  // Participants can read their order.
  await assertSucceeds(getDoc(order));
  await assertSucceeds(getDoc(doc(sellerDb, "foodOrders", "food-order-1")));
  await assertFails(getDoc(doc(dbFor("outsider-1"), "foodOrders", "food-order-1")));

  // Neither side can change status or price directly.
  await assertFails(updateDoc(order, { status: "Delivered" }));
  await assertFails(updateDoc(order, { totalPrice: 0 }));
  await assertFails(updateDoc(doc(sellerDb, "foodOrders", "food-order-1"), { status: "Accepted" }));
  await assertFails(deleteDoc(order));

  // A buyer cannot create an order with a price they chose.
  await assertFails(
    setDoc(doc(buyerDb, "foodOrders", "food-order-forged"), {
      buyerId: "buyer-1",
      sellerId: "seller-1",
      foodId: "food-1",
      totalPrice: 0,
      status: "Pending",
    })
  );
});

test("food order queries must be limited to the signed-in participant", async () => {
  const buyerDb = dbFor("buyer-1");

  // This is the query shape the app now uses.
  await assertSucceeds(
    getDocs(query(collection(buyerDb, "foodOrders"), where("buyerId", "==", "buyer-1")))
  );
  await assertSucceeds(
    getDocs(query(collection(dbFor("seller-1"), "foodOrders"), where("sellerId", "==", "seller-1")))
  );

  // The old unfiltered listener is denied, because rules do not filter results.
  await assertFails(getDocs(collection(buyerDb, "foodOrders")));
  await assertFails(
    getDocs(query(collection(buyerDb, "foodOrders"), where("buyerId", "==", "seller-1")))
  );
});

test("Looking For requests are readable by signed-in users and writable only by their owner", async () => {
  const buyerDb = dbFor("buyer-1");
  const sellerDb = dbFor("seller-1");
  const guestDb = testEnv.authenticatedContext("guest-1", {
    firebase: { sign_in_provider: "anonymous" },
  }).firestore();

  await assertSucceeds(getDoc(doc(buyerDb, "lookingForRequests", "request-1")));
  await assertSucceeds(getDoc(doc(sellerDb, "lookingForRequests", "request-1")));
  await assertFails(getDoc(doc(guestDb, "lookingForRequests", "request-1")));
  await assertFails(getDoc(doc(signedOutDb(), "lookingForRequests", "request-1")));

  // Requests are created only by the server callable, never by client writes.
  await assertFails(setDoc(doc(buyerDb, "lookingForRequests", "request-new"), {
    requesterId: "buyer-1",
    requesterName: "Buyer One",
    title: "Dining table",
    description: "A used dining table in good condition.",
    category: "Furniture",
    location: "Walvis Bay",
    university: null,
    maxPrice: 2500,
    status: "open",
    createdAt: 2,
    updatedAt: 2,
  }));
  await assertFails(setDoc(doc(sellerDb, "lookingForRequests", "forged-request"), {
    requesterId: "buyer-1",
    requesterName: "Buyer One",
    title: "Forged",
    description: "Not mine.",
    category: "Other",
    location: "Windhoek",
    university: null,
    maxPrice: null,
    status: "open",
    createdAt: 2,
    updatedAt: 2,
  }));
  await assertFails(setDoc(doc(buyerDb, "lookingForRequests", "fake-name"), {
    requesterId: "buyer-1",
    requesterName: "Someone Else",
    title: "Forged",
    description: "Not my name.",
    category: "Other",
    location: "Windhoek",
    university: null,
    maxPrice: null,
    status: "open",
    createdAt: 2,
    updatedAt: 2,
  }));

  await assertSucceeds(updateDoc(doc(buyerDb, "lookingForRequests", "request-1"), { status: "closed", updatedAt: 2 }));
  await assertFails(updateDoc(doc(sellerDb, "lookingForRequests", "request-1"), { status: "closed", updatedAt: 2 }));
  await assertSucceeds(deleteDoc(doc(buyerDb, "lookingForRequests", "request-1")));
  await assertFails(deleteDoc(doc(sellerDb, "lookingForRequests", "request-1")));
});

test("Looking For responses are visible only to the requester and responding seller", async () => {
  const buyerDb = dbFor("buyer-1");
  const sellerDb = dbFor("seller-1");
  const outsiderDb = dbFor("outsider-1");

  await assertSucceeds(getDoc(doc(buyerDb, "lookingForResponses", "response-1")));
  await assertSucceeds(getDoc(doc(sellerDb, "lookingForResponses", "response-1")));
  await assertFails(getDoc(doc(outsiderDb, "lookingForResponses", "response-1")));

  await assertSucceeds(getDocs(query(
    collection(buyerDb, "lookingForResponses"),
    where("requestId", "==", "request-1"),
    where("requesterId", "==", "buyer-1"),
    orderBy("createdAt", "desc")
  )));
  await assertSucceeds(getDocs(query(
    collection(sellerDb, "lookingForResponses"),
    where("requestId", "==", "request-1"),
    where("sellerId", "==", "seller-1"),
    orderBy("createdAt", "desc")
  )));
  await assertFails(getDocs(query(
    collection(outsiderDb, "lookingForResponses"),
    where("requestId", "==", "request-1")
  )));

  await assertFails(setDoc(doc(sellerDb, "lookingForResponses", "forged"), {
    requestId: "request-1",
    requesterId: "buyer-1",
    sellerId: "seller-1",
    message: "I have one.",
  }));
});

test("unlisted collections remain denied", async () => {
  await assertFails(getDoc(doc(dbFor("buyer-1"), "privateInternalData", "secret")));
});

test("food sellers cannot add public phone numbers to listings after creation", async () => {
  const sellerDb = dbFor("seller-1");
  await assertFails(updateDoc(doc(sellerDb, "foods", "food-1"), {
    sellerPhone: "+264811234567",
  }));
  await assertSucceeds(updateDoc(doc(sellerDb, "foods", "food-1"), {
    description: "Freshly prepared today",
  }));
});


test("suspended accounts cannot access registered-user data or actions", async () => {
  const suspendedDb = dbFor("suspended-1");
  await assertFails(getDoc(doc(suspendedDb, "users", "suspended-1")));
  await assertFails(getDoc(doc(suspendedDb, "transactions", "tx-1")));
  await assertFails(setDoc(doc(suspendedDb, "products", "blocked-listing"), {
    sellerId: "suspended-1", title: "Blocked", status: "active",
  }));
});

test("clients cannot change account moderation fields or listing moderation state", async () => {
  const buyerDb = dbFor("buyer-1");
  const sellerDb = dbFor("seller-1");
  await assertFails(updateDoc(doc(buyerDb, "users", "buyer-1"), { accountStatus: "suspended" }));
  await assertFails(updateDoc(doc(sellerDb, "products", "product-1"), { moderationStatus: "visible" }));
  await assertFails(updateDoc(doc(sellerDb, "foods", "food-1"), { moderationStatus: "visible" }));
});

test("moderation logs are readable only by admins and never writable by clients", async () => {
  await assertSucceeds(getDoc(doc(dbFor("admin-1"), "adminModerationLogs", "log-1")));
  await assertFails(getDoc(doc(dbFor("buyer-1"), "adminModerationLogs", "log-1")));
  await assertFails(setDoc(doc(dbFor("admin-1"), "adminModerationLogs", "forged"), { action: "fake" }));
  await assertFails(setDoc(doc(dbFor("buyer-1"), "adminModerationLogs", "forged-user"), { action: "fake" }));
});
