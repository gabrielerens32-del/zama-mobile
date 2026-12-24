import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { isAdminUser } from "./adminAuth";
import { LedgerBatch, addSellerEntries, planAgentShareRelease } from "./commissions";
import { planDebtPayment, planPayout, planRelease, toCents } from "./walletLedger";

function requireAmountCents(value: unknown): number {
  const amount = Number(value);
  const cents = toCents(amount);
  if (!Number.isFinite(amount) || cents <= 0 || cents > 100_000_000 || Math.abs(amount * 100 - cents) > 1e-6) {
    throw new HttpsError("invalid-argument", "Enter a valid amount with at most 2 decimals.");
  }
  return cents;
}

function requireText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new HttpsError("invalid-argument", `${field} is required (up to ${max} characters).`);
  }
  return value.trim();
}

export function createWalletAdmin(db: Firestore) {
  const manageWallet = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to continue.");
    }
    const uid = request.auth.uid;
    if (!(await isAdminUser(db, uid))) {
      throw new HttpsError("permission-denied", "Only a Zama administrator can manage wallets.");
    }

    const action = request.data?.action;

    if (action === "releaseEscrow") {
      const transactionId = requireText(request.data?.transactionId, "Transaction ID", 128);
      const transactionRef = db.collection("transactions").doc(transactionId);

      await db.runTransaction(async (tx) => {
        const transactionSnap = await tx.get(transactionRef);
        if (!transactionSnap.exists) {
          throw new HttpsError("not-found", "Transaction not found.");
        }
        const data = transactionSnap.data()!;
        if (
          data.status !== "completed" ||
          data.paymentMethod !== "eft" ||
          data.escrowStatus !== "ready_to_release" ||
          typeof data.ledgerNetCents !== "number"
        ) {
          throw new HttpsError("failed-precondition", "These funds are not ready to release.");
        }
        // The seller's money is only ever released because the buyer handed the
        // seller their meetup code. No admin action and no passage of time can
        // stand in for that.
        if (data.releaseAuthorisation !== "buyer_code") {
          throw new HttpsError(
            "failed-precondition",
            "The buyer has not authorised the release of this payment."
          );
        }

        const sellerId = String(data.sellerId);
        const agentId =
          data.agentShareStatus === "pending" && typeof data.agentId === "string" && Number(data.agentShareCents) > 0
            ? data.agentId
            : null;

        const batch = new LedgerBatch(db, tx);
        await batch.load(sellerId);
        if (agentId) await batch.load(agentId);

        const entries = planRelease(batch.current(sellerId), {
          sellerId,
          transactionId,
          netCents: data.ledgerNetCents,
          createdBy: uid,
        });
        await addSellerEntries(batch, { sellerId, entries, createdBy: uid });

        // Zama now holds the commission for good, so the agent's share is released.
        if (agentId) {
          batch.add(
            agentId,
            planAgentShareRelease({
              id: `agentrel_${transactionId}`,
              agentId,
              transactionId,
              cents: Number(data.agentShareCents),
              createdBy: uid,
            })
          );
        }
        batch.flush();

        tx.update(transactionRef, {
          escrowStatus: "released",
          ...(agentId ? { agentShareStatus: "released" } : {}),
          releasedAt: FieldValue.serverTimestamp(),
          releasedBy: uid,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      return { success: true };
    }

    if (action === "recordPayout" || action === "recordDebtPayment") {
      const sellerId = requireText(request.data?.sellerId, "Seller ID", 128);
      const amountCents = requireAmountCents(request.data?.amount);
      const reference = requireText(request.data?.reference, "Payment reference", 100);
      const requestId = requireText(request.data?.requestId, "Request ID", 64);
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(requestId)) {
        throw new HttpsError("invalid-argument", "Request ID is invalid.");
      }

      await db.runTransaction(async (tx) => {
        const batch = new LedgerBatch(db, tx);
        const walletSnap = await tx.get(db.collection("sellerWallets").doc(sellerId));
        if (!walletSnap.exists) {
          throw new HttpsError("not-found", "This seller has no wallet.");
        }
        await batch.load(sellerId);
        const plan = action === "recordPayout" ? planPayout : planDebtPayment;
        const entries = plan(batch.current(sellerId), { sellerId, amountCents, requestId, reference, createdBy: uid });
        // A commission payment is applied to the oldest sales first, which also
        // frees any agent share that depended on it.
        await addSellerEntries(batch, { sellerId, entries, createdBy: uid });
        batch.flush();
      });
      return { success: true };
    }

    throw new HttpsError("invalid-argument", "Unsupported wallet action.");
  });

  return { manageWallet };
}
