// Guards the legal text against contradicting Zama's agreed decisions.
// These tests check what the documents SAY. They are not legal review.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../../constants/legal.ts", import.meta.url), "utf8");

// The Terms & Conditions body, as shown in the app.
const terms = source.slice(source.indexOf("const TERMS = `"), source.indexOf("const PRIVACY = `"));
// What a user can read: drop developer comment lines and the review notice itself,
// which honestly says the documents have NOT been reviewed.
const all = source
  .replace(/^\s*\/\/.*$/gm, "")
  .replace(/export const LEGAL_REVIEW_[A-Z_]+ =[\s\S]*?;\n/g, "");

test("payment is never released because time has passed", () => {
  assert.ok(!/expiry of an applicable dispute period/i.test(source), "a dispute period must not complete a transaction");
  assert.ok(!/(automatically|auto)[- ]?(release|released|complete|completed)/i.test(terms.replace(/ever causes a payment to be released automatically/g, "")), "no automatic release wording");
  assert.match(terms, /No period of time, including any dispute or waiting period, ever causes a payment to be released automatically/);
  assert.match(terms, /A Transaction is never completed, and the Seller is never paid, merely because time has passed/);
});

test("the Seller is only paid with the Buyer's explicit authorisation", () => {
  assert.match(terms, /Zama does not release the Seller's money without the Buyer's explicit authorisation/);
  assert.match(terms, /Buyer authorises the release by giving the Seller their meetup QR code or PIN/);
  assert.match(terms, /Buyers should inspect the Product before doing so/);
});

test("the agreed commissions and inspection terms are stated", () => {
  assert.match(terms, /\*\*15%\*\* of the sale price on ordinary marketplace sales/);
  assert.match(terms, /\*\*5%\*\* of the sale price on food sales/);
  assert.match(terms, /\*\*N\$50\*\*/);
  assert.match(terms, /30% of Zama's marketplace commission/);
  assert.match(terms, /Agent commission is paid only once Zama has collected the relevant commission/);
  assert.match(terms, /Inspections are optional/);
  assert.match(terms, /There is no pass or fail result, and an inspection is not a guarantee/);
  assert.match(terms, /fee for a completed inspection is non-refundable/);
  assert.match(terms, /before the inspection has taken place, the Buyer receives a full refund of the N\$50/);
  assert.match(terms, /A new or relisted item needs a new inspection/);
});

test("Zama's role as a marketplace intermediary and the sellers' responsibilities are explained", () => {
  assert.match(terms, /Zama acts only as a marketplace intermediary/);
  assert.match(terms, /not the manufacturer, owner, importer, distributor or physical seller/);
  assert.match(terms, /The Seller is responsible for the product being offered/);
  assert.match(terms, /Zama does not guarantee the quality of any Product/);
  assert.match(terms, /Cash[\s\S]{0,400}must still be recorded in Zama/);
});

test("all policies referenced by the Terms are available in the app", () => {
  assert.match(source, /"refund-dispute":\s*\{/);
  assert.match(source, /"community-guidelines":\s*\{/);
  assert.match(source, /const REFUND_DISPUTE_POLICY =/);
  assert.match(source, /const COMMUNITY_GUIDELINES =/);
  assert.match(source, /No waiting period, expiry or passage of time automatically releases funds/);
  assert.match(source, /Zama does not receive or hold the cash/);
  assert.match(source, /fee for an inspection that has been completed is non-refundable/);
  assert.match(source, /Do not publish personal phone numbers, email addresses/);

  const profile = readFileSync(new URL("../../app/(tabs)/profile.tsx", import.meta.url), "utf8");
  assert.match(profile, /\/legal\/refund-dispute/);
  assert.match(profile, /\/legal\/community-guidelines/);
});

test("the documents never claim legal approval or compliance", () => {
  const claims = [
    /legally (approved|compliant|reviewed|certified)/i,
    /(approved|reviewed|certified|endorsed) by (a |our |an )?(lawyer|attorney|legal|law firm|solicitor)/i,
    /fully compliant/i,
    /guaranteed (to be )?compliant/i,
    /complies with all (applicable )?(laws|regulations)/i,
    /legal(ly)? (vetted|verified|cleared)/i,
  ];
  for (const claim of claims) assert.ok(!claim.test(all), `must not claim legal approval: ${claim}`);
});

test("the legal-review flag stays false while placeholders remain, and a notice is shown", () => {
  const completed = /export const LEGAL_REVIEW_COMPLETED = (true|false);/.exec(source)?.[1];
  assert.ok(completed, "LEGAL_REVIEW_COMPLETED must exist");
  const placeholders = source.match(/TODO: insert/g) ?? [];
  if (placeholders.length > 0) {
    assert.equal(completed, "false", "legal review cannot be marked complete while contact details, address and dates are still placeholders");
  }
  assert.match(source, /LEGAL_REVIEW_NOTICE =\s*\n?\s*"This document is awaiting professional legal review/);

  const screen = readFileSync(new URL("../../app/legal/[doc].tsx", import.meta.url), "utf8");
  assert.match(screen, /!LEGAL_REVIEW_COMPLETED/);
});
