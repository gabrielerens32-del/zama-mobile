#!/usr/bin/env node
/**
 * Safely backfills moderationStatus on legacy marketplace listings.
 *
 * Dry-run (default):
 *   npm run audit:listing-moderation -- --project zama-efd10
 *
 * Apply (requires a second explicit project confirmation):
 *   npm run audit:listing-moderation -- --project zama-efd10 --apply --confirm-project zama-efd10
 *
 * Uses Application Default Credentials. This script is deliberately not
 * imported by deployed Functions and never runs automatically.
 */
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldPath, getFirestore } from "firebase-admin/firestore";

const EXPECTED_PROJECT = "zama-efd10";
const PAGE_SIZE = 400;
const args = process.argv.slice(2);

function option(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

const projectId = option("--project");
const apply = args.includes("--apply");
const confirmation = option("--confirm-project");

if (!projectId) {
  console.error("Required: --project zama-efd10");
  process.exit(2);
}
if (projectId !== EXPECTED_PROJECT) {
  console.error(`Refusing unexpected project "${projectId}". Expected "${EXPECTED_PROJECT}".`);
  process.exit(2);
}
if (apply && confirmation !== EXPECTED_PROJECT) {
  console.error("Apply mode requires --confirm-project zama-efd10 as a second confirmation.");
  process.exit(2);
}
if (!apply && confirmation) {
  console.error("--confirm-project is only valid together with --apply.");
  process.exit(2);
}

const app = initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore(app);

async function processCollection(name) {
  let cursor;
  let scanned = 0;
  let missing = 0;
  let hidden = 0;
  let visible = 0;
  let other = 0;
  let updated = 0;

  while (true) {
    let pageQuery = db.collection(name).orderBy(FieldPath.documentId()).limit(PAGE_SIZE);
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const page = await pageQuery.get();
    if (page.empty) break;

    const batch = db.batch();
    let pageUpdates = 0;
    for (const doc of page.docs) {
      scanned += 1;
      const data = doc.data();
      if (!Object.prototype.hasOwnProperty.call(data, "moderationStatus")) {
        missing += 1;
        if (apply) {
          batch.update(doc.ref, { moderationStatus: "visible" });
          pageUpdates += 1;
        }
      } else if (data.moderationStatus === "hidden") {
        hidden += 1;
      } else if (data.moderationStatus === "visible") {
        visible += 1;
      } else {
        other += 1;
      }
    }

    if (apply && pageUpdates > 0) {
      await batch.commit();
      updated += pageUpdates;
    }
    cursor = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }

  return { collection: name, scanned, missing, hidden, visible, other, updated };
}

try {
  console.log(`Project: ${projectId}`);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN — no writes"}`);
  const results = [];
  for (const name of ["products", "foods"]) results.push(await processCollection(name));
  for (const result of results) console.log(JSON.stringify(result));
  const totals = results.reduce((sum, item) => ({
    scanned: sum.scanned + item.scanned,
    missing: sum.missing + item.missing,
    hidden: sum.hidden + item.hidden,
    visible: sum.visible + item.visible,
    other: sum.other + item.other,
    updated: sum.updated + item.updated,
  }), { scanned: 0, missing: 0, hidden: 0, visible: 0, other: 0, updated: 0 });
  console.log("TOTAL " + JSON.stringify(totals));
  if (totals.other > 0) {
    console.warn("Review records with unexpected moderationStatus values before tightening Firestore rules.");
  }
  if (!apply) {
    console.log("Dry run complete. No documents were changed.");
  } else {
    console.log("Backfill complete. Verify the counts and run a fresh audit before deploying stricter rules.");
  }
} catch (error) {
  console.error("Listing moderation backfill failed:", error);
  process.exitCode = 1;
} finally {
  await app.delete();
}
