import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { getBytes, ref, uploadBytes } from "firebase/storage";

const PROJECT_ID = "demo-zama-rules-test";
let testEnv;
const imageBytes = new Uint8Array([137, 80, 78, 71]);

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    storage: {
      rules: readFileSync(new URL("../storage.rules", import.meta.url), "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearStorage();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await uploadBytes(
      ref(context.storage(), "product-images/seller-1/public.png"),
      imageBytes,
      { contentType: "image/png" }
    );
  });
});

after(async () => {
  await testEnv.cleanup();
});

test("anonymous guests can read public listing images", async () => {
  const guestStorage = testEnv.authenticatedContext("guest-1", {
    firebase: { sign_in_provider: "anonymous" },
  }).storage();

  const bytes = await assertSucceeds(
    getBytes(ref(guestStorage, "product-images/seller-1/public.png"))
  );
  assert.equal(bytes.length, imageBytes.length);
});

test("anonymous guests cannot upload profile, product, food or video media", async () => {
  const guestStorage = testEnv.authenticatedContext("guest-1", {
    firebase: { sign_in_provider: "anonymous" },
  }).storage();

  for (const path of [
    "profile-images/guest-1/photo.png",
    "product-images/guest-1/item.png",
    "food-images/guest-1/meal.png",
    "product-videos/guest-1/item.mp4",
  ]) {
    await assertFails(
      uploadBytes(ref(guestStorage, path), imageBytes, {
        contentType: path.endsWith(".mp4") ? "video/mp4" : "image/png",
      })
    );
  }
});

test("registered users can upload media only into their own folders", async () => {
  const sellerStorage = testEnv.authenticatedContext("seller-1").storage();

  await assertSucceeds(
    uploadBytes(
      ref(sellerStorage, "product-images/seller-1/item.png"),
      imageBytes,
      { contentType: "image/png" }
    )
  );

  await assertFails(
    uploadBytes(
      ref(sellerStorage, "product-images/another-user/item.png"),
      imageBytes,
      { contentType: "image/png" }
    )
  );
});
