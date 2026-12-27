# ZAMA — Roadmap v3

Legend:
- ✅ Done and confirmed working (you tested it)
- 📦 Code delivered in chat — confirm you pasted it and deployed it
- ⛔ Broken, fake, or unsafe — found in the audit
- 🔲 Not started
- 👤 Only you can do this (outside the code)

> **Status note (24 December 2026):** The original checklist below records the earlier audit. The "Launch audit update" at the bottom is the current status for this branch and takes precedence wherever the two sections differ.

---

## 0. Urgent — fix before anything else

- ⛔ **Cloud Functions runtime Node.js 20 is decommissioned (2026-10-30).** Google no longer allows creating or updating functions on it, so the next `firebase deploy --only functions` will fail until you upgrade. Fix: in `functions/package.json` change `"engines": { "node": "20" }` to `"node": "24"` (supported until 2028-10-31; use `"22"` if the deploy rejects 24). Then install the same Node version in WSL (`nvm install 24` or `22`), reinstall functions dependencies, rebuild, deploy. Functions already deployed keep running for now, but every pending change below depends on being able to deploy.
- ⛔ **Food ordering is broken under the Firestore rules** (found in audit):
  - Placing an order makes the *buyer's phone* reduce the seller's stock, which the rules correctly block.
  - The food orders list and order chat load every order in the database, which the rules reject, so the lists stay empty.
  - The fix is designed (server-side stock and totals, scoped order lists, real names, working photo upload) and is the next thing to deliver.
- ⛔ **Food flow uses a fake phone number (`0812345678`) and the names "Buyer"/"Seller"** for everyone. The Call button dials that number.
- ⛔ **Food photos never upload** (local device paths are saved, same bug already fixed for products and profiles). The Storage rules also have no `food-images` path yet.

---

## 1. Auth & accounts

- ✅ Phone number + OTP login with real SMS through Twilio; new users land on Complete Profile
- ✅ Cloud Functions deploy pipeline working (WSL2)
- 📦 Login stays after closing the app (AsyncStorage)
- 📦 Account deletion (in-app button + `deleteAccount` function)
- 📦 Admin flag (`isAdmin`) that only the Firebase Console can set
- 📦 **Phone numbers removed from public documents** (user profiles, product listings); a function fills each transaction's phone numbers from Firebase Auth. Needs: paste files, deploy rules + functions, then delete leftover `phoneNumber` fields on `users` docs and `sellerPhone` fields on `products` docs in the Console
- 🔲 Rate limiting beyond OTP, and App Check (needs a real signed build, see section 8)

## 2. Screens (real data, no fake content)

- ✅ Splash, Login, Register
- 📦 Home Feed, Product Details (Buy Now, Negotiate, Report), Sell Product, Transaction Detail (Cash / EFT with WhatsApp proof), Transactions list, Profile (edit, legal links, delete account), Notifications, Legal document viewer, Admin EFT review, QR scanner
- 📦 Sell screen: official Seller Declaration wording, links to the full agreement and Prohibited Items Policy, real seller name
- ⛔ Files that did not exist or sat in the wrong folder when we checked (now fixed if you ran the file check): `constants/paymentDetails.ts`, `app/legal/[doc].tsx`, `app/notifications.tsx`, `app/admin/eft-review.tsx`. Keep running the file check after pasting new files.
- ⛔ **Seller Wallet is fake**: balance, debt and sales live only in memory and reset on every restart, and are wired only to the old food flow. Needs a full rebuild with the payout system.
- ⛔ **Admin EFT review has no entry point** anywhere in the app
- ⛔ **"My Listings" does not exist**: sellers cannot view, edit, mark sold, or delete their own listings
- ⚠️ Home Feed has no Sell entry point (only Dashboard does)
- ⚠️ Cash deals show `escrowStatus: held` even though Zama holds no cash (cosmetic but misleading)
- ⚠️ `app/modal.tsx` is unused Expo template code
- 🔲 Food screens not yet restyled to the Zama brand

## 3. Security & data

- ✅ OTP hashing, expiry, attempt limit, resend cooldown, daily cap per number
- 📦 Firestore rules (users, products, foods, orders, chat, transactions, notifications, reports, admin checks)
- 📦 Storage rules for profile and product images/videos (needs `food-images` added, see section 0)
- 📦 Chat scoped per order with participant checks
- 🔲 Content moderation for uploaded photos
- 🔲 Automatic Firestore backups
- 🔲 Separate staging Firebase project (everything so far runs on the one real project)
- 🔲 Crash and error monitoring (for example Sentry)

## 4. Money

- 📦 Cash and EFT flows: buyer pays Zama's bank account, sends proof via WhatsApp, admin confirms, deal proceeds
- ⛔ **No commission or payout logic exists.** Nothing pays the seller after a completed deal and nothing deducts Zama's share.
- 🔲 Seller payout screen for admin (mark a completed deal paid out, record amount sent minus commission)
- 🔲 Decision needed: how commission is collected on **cash** deals (Zama never holds that money)
- 🔲 Refund handling, receipts, simple reconciliation against the bank statement
- 👤 Real bank details and WhatsApp number in `constants/paymentDetails.ts` (still `TODO`)
- 👤 Choose commission percentage
- 👤 Payment gateway application (in progress)

## 5. Delivery

- 👤 NamPost (long distance) and Yango (local): conversations in progress
- 🔲 Real delivery option in the app once either gives you an API or a manual process. Until then the app honestly shows Delivery as coming soon and Pickup as the only working option.

## 6. Notifications

- 📦 In-app notification feed driven by a Cloud Function (works without push)
- 🔲 Real push notifications (needs the EAS build, section 8)

## 7. Legal & business

- 📦 Seller Declaration, Prohibited Items, Terms & Conditions, Privacy Policy now have real text in `constants/legal.ts` (confirm Terms and Privacy no longer show "being finalized")
- ⛔ Still contain `TODO` values: effective date, support/legal email, privacy email, business address, account-deletion page URL
- ⛔ Terms and Seller Declaration refer to a **Refund & Dispute Policy** and **Community Guidelines** that are not written yet
- 👤 Lawyer review of all legal documents, especially escrow and payment sections
- 👤 Verify the Electronic Transactions Act, 2019 reference in Terms section 30
- 👤 Register the business (BIPA) and open a business bank account in Zama's name
- 🔲 A public web page for account-deletion requests (Google Play requires it outside the app)
- 🔲 Public URL for the Privacy Policy (both stores require a link)

## 8. Store launch

- 🔲 EAS development build, then production build (Expo Go cannot be submitted)
- 🔲 Square icon-only logo for the app icon (still missing)
- 👤 Google Play developer account ($25 one-time), Apple developer account ($99/year), Expo account
- 🔲 Store listing: screenshots, description, age rating, data-safety form

## 9. Later

- 🔲 Maps and real distances (currently city names only)
- 🔲 Admin dashboard beyond EFT review (reports, users, listings)
- 🔲 Local language translations
- 🔲 Dark mode, Help & Support, push settings (shown as "Coming soon" in Profile)
- 🔲 Domain name and business email

---

## Suggested order

1. Upgrade the functions runtime to Node 24 (or 22) and confirm you can deploy
2. Deploy the pending batch: privacy fix (rules, functions, files) and clean up old phone fields
3. Food ordering fix
4. Commission and payout system (replaces the fake Seller Wallet)
5. My Listings and the Admin entry point
6. Fill every `TODO` value and finish the missing legal documents, then lawyer review
7. EAS build, App Check, push notifications
8. Store submission

---

## Launch audit update — 24 December 2026

This section records the current implementation on `fix/food-and-cash-hardening`. "Implemented" means present in the branch; it is not a claim that a production deployment or physical-device test has completed.

### Implemented in the current branch

- ✅ Temporary anonymous browsing with registered-account guards.
- ✅ Server-side food ordering, stock and total calculations, scoped buyer/seller order listeners, real account phone lookup, and Storage uploads for food photos.
- ✅ Server-written food chat scoped to the order and participant.
- ✅ Server-side seller wallet ledger, commission receivables, debt offsets, admin payout recording, and buyer-authorised escrow release.
- ✅ Cash deals are not represented as Zama-held escrow; cash commission is recorded as a receivable.
- ✅ Admin entry points for EFT review/refunds, wallet payouts, inspections, and agent management.
- ✅ Admin operations dashboard with counts for users, active product/food listings, open reports, pending EFT reviews, open inspections and pending payouts; read-only directories for users, product/food listings and reports. Server-side moderation actions (suspend user, remove listing, resolve report) remain unimplemented.
- ✅ Zama Agents: admin-added, ID-verified, town-assigned, suspendable; devices and furniture inspections; N$50 inspection fee; findings-only report; buyer can decline without removing the badge; material listing changes invalidate the inspection.
- ✅ Account deletion removes the user's product/food listings, Looking For posts and responses, notifications, push tokens, inspection contact records, meetup secrets, and profile/product/food media. It blocks deletion while transactions, food orders, inspections or wallet balances/debt are unresolved; it anonymises contact fields in retained transaction/order records and deactivates/scrubs an agent profile. Retained report/audit data still needs a final privacy review.
- ✅ Seller listing management: My Listings, edit, mark sold, view, and delete. Listings reserved by an active transaction cannot be changed.
- ✅ Looking For: registered buyers can post requests; sellers can respond once per request with a message and an active listing they own; responses are server-written, contact details are blocked, and the requester receives an in-app/push notification with a link to the offered listing.
- ✅ Marketplace filters for town, optional university, and minimum/maximum price. University is optional and does not restrict marketplace access.
- ✅ Optional university field on product listings.
- ✅ Expo owner, existing Android package and EAS project ID are declared in `app.json`; Android development/preview/production profiles in `eas.json` pin Node 24.12.0. Cloud Functions also target Node 24.

### Still required before a public launch

- 👤 Replace every payment/support/legal placeholder with the real Zama business details: bank account, WhatsApp/support number, support/legal email, privacy email, registered business address, effective/updated dates, and public account-deletion URL.
- 👤 Have a qualified Namibian lawyer review the Terms, Privacy Policy, Seller Declaration, escrow, refunds, commission and inspection wording. `LEGAL_REVIEW_COMPLETED` must remain false until this has genuinely happened.
- 🔲 Confirm and publish the Refund & Dispute Policy and Community Guidelines referenced by the legal documents.
- 🔲 Complete privacy handling for retained transaction/order records and reviews when an account is deleted.
- 🔲 Add Firebase App Check, abuse/rate controls beyond OTP, automated Firestore backups, a staging Firebase project, and crash/error monitoring.
- 🔲 Payment gateway is not integrated. Current payment handling is manual EFT/cash; do not advertise online card payments or automated split payouts.
- 🔲 Delivery-provider integration is not live. Keep pickup/manual coordination as the available process until a provider integration or verified manual workflow is agreed.
- 🔲 Run the EAS preview APK and production Android App Bundle using the existing Expo project, install and test the preview on a physical Android device, and verify push notifications.
- 🔲 Complete Google Play developer account, store listing, screenshots, data-safety declaration, age rating, privacy URL and account-deletion URL before store submission.
- 🔲 Run the full CI checks after dependency refresh and fix any failures before merging this branch into `main`.

### Release rule

Do not mark Zama launched merely because the JavaScript bundle or APK builds. Launch requires verified buyer/seller journeys, server-side transaction rules, admin operations, legal/business details, and a tested production build. Do not release escrow automatically on a timer; buyer authorisation remains required.


---

## 27 December 2026 — implementation follow-up

- ✅ Food sales are commission-free (0%). The server ledger no longer accepts a caller-supplied food commission and always records zero food commission/debt. A regression test supplies a fake non-zero commission and verifies it is ignored.
- ✅ Seller Wallet wording now states the correct policy: ordinary marketplace cash sales carry 15%; food orders carry 0%. Legacy food commission ledger rows are labelled as legacy rather than presenting 5% as the current rule.
- ✅ The Storage guest-read test now checks `ArrayBuffer.byteLength`; the previous assertion used `length` and failed despite the Storage rule allowing the read.
- ✅ Payment placeholder safeguards: blank bank/WhatsApp values are no longer displayed as fake account details; EFT is disabled in the transaction screen until real bank details and a valid proof-submission WhatsApp number are configured. Inspection payment instructions warn buyers not to transfer money until verified details are supplied. The unused hosted PayToday helper fails clearly while its backend URL is still a placeholder.
- 🔄 GitHub Actions passed the Functions build/tests, production dependency audit, app type-check, Android export, Firestore/Storage rules suite and app dependency audit on the Storage assertion fix. Newer UI/payment commits have their own workflow runs; confirm the latest run before release.
- 👤 Still required: provide and verify Zama's actual bank account and WhatsApp proof number. No payment gateway, Firebase production deployment, or live data mutation has been performed.
