// Payment providers.
//
// Today every payment is handled by hand: the buyer pays Zama by EFT, an admin
// checks the bank statement and confirms it, and payouts are made by EFT and
// then recorded. Cash is settled between the buyer and seller in person.
//
// A payment gateway is planned for after launch. This file is where it plugs
// in, so nothing else has to change shape when it does. A gateway provider
// would:
//   - give the buyer a way to pay (a hosted checkout, a card form, an instant EFT),
//   - confirm the payment itself, by a signed webhook, instead of an admin,
//   - pay sellers out automatically.
// It must still go through the same ledger (walletLedger.ts / commissions.ts),
// so commissions, agent shares and refunds behave identically whichever
// provider took the money.

export type PaymentMethod = "cash" | "eft";

export type PaymentProvider = {
  id: string;
  method: PaymentMethod;
  // How a payment becomes "paid": a person checks it, or the provider tells us.
  confirmation: "manual" | "webhook";
  // Whether Zama holds the buyer's money until the buyer authorises its release.
  heldByZama: boolean;
  // How sellers and agents are paid.
  payout: "manual" | "automatic";
};

export const manualEft: PaymentProvider = {
  id: "manual_eft",
  method: "eft",
  confirmation: "manual",
  heldByZama: true,
  payout: "manual",
};

// Cash never passes through Zama: it is recorded, and Zama collects its
// commission from the seller afterwards.
export const directCash: PaymentProvider = {
  id: "direct_cash",
  method: "cash",
  confirmation: "manual",
  heldByZama: false,
  payout: "manual",
};

const PROVIDERS: Record<PaymentMethod, PaymentProvider> = {
  eft: manualEft,
  cash: directCash,
};

// When a gateway is added, choose it here (for example by a feature flag or per
// payment method) and give it a new id.
export function providerFor(method: unknown): PaymentProvider {
  return method === "cash" ? PROVIDERS.cash : PROVIDERS.eft;
}

// The reference a person quotes on a bank transfer so Zama can match it. It is
// built from the record's id so it can never collide with another payment's.
export function paymentReference(kind: "inspection" | "commission", id: string): string {
  const suffix = id.slice(-6).toUpperCase();
  return kind === "inspection" ? `ZAMA-INSP-${suffix}` : `ZAMA-DEBT-${suffix}`;
}
