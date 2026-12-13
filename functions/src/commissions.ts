import { FieldValue, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import {
  applyEntries,
  makeEntry,
  walletFromData,
  walletRef,
  writeLedger,
  type LedgerEntry,
  type WalletState,
} from "./walletLedger";

// Zama must never advance money it has not collected. Each cash sale (and each
// food order, which is paid in cash) leaves a receivable: the commission that
// one sale owes Zama. Whenever the seller's debt goes down, whether they pay it
// or it is taken from a later online sale, the money is applied to the oldest
// receivables first. An agent's share of a sale stays pending until the
// commission for that sale has actually been collected.

export type Receivable = {
  id: string; // "tx_<transactionId>" or "food_<orderId>"
  sellerId: string;
  source: "marketplace" | "food";
  sourceId: string;
  commissionCents: number;
  collectedCents: number;
  agentId: string | null;
  agentShareCents: number;
  agentReleasedCents: number;
  createdAt: number;
};

export type AgentRelease = { receivableId: string; agentId: string; cents: number };

// Applies money Zama has just collected to receivables, oldest first, and says
// how much of each agent's pending share that frees up.
export function allocateCollection(
  receivables: Receivable[],
  amountCents: number
): { updated: Receivable[]; releases: AgentRelease[]; unallocatedCents: number } {
  const ordered = [...receivables]
    .filter((r) => r.collectedCents < r.commissionCents)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

  let remaining = amountCents;
  const updated: Receivable[] = [];
  const releases: AgentRelease[] = [];

  for (const receivable of ordered) {
    if (remaining <= 0) break;
    const take = Math.min(receivable.commissionCents - receivable.collectedCents, remaining);
    if (take <= 0) continue;
    remaining -= take;

    const collectedCents = receivable.collectedCents + take;
    // The agent's share is freed in proportion to the commission collected, and
    // in full once all of it has been collected.
    const releasable =
      collectedCents >= receivable.commissionCents
        ? receivable.agentShareCents
        : Math.floor((receivable.agentShareCents * collectedCents) / receivable.commissionCents);
    const release = Math.max(0, releasable - receivable.agentReleasedCents);

    updated.push({ ...receivable, collectedCents, agentReleasedCents: receivable.agentReleasedCents + release });
    if (release > 0 && receivable.agentId) {
      releases.push({ receivableId: receivable.id, agentId: receivable.agentId, cents: release });
    }
  }
  return { updated, releases, unallocatedCents: remaining };
}

// How much a set of ledger entries reduced what the seller owes.
export function debtReductions(entries: LedgerEntry[]): LedgerEntry[] {
  return entries.filter((e) => (e.type === "debt_offset" || e.type === "debt_payment") && e.debtDeltaCents < 0);
}

export function planAgentSharePending(p: {
  agentId: string;
  transactionId: string;
  inspectionId?: string;
  cents: number;
}): LedgerEntry[] {
  if (!Number.isInteger(p.cents) || p.cents <= 0) return [];
  return [
    makeEntry({
      id: `agentshare_${p.transactionId}`,
      type: "agent_share_pending",
      sellerId: p.agentId,
      transactionId: p.transactionId,
      inspectionId: p.inspectionId,
      pendingDeltaCents: p.cents,
      createdBy: "system",
    }),
  ];
}

export function planAgentShareRelease(p: {
  id: string;
  agentId: string;
  transactionId?: string;
  cents: number;
  createdBy: string;
}): LedgerEntry[] {
  if (!Number.isInteger(p.cents) || p.cents <= 0) return [];
  return [
    makeEntry({
      id: p.id,
      type: "agent_share_release",
      sellerId: p.agentId,
      transactionId: p.transactionId,
      pendingDeltaCents: -p.cents,
      balanceDeltaCents: p.cents,
      createdBy: p.createdBy,
    }),
  ];
}

function receivableFromData(id: string, data: DocumentData): Receivable {
  return {
    id,
    sellerId: String(data.sellerId),
    source: data.source === "food" ? "food" : "marketplace",
    sourceId: String(data.sourceId || ""),
    commissionCents: Number(data.commissionCents || 0),
    collectedCents: Number(data.collectedCents || 0),
    agentId: typeof data.agentId === "string" ? data.agentId : null,
    agentShareCents: Number(data.agentShareCents || 0),
    agentReleasedCents: Number(data.agentReleasedCents || 0),
    createdAt: Number(data.createdAt || 0),
  };
}

// Collects every wallet change made inside one Firestore transaction and
// writes each wallet exactly once, at the end. Without this, two changes to
// the same wallet in one transaction would overwrite each other. Firestore
// needs every read before the first write, so everything here that reads
// (load, loadOpenReceivables) must run before flush().
export class LedgerBatch {
  private wallets = new Map<string, { before: WalletState; entries: LedgerEntry[]; phone?: string }>();
  private receivables = new Map<string, Receivable>();

  constructor(
    private db: Firestore,
    private tx: Transaction
  ) {}

  async load(uid: string): Promise<WalletState> {
    if (!this.wallets.has(uid)) {
      const snap = await this.tx.get(walletRef(this.db, uid));
      this.wallets.set(uid, { before: walletFromData(snap.data()), entries: [] });
    }
    return this.current(uid);
  }

  current(uid: string): WalletState {
    const wallet = this.wallets.get(uid);
    if (!wallet) throw new Error(`wallet ${uid} was not loaded before use`);
    return applyEntries(wallet.before, wallet.entries);
  }

  add(uid: string, entries: LedgerEntry[], phone?: string): void {
    const wallet = this.wallets.get(uid);
    if (!wallet) throw new Error(`wallet ${uid} was not loaded before use`);
    wallet.entries.push(...entries);
    if (phone) wallet.phone = phone;
  }

  async loadOpenReceivables(sellerId: string): Promise<Receivable[]> {
    const snap = await this.tx.get(
      this.db
        .collection("commissionReceivables")
        .where("sellerId", "==", sellerId)
        .where("open", "==", true)
        .limit(500)
    );
    return snap.docs.map((d) => receivableFromData(d.id, d.data()));
  }

  setReceivable(receivable: Receivable): void {
    this.receivables.set(receivable.id, receivable);
  }

  flush(): void {
    for (const [uid, wallet] of this.wallets) {
      if (wallet.entries.length === 0) continue;
      writeLedger(this.db, this.tx, { sellerId: uid, sellerPhone: wallet.phone, before: wallet.before, entries: wallet.entries });
    }
    for (const receivable of this.receivables.values()) {
      const open = receivable.collectedCents < receivable.commissionCents;
      this.tx.set(this.db.collection("commissionReceivables").doc(receivable.id), {
        ...receivable,
        open,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  }
}

// Adds a seller's ledger entries to the batch and, if they reduce what the
// seller owes, applies that money to the oldest receivables and frees any
// agent shares that this makes collectable. A brand-new receivable (from the
// sale being recorded now) takes part in the same allocation.
export async function addSellerEntries(
  batch: LedgerBatch,
  p: {
    sellerId: string;
    sellerPhone?: string;
    entries: LedgerEntry[];
    newReceivable?: Receivable;
    createdBy: string;
  }
): Promise<void> {
  batch.add(p.sellerId, p.entries, p.sellerPhone);

  const reductions = debtReductions(p.entries);
  let receivables: Receivable[] = [];
  if (reductions.length > 0) receivables = await batch.loadOpenReceivables(p.sellerId);
  if (p.newReceivable) receivables = [...receivables.filter((r) => r.id !== p.newReceivable!.id), p.newReceivable];

  const changed = new Map<string, Receivable>();
  for (const reduction of reductions) {
    const result = allocateCollection(receivables, -reduction.debtDeltaCents);
    for (const updated of result.updated) {
      changed.set(updated.id, updated);
      receivables = receivables.map((r) => (r.id === updated.id ? updated : r));
    }
    for (const release of result.releases) {
      await batch.load(release.agentId);
      batch.add(
        release.agentId,
        planAgentShareRelease({
          id: `agentrel_${reduction.id}_${release.receivableId}`,
          agentId: release.agentId,
          cents: release.cents,
          createdBy: p.createdBy,
        })
      );
    }
  }

  if (p.newReceivable && !changed.has(p.newReceivable.id)) changed.set(p.newReceivable.id, p.newReceivable);
  for (const receivable of changed.values()) batch.setReceivable(receivable);
}
