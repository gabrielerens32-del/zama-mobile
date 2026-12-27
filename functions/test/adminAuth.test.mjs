import assert from "node:assert/strict";
import { test } from "node:test";
import { assertActiveUser, isAdminUser } from "../lib/adminAuth.js";

function fakeDb(profile) {
  return {
    collection(name) {
      assert.equal(name, "users");
      return {
        doc(uid) {
          assert.equal(uid, "user-1");
          return {
            async get() {
              return profile === null
                ? { exists: false, data: () => undefined }
                : { exists: true, data: () => profile };
            },
          };
        },
      };
    },
  };
}

test("active users may continue using callable actions", async () => {
  await assert.doesNotReject(assertActiveUser(fakeDb({ accountStatus: "active" }), "user-1"));
});

test("legacy profiles without a moderation status remain active", async () => {
  await assert.doesNotReject(assertActiveUser(fakeDb({ fullName: "Legacy user" }), "user-1"));
});

test("suspended users are rejected by callable actions", async () => {
  await assert.rejects(
    assertActiveUser(fakeDb({ accountStatus: "suspended" }), "user-1"),
    (error) => error.code === "permission-denied"
  );
});

test("moderation sync failures fail closed", async () => {
  await assert.rejects(
    assertActiveUser(fakeDb({ accountStatus: "moderation_sync_error" }), "user-1"),
    (error) => error.code === "permission-denied"
  );
});

test("active administrators pass the server admin check", async () => {
  assert.equal(await isAdminUser(fakeDb({ isAdmin: true, accountStatus: "active" }), "user-1"), true);
});

test("suspended administrators fail the server admin check", async () => {
  assert.equal(await isAdminUser(fakeDb({ isAdmin: true, accountStatus: "suspended" }), "user-1"), false);
});

test("legacy administrators without a status remain valid", async () => {
  assert.equal(await isAdminUser(fakeDb({ isAdmin: true }), "user-1"), true);
});
