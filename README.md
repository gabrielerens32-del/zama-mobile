# Zama

Zama is a Namibia-wide buy-and-sell marketplace for everyday buyers and sellers. The mobile application is built with Expo / React Native, Firebase Authentication, Cloud Firestore, Cloud Storage and Cloud Functions.

## Current application areas

- **Marketplace:** browse listings, search, category selection, town/university/price filters, product details, offers and transaction records.
- **Selling:** publish products with images/video, manage My Listings, edit details, mark items sold and remove listings.
- **Looking For:** buyers can publish wanted-item requests; sellers respond with a message and an active listing they own, and the requester is notified with a link to view the item.
- **Food:** food listings, server-controlled orders and stock updates, order chat and reviews.
- **Transactions:** cash/EFT records, server-controlled escrow state, QR/PIN handover for EFT only, and QR-free cash completion.
- **Seller wallet:** server-maintained ledger, commission receivables, debt offsets and admin-recorded payouts.
- **Zama Agents:** admin-managed agents, town assignments, inspection reports and the INSPECTED listing badge.
- **Administration:** operations dashboard, user/listing/report review, EFT review, wallet payouts, agent management and inspection management. User/listing/report screens are currently read-only; moderation actions are not yet exposed in the app.

The app currently supports temporary Firebase guest browsing. Guest sessions can browse public marketplace content; protected writes and transaction actions require a registered account.

## Technology

- Expo SDK 57 / React Native
- TypeScript
- Expo Router
- Firebase Authentication
- Cloud Firestore and Firestore Security Rules
- Firebase Storage and Storage Rules
- Firebase Cloud Functions (Node.js 24)
- EAS Build

## Local development

Use Node.js 24.12.0 or later and npm. The app and Cloud Functions are verified against Node 24.

```bash
npm ci
npx expo start
```

For Android preview builds:

```bash
npm install -g eas-cli
eas build --platform android --profile preview
```

The EAS CLI version must satisfy the minimum version in `eas.json`.

For a production Android App Bundle:

```bash
eas build --platform android --profile production
```

## Cloud Functions

```bash
cd functions
npm ci
npm test
```

The Functions test command compiles TypeScript and runs the Node test suite.

## Firestore rules tests

From the repository root:

```bash
npm run test:rules
```

This starts the Firestore emulator and runs the security-rule tests. The tests use a demo project ID and do not deploy rules to the live Firebase project.

## Firebase deployment

The repository is configured for the existing Firebase project in `.firebaserc`. Review the target project and the pending changes before deploying.

```bash
firebase deploy --only firestore:rules,firestore:indexes
firebase deploy --only functions
```

Do not deploy Functions or rules to the live project until the release candidate has passed CI and the production change has been reviewed.

## Payment and delivery status

Current payment handling is manual cash, with manual EFT intended but temporarily disabled until verified Zama bank details and a payment-proof WhatsApp number are configured. A payment gateway, automated split payouts and a live courier-provider integration are not included in this release candidate. Do not advertise card payments or automated delivery until those integrations are completed and verified.

For ordinary marketplace items, the seller enters the amount they want to receive. Zama adds 15% to that amount for the buyer (for example, N$100 seller price + N$15 commission = N$115 buyer total); the seller's sale value remains N$100. Food commission remains 0%. For cash deals, the buyer pays the buyer total directly to the seller; Zama records its 15% commission as a seller receivable. Cash deals complete without QR/PIN. For held EFT transactions, release requires the Buyer's explicit QR/PIN authorisation; funds must not be released merely because time has passed.

## Legal and launch checklist

The in-app Terms, Privacy Policy, Seller Declaration, Prohibited Items Policy, Refund & Dispute Policy and Community Guidelines are drafts for the Zama service. They require final business details and review by a qualified Namibian lawyer before public launch.

Before store submission, complete the real support and banking details, public privacy-policy and account-deletion URLs, Google Play declarations, EAS production build, physical-device testing and production monitoring.

See [ZAMA-ROADMAP-v3.md](./ZAMA-ROADMAP-v3.md) for the detailed roadmap and launch audit.
