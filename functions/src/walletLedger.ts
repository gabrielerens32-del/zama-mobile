import {
  FieldValue,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

// Zama's commission on an ordinary marketplace sale.
export const COMMISSION_RATE = 0.15;

// Food listings and orders are commission-free.
export const FOOD_COMMISSION_RATE = 0;

// All money is held as whole cents (integers), so rounding can never drift.
export type WalletState = {
  balanceCents: number; // available to pay out to the seller
  pendingCents: number; // earned from online payments, waiting for admin release
  debtCents: number; // commission the seller owes Zama (cash sales)
  totalSalesCents: number;
};

export type LedgerEntry = {
  id: string;
  type: string;
  sellerId: string;
  transactionId?: string;
  inspectionId?: string;
  balanceDeltaCents: number;
  pendingDeltaCents: number;
  debtDeltaCents: number;
  totalSalesDeltaCents: number;
  grossCents?: number;
  commissionCents?: number;
  reference?: string;
  createdBy: string;
};

export const EMPTY_WALLET: WalletState = {
  balanceCents: 0,
  pendingCents: 0,
  debtCents: 0,
  totalSalesCents: 0,
};

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function applyEntries(wallet: WalletState, entries: LedgerEntry[]): WalletState {
  const next = { ...wallet };
  for (const entry of entries) {
    next.balanceCents += entry.balanceDeltaCents;
    next.pendingCents += entry.pendingDeltaCents;
    next.debtCents += entry.debtDeltaCents;
    next.totalSalesCents += entry.totalSalesDeltaCents;
  }
  if (next.balanceCents < 0 || next.pendingCents < 0 || next.debtCents < 0) {
    throw new HttpsError("failed-precondition", "This would make the wallet negative.");
  }
  return next;
}

export function makeEntry(partial: Partial<LedgerEntry> & Pick<LedgerEntry, "id" | "type" | "sellerId" | "createdBy">): LedgerEntry {
  return {
    balanceDeltaCents: 0,
    pendingDeltaCents: 0,
    debtDeltaCents: 0,
    totalSalesDeltaCents: 0,
    ...partial,
  };
}

// A seller who owes commission and also holds a balance is settled
// immediately: the balance pays the debt down first. This keeps the rule
// "a wallet never has both a balance and a debt" true at all times.
function debtOffset(
  wallet: WalletState,
  sellerId: string,
  id: string,
  createdBy: string,
  transactionId?: string
): LedgerEntry | null {
  const amount = Math.min(wallet.balanceCents, wallet.debtCents);
  if (amount <= 0) return null;
  return makeEntry({
    id,
    type: "debt_offset",
    sellerId,
    transactionId,
    balanceDeltaCents: -amount,
    debtDeltaCents: -amount,
    createdBy,
  });
}

function withOffset(
  wallet: WalletState,
  entries: LedgerEntry[],
  offsetId: string,
  sellerId: string,
  createdBy: string,
  transactionId?: string
): LedgerEntry[] {
  const offset = debtOffset(applyEntries(wallet, entries), sellerId, offsetId, createdBy, transactionId);
  return offset ? [...entries, offset] : entries;
}

export function planSale(
  wallet: WalletState,
  p: {
    sellerId: string;
    transactionId: string;
    paymentMethod: "cash" | "eft";
    grossCents: number;
    commissionCents: number;
    salesCents?: number;
  }
): LedgerEntry[] {
  const net = p.grossCents - p.commissionCents;
  const sale =
    p.paymentMethod === "eft"
      ? makeEntry({
          id: `sale_${p.transactionId}`,
          type: "sale_pending",
          sellerId: p.sellerId,
          transactionId: p.transactionId,
          pendingDeltaCents: net,
          totalSalesDeltaCents: p.salesCents ?? net,
          grossCents: p.grossCents,
          commissionCents: p.commissionCents,
          createdBy: "system",
        })
      : makeEntry({
          id: `sale_${p.transactionId}`,
          type: "sale_cash_commission",
          sellerId: p.sellerId,
          transactionId: p.transactionId,
          debtDeltaCents: p.commissionCents,
          totalSalesDeltaCents: p.salesCents ?? net,
          grossCents: p.grossCents,
          commissionCents: p.commissionCents,
          createdBy: "system",
        });
  return withOffset(wallet, [sale], `offset_${p.transactionId}`, p.sellerId, "system", p.transactionId);
}

// Food is commission-free. We still record completed food sales in the
// seller's sales total, but never create commission debt.
export function planFoodSale(
  wallet: WalletState,
  p: { sellerId: string; orderId: string; grossCents: number }
): LedgerEntry[] {
  // Never accept a commission amount from the caller. Food sales are always
  // commission-free, even if a future caller accidentally supplies one.
  const sale = makeEntry({
    id: `foodsale_${p.orderId}`,
    type: "food_sale_no_commission",
    sellerId: p.sellerId,
    debtDeltaCents: 0,
    totalSalesDeltaCents: p.salesCents ?? net,
    grossCents: p.grossCents,
    commissionCents: 0,
    createdBy: "system",
  });
  return withOffset(wallet, [sale], `food_offset_${p.orderId}`, p.sellerId, "system");
}

export function planRelease(
  wallet: WalletState,
  p: { sellerId: string; transactionId: string; netCents: number; createdBy: string }
): LedgerEntry[] {
  const release = makeEntry({
    id: `release_${p.transactionId}`,
    type: "escrow_release",
    sellerId: p.sellerId,
    transactionId: p.transactionId,
    pendingDeltaCents: -p.netCents,
    balanceDeltaCents: p.netCents,
    createdBy: p.createdBy,
  });
  return withOffset(wallet, [release], `release_offset_${p.transactionId}`, p.sellerId, p.createdBy, p.transactionId);
}

// Money Zama owes an agent (an inspection fee or a share of a sale's
// commission). It is available straight away: Zama already holds the buyer's
// inspection fee, and the commission share is paid from Zama's own cut.
export function planAgentCredit(p: {
  id: string;
  type: "inspection_fee" | "agent_commission_share";
  agentId: string;
  amountCents: number;
  transactionId?: string;
  inspectionId?: string;
  createdBy: string;
}): LedgerEntry[] {
  if (!Number.isInteger(p.amountCents) || p.amountCents <= 0) return [];
  return [
    makeEntry({
      id: p.id,
      type: p.type,
      sellerId: p.agentId,
      transactionId: p.transactionId,
      inspectionId: p.inspectionId,
      balanceDeltaCents: p.amountCents,
      createdBy: p.createdBy,
    }),
  ];
}

export function planPayout(
  wallet: WalletState,
  p: { sellerId: string; amountCents: number; requestId: string; reference: string; createdBy: string }
): LedgerEntry[] {
  if (p.amountCents > wallet.balanceCents) {
    throw new HttpsError("failed-precondition", "That is more than the seller's available balance.");
  }
  return [
    makeEntry({
      id: `payout_${p.requestId}`,
      type: "payout",
      sellerId: p.sellerId,
      balanceDeltaCents: -p.amountCents,
      reference: p.reference,
      createdBy: p.createdBy,
    }),
  ];
}

export function planDebtPayment(
  wallet: WalletState,
  p: { sellerId: string; amountCents: number; requestId: string; reference: string; createdBy: string }
): LedgerEntry[] {
  if (p.amountCents > wallet.debtCents) {
    throw new HttpsError("failed-precondition", "That is more than the seller owes.");
  }
  return [
    makeEntry({
      id: `debtpay_${p.requestId}`,
      type: "debt_payment",
      sellerId: p.sellerId,
      debtDeltaCents: -p.amountCents,
      reference: p.reference,
      createdBy: p.createdBy,
    }),
  ];
}

// What a completed sale is worth, in cents, from a transaction document.
export function settlementAmounts(data: DocumentData): {
  grossCents: number;
  commissionCents: number;
  netCents: number;
} {
  const agreedAmountCents = toCents(Number(data.acceptedAmount ?? data.currentAmount ?? 0));
  if (!Number.isFinite(agreedAmountCents) || agreedAmountCents <= 0) {
    throw new HttpsError("failed-precondition", "This transaction has no agreed amount.");
  }
  const stored = typeof data.commissionAmount === "number" ? toCents(data.commissionAmount) : null;
  const commissionCents = Math.max(stored ?? Math.round(agreedAmountCents * COMMISSION_RATE), 0);

  // Preserve the exact terms of transactions created before the buyer-added
  // commission model. New transactions carry an explicit model marker.
  if (data.commissionModel !== "buyer_add_on_v1") {
    return {
      grossCents: agreedAmountCents,
      commissionCents: Math.min(commissionCents, agreedAmountCents),
      netCents: agreedAmountCents - Math.min(commissionCents, agreedAmountCents),
    };
  }

  const grossCents = typeof data.buyerTotalAmount === "number"
    ? toCents(data.buyerTotalAmount)
    : agreedAmountCents + commissionCents;
  if (grossCents !== agreedAmountCents + commissionCents) {
    throw new HttpsError("failed-precondition", "The buyer total does not match the seller price and commission.");
  }
  return { grossCents, commissionCents, netCents: agreedAmountCents };
}

export function walletRef(db: Firestore, sellerId: string): DocumentReference {
  return db.collection("sellerWallets").doc(sellerId);
}

export function walletFromData(data: DocumentData | undefined): WalletState {
  if (!data) return { ...EMPTY_WALLET };
  return {
    balanceCents: Number(data.balanceCents || 0),
    pendingCents: Number(data.pendingCents || 0),
    debtCents: Number(data.debtCents || 0),
    totalSalesCents: Number(data.totalSalesCents || 0),
  };
}

// Writes the new wallet figures and appends the ledger entries. Each entry has
// a deterministic id and is created (never overwritten), so recording the same
// event twice fails instead of counting it twice.
export function writeLedger(
  db: Firestore,
  firestoreTransaction: Transaction,
  p: { sellerId: string; sellerPhone?: string; before: WalletState; entries: LedgerEntry[] }
): WalletState {
  const after = applyEntries(p.before, p.entries);
  const wallet: DocumentData = {
    sellerId: p.sellerId,
    ...after,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (p.sellerPhone) wallet.sellerPhone = p.sellerPhone;
  firestoreTransaction.set(walletRef(db, p.sellerId), wallet, { merge: true });

  for (const item of p.entries) {
    const doc: DocumentData = { createdAt: Date.now() };
    for (const [key, value] of Object.entries(item)) {
      if (value !== undefined) doc[key] = value;
    }
    firestoreTransaction.create(db.collection("walletLedger").doc(item.id), doc);
  }
  return after;
}
