# Zama: agreed decisions, where they are enforced, and what is left to set up

## Decisions and where the code enforces them

| Decision | Enforced in |
| --- | --- |
| Marketplace commission 15% is added on top of seller price (buyer pays seller price + fee; seller retains full seller price); food 0% | `functions/src/transactionWorkflow.ts`, `functions/src/walletLedger.ts` |
| Agent share is 30% of Zama's marketplace commission | `functions/src/inspections.ts` (`AGENT_COMMISSION_SHARE`) |
| Cash completes without QR/PIN; Zama records commission receivable. EFT still uses buyer-authorised QR/PIN handover | `completeCashSale` and `completeMeetup` in `transactionWorkflow.ts` |
| Agent commission stays pending until Zama has collected the commission; Zama never advances uncollected money | `functions/src/commissions.ts` (receivables, oldest first), `walletAdmin.ts` |
| Seller's money is never released without the buyer's authorisation; no timer releases anything | `walletAdmin.ts` (`releaseAuthorisation`), tests in `functions/test/wallet.test.mjs` |
| Inspection: optional, N$50, agent paid N$50 regardless of condition | `functions/src/inspections.ts` |
| Admin approves the report before the INSPECTED badge; no pass/fail | `reviewReport` in `inspections.ts` |
| Fee refunded if the seller removes the item first; completed fees are not refundable | `cancelOpenInspectionsForProduct` and the product triggers in `functions/src/index.ts` |
| Inspection validity (price ok; title, description, category, photos end it) | `materialSnapshot` in `inspections.ts` |
| Payment gateway later; cash is available and manual EFT remains disabled until verified bank/WhatsApp details are configured | `functions/src/payments.ts`, `constants/paymentDetails.ts`, `app/transaction/[id].tsx` |
| In-app notifications plus push groundwork | `functions/src/notifications.ts`, `lib/pushNotifications.ts` |
| Terms: marketplace role, seller duties, no automatic release, fees, inspections, agents | `constants/legal.ts`, guarded by `functions/test/legal.test.mjs` |

Run everything with `cd functions && npm test`.

## Before launch (things only the owner can do)

- Configure and verify Zama's real bank account details and payment-proof WhatsApp number. EFT is intentionally disabled in the app while these values are empty; do not enter placeholder details.

1. **Legal review.** Have a qualified lawyer review `constants/legal.ts`. Fill in every `TODO: insert` (contact email, address, dates). Only then set `LEGAL_REVIEW_COMPLETED = true`. Until then every legal screen shows a "not yet reviewed" notice and a test stops the flag being flipped early.
2. **Accent colour.** The identity is black and white. When an accent is chosen, set `accent` in `constants/brand.ts`; use `Brand.color.accent` for highlights.
3. **Rules tests.** Run `npm run test:rules` (needs the Firebase emulator). They were written but not run in the build environment.
4. **Push notifications.** Run `eas init` to get an EAS project id (Expo cannot issue push tokens without it). Add Android FCM credentials and an Apple push key in your EAS project. Push is skipped quietly until then; in-app notifications work regardless.
5. **Native rebuild.** The icons, splash, camera, photo and notification permissions are native settings. A new build is needed; Expo Go will not show all of them.
6. **Test on real phones.** Especially: the QR scan between two phones, the agent's on-site inspection, and the splash and icon on iOS and Android.

## Deploying

Deploy together: Cloud Functions, `firestore.rules`, `storage.rules` and `firestore.indexes.json`.
The indexes file lists every composite index the app uses. If the Firebase CLI offers to delete indexes that are not in the file, check them first.

Storage rules for inspection photos read Firestore documents. Firebase may ask you to grant that access the first time you deploy.
