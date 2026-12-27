import * as crypto from "crypto";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { assertActiveUser, isAdminUser } from "./adminAuth";
import { LedgerBatch } from "./commissions";
import { planAgentCredit } from "./walletLedger";

// ---- business rules (from the Zama roadmap) ----

// The buyer pays N$50 for an inspection. It includes transport, and all of it
// goes to the agent.
export const INSPECTION_FEE_CENTS = 5000;

// If an inspected product later sells, the agent receives 30% of Zama's 15%
// commission (N$45 on a N$1,000 sale).
export const AGENT_COMMISSION_SHARE = 0.3;

export type InspectionKind = "device" | "furniture";

const DEVICE_CATEGORIES = ["Electronics", "Phones", "Laptops"];
const FURNITURE_CATEGORIES = ["Furniture"];

// Initially, only devices and furniture can be inspected.
export function inspectionKind(category: unknown): InspectionKind | null {
  if (DEVICE_CATEGORIES.includes(String(category))) return "device";
  if (FURNITURE_CATEGORIES.includes(String(category))) return "furniture";
  return null;
}

export const CHECKLISTS: Record<InspectionKind, string[]> = {
  device: [
    "powers_on",
    "screen_condition",
    "battery_charging",
    "buttons_ports",
    "no_water_damage",
    "serial_matches_listing",
    "accessories_as_listed",
    "software_works",
  ],
  furniture: [
    "structure_sturdy",
    "no_major_damage",
    "surface_condition",
    "moving_parts_work",
    "clean_no_pests",
    "dimensions_as_listed",
    "assembly_complete",
  ],
};

// An inspection describes the item's actual condition. There is no pass or
// fail: each point is recorded as found, and the buyer decides for themselves.
// An inspection is not a guarantee of quality.
const CHECK_VALUES = ["as_described", "minor_issue", "major_issue", "na"];
const MIN_PHOTOS = 3;
const MAX_PHOTOS = 12;
const OPEN_STATUSES = ["INSPECTION_REQUESTED", "AGENT_ASSIGNED", "INSPECTION_IN_PROGRESS"];

// An inspection only covers the product as it was inspected. If the seller
// changes what the item is (title, category, description or photos), the
// inspection no longer applies. A price change does not count.
export function materialSnapshot(product: DocumentData): string {
  const images = Array.isArray(product.images) ? product.images.map(String).sort() : [];
  const material = {
    title: String(product.title ?? "").trim(),
    category: String(product.category ?? "").trim(),
    description: String(product.description ?? "").trim(),
    images,
  };
  return crypto.createHash("sha256").update(JSON.stringify(material)).digest("hex");
}

export function inspectionStillValid(product: DocumentData): boolean {
  const inspection = product.inspection;
  if (!inspection || inspection.status !== "INSPECTED") return true;
  return inspection.snapshot === materialSnapshot(product);
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new HttpsError("invalid-argument", `${field} is required (up to ${max} characters).`);
  }
  return value.trim();
}

type UserLookup = (uid: string) => Promise<{ displayName?: string | null; phoneNumber?: string | null } | null>;

const defaultLookup: UserLookup = (uid) => getAuth().getUser(uid).catch(() => null);

// If the seller takes an item down (or it sells) before its inspection has
// taken place, the buyer gets their N$50 back. An inspection whose report has
// already been submitted is left for an admin to finish: the work was done.
export async function cancelOpenInspectionsForProduct(db: Firestore, productId: string, reason: string): Promise<number> {
  let cancelled = 0;
  await db.runTransaction(async (tx) => {
    cancelled = 0;
    const found = await tx.get(db.collection("inspections").where("productId", "==", productId).limit(50));
    const open = found.docs.filter(
      (doc) => OPEN_STATUSES.includes(String(doc.data().status)) && doc.data().reportStatus !== "submitted"
    );
    for (const doc of open) {
      tx.update(doc.ref, {
        status: "INSPECTION_CANCELLED",
        cancelReason: reason,
        cancelledBy: "system",
        feeStatus: doc.data().feeStatus === "paid" ? "refund_due" : doc.data().feeStatus,
        updatedAt: Date.now(),
      });
    }
    cancelled = open.length;
  });
  return cancelled;
}

export function createInspections(db: Firestore, lookupUser: UserLookup = defaultLookup) {
  const inspectionRef = (id: string) => db.collection("inspections").doc(id);
  const agentRef = (id: string) => db.collection("agents").doc(id);

  // ---------------- agents (admin only) ----------------

  const manageAgent = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") throw new HttpsError("unauthenticated", "Please sign in to continue.");
    await assertActiveUser(db, request.auth.uid);
    const uid = request.auth.uid;
    if (!(await isAdminUser(db, uid))) {
      throw new HttpsError("permission-denied", "Only a Zama administrator can manage agents.");
    }
    await assertActiveUser(db, request.auth!.uid);
    const action = request.data?.action;

    const towns = (value: unknown): string[] => {
      if (!Array.isArray(value) || value.length === 0 || value.length > 20) {
        throw new HttpsError("invalid-argument", "Choose at least one town.");
      }
      return value.map((town) => text(town, "Town", 60));
    };

    if (action === "addAgent") {
      // The agent must already have a Zama account. The admin finds them by
      // the email or phone number they registered with.
      const identifier = text(request.data?.identifier, "Email or phone number", 120);
      const user = await (identifier.includes("@")
        ? getAuth().getUserByEmail(identifier)
        : getAuth().getUserByPhoneNumber(identifier)
      ).catch(() => null);
      if (!user) {
        throw new HttpsError("not-found", "No Zama account was found for that email or phone number.");
      }
      const name = text(request.data?.name, "Name", 80);
      const phone =
        typeof request.data?.phone === "string" && request.data.phone.trim()
          ? request.data.phone.trim().slice(0, 30)
          : user.phoneNumber || "";

      try {
        await agentRef(user.uid).create({
          name,
          phone,
          email: user.email || "",
          towns: towns(request.data?.towns),
          status: "active",
          idVerified: false, // the admin verifies the agent's identity in person first
          createdAt: Date.now(),
          createdBy: uid,
        });
      } catch (error: any) {
        if (error?.code === 6 || error?.code === "already-exists") {
          throw new HttpsError("already-exists", "That person is already an agent.");
        }
        throw error;
      }
      return { success: true, agentId: user.uid };
    }

    const agentId = text(request.data?.agentId, "Agent ID", 128);
    const snap = await agentRef(agentId).get();
    if (!snap.exists) throw new HttpsError("not-found", "Agent not found.");

    if (action === "updateAgent") {
      const updates: DocumentData = { updatedAt: Date.now() };
      if (request.data?.name !== undefined) updates.name = text(request.data.name, "Name", 80);
      if (request.data?.phone !== undefined) updates.phone = text(request.data.phone, "Phone", 30);
      if (request.data?.towns !== undefined) updates.towns = towns(request.data.towns);
      await agentRef(agentId).update(updates);
      return { success: true };
    }

    if (action === "setAgentStatus") {
      const status = request.data?.status;
      if (!["active", "suspended", "inactive"].includes(status)) {
        throw new HttpsError("invalid-argument", "Status must be active, suspended or inactive.");
      }
      await agentRef(agentId).update({ status, updatedAt: Date.now() });
      return { success: true };
    }

    if (action === "verifyAgentId") {
      await agentRef(agentId).update({
        idVerified: request.data?.verified === true,
        idVerifiedBy: uid,
        updatedAt: Date.now(),
      });
      return { success: true };
    }

    throw new HttpsError("invalid-argument", "Unsupported agent action.");
  });

  // ---------------- inspections ----------------

  const manageInspection = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") throw new HttpsError("unauthenticated", "Please sign in to continue.");
    await assertActiveUser(db, request.auth.uid);
    const uid = request.auth.uid;
    const action = request.data?.action;

    const adminActions = [
      "confirmFee",
      "assignAgent",
      "reviewReport",
      "cancelInspection",
      "markFeeRefunded",
    ];
    if (adminActions.includes(action) && !(await isAdminUser(db, uid))) {
      throw new HttpsError("permission-denied", "Only a Zama administrator can do that.");
    }
    await assertActiveUser(db, request.auth!.uid);

    // ---- buyer: request an inspection ----
    if (action === "requestInspection") {
      const productId = text(request.data?.productId, "Product ID", 128);
      const ref = inspectionRef(db.collection("inspections").doc().id);

      await db.runTransaction(async (tx) => {
        const productSnap = await tx.get(db.collection("products").doc(productId));
        if (!productSnap.exists) throw new HttpsError("not-found", "This listing no longer exists.");
        const product = productSnap.data()!;

        const kind = inspectionKind(product.category);
        if (!kind) {
          throw new HttpsError("failed-precondition", "Inspections are available for devices and furniture.");
        }
        if (product.status !== "active" || product.isSold === true) {
          throw new HttpsError("failed-precondition", "This listing is no longer available.");
        }
        if (product.sellerId === uid) {
          throw new HttpsError("permission-denied", "You cannot request an inspection of your own listing.");
        }
        if (product.inspection?.status === "INSPECTED") {
          throw new HttpsError("failed-precondition", "This listing has already been inspected.");
        }

        const existing = await tx.get(db.collection("inspections").where("productId", "==", productId).limit(50));
        if (existing.docs.some((doc) => OPEN_STATUSES.includes(String(doc.data().status)))) {
          throw new HttpsError("failed-precondition", "An inspection is already in progress for this listing.");
        }

        tx.create(ref, {
          productId,
          productTitle: String(product.title || ""),
          category: String(product.category || ""),
          kind,
          town: String(product.location || ""),
          sellerId: String(product.sellerId || ""),
          requesterId: uid,
          status: "INSPECTION_REQUESTED",
          feeCents: INSPECTION_FEE_CENTS,
          feeStatus: "unpaid",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });
      return { success: true, inspectionId: ref.id, feeCents: INSPECTION_FEE_CENTS };
    }

    const inspectionId = text(request.data?.inspectionId, "Inspection ID", 128);
    const ref = inspectionRef(inspectionId);

    // ---- admin: confirm that the buyer paid the inspection fee ----
    if (action === "confirmFee") {
      const reference = text(request.data?.reference, "Payment reference", 100);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        const data = snap.data()!;
        if (data.status !== "INSPECTION_REQUESTED" || data.feeStatus !== "unpaid") {
          throw new HttpsError("failed-precondition", "This fee cannot be confirmed.");
        }
        tx.update(ref, { feeStatus: "paid", updatedAt: Date.now() });
        tx.create(db.collection("inspectionPayments").doc(inspectionId), {
          inspectionId,
          reference,
          amountCents: data.feeCents,
          confirmedBy: uid,
          confirmedAt: Date.now(),
        });
      });
      return { success: true };
    }

    // ---- admin: assign (or reassign) an approved agent ----
    if (action === "assignAgent") {
      const agentId = text(request.data?.agentId, "Agent ID", 128);

      // The agent needs to reach the seller and the buyer. Their numbers come
      // from their accounts and go into a record only this agent (and admins)
      // can read, never onto the inspection itself, which becomes public once
      // an item passes.
      const current = await ref.get();
      if (!current.exists) throw new HttpsError("not-found", "Inspection not found.");
      const [sellerAccount, requesterAccount] = await Promise.all([
        lookupUser(String(current.data()!.sellerId)),
        lookupUser(String(current.data()!.requesterId)),
      ]);

      await db.runTransaction(async (tx) => {
        const [snap, agentSnap] = await Promise.all([tx.get(ref), tx.get(agentRef(agentId))]);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        const data = snap.data()!;
        if (data.sellerId !== current.data()!.sellerId || data.requesterId !== current.data()!.requesterId) {
          throw new HttpsError("aborted", "This inspection changed. Please try again.");
        }
        if (!OPEN_STATUSES.includes(String(data.status))) {
          throw new HttpsError("failed-precondition", "This inspection can no longer be assigned.");
        }
        if (data.feeStatus !== "paid") {
          throw new HttpsError("failed-precondition", "The inspection fee must be paid before an agent is assigned.");
        }
        const agent = agentSnap.data();
        if (!agentSnap.exists || !agent) throw new HttpsError("not-found", "Agent not found.");
        if (agentId === data.sellerId || agentId === data.requesterId) {
          throw new HttpsError("failed-precondition", "An agent cannot inspect a listing they are part of.");
        }
        if (agent.status !== "active") {
          throw new HttpsError("failed-precondition", "This agent is not active.");
        }
        if (agent.idVerified !== true) {
          throw new HttpsError("failed-precondition", "This agent's identity has not been verified.");
        }
        if (!Array.isArray(agent.towns) || !agent.towns.includes(data.town)) {
          throw new HttpsError("failed-precondition", `This agent does not cover ${data.town}.`);
        }
        tx.set(db.collection("inspectionContacts").doc(inspectionId), {
          inspectionId,
          agentId,
          town: String(data.town || ""),
          sellerName: sellerAccount?.displayName || "",
          sellerPhone: sellerAccount?.phoneNumber || "",
          requesterName: requesterAccount?.displayName || "",
          requesterPhone: requesterAccount?.phoneNumber || "",
          updatedAt: Date.now(),
        });
        tx.update(ref, {
          status: "AGENT_ASSIGNED",
          agentId,
          agentName: String(agent.name || ""),
          assignedAt: Date.now(),
          reportStatus: FieldValue.delete(),
          report: FieldValue.delete(),
          updatedAt: Date.now(),
        });
      });
      return { success: true };
    }

    // ---- admin: cancel, and record a refund ----
    if (action === "cancelInspection") {
      const reason = text(request.data?.reason, "Reason", 300);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        const data = snap.data()!;
        if (!OPEN_STATUSES.includes(String(data.status))) {
          throw new HttpsError("failed-precondition", "This inspection can no longer be cancelled.");
        }
        tx.update(ref, {
          status: "INSPECTION_CANCELLED",
          cancelReason: reason,
          feeStatus: data.feeStatus === "paid" ? "refund_due" : data.feeStatus,
          updatedAt: Date.now(),
        });
      });
      return { success: true };
    }

    if (action === "markFeeRefunded") {
      const reference = text(request.data?.reference, "Refund reference", 100);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        if (snap.data()!.feeStatus !== "refund_due") {
          throw new HttpsError("failed-precondition", "No refund is due for this inspection.");
        }
        tx.update(ref, { feeStatus: "refunded", updatedAt: Date.now() });
        tx.update(db.collection("inspectionPayments").doc(inspectionId), {
          refundReference: reference,
          refundedBy: uid,
          refundedAt: Date.now(),
        });
      });
      return { success: true };
    }

    // ---- agent: start the inspection ----
    if (action === "startInspection") {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        const data = snap.data()!;
        if (data.agentId !== uid) throw new HttpsError("permission-denied", "This inspection is not assigned to you.");
        if (data.status !== "AGENT_ASSIGNED") {
          throw new HttpsError("failed-precondition", "This inspection cannot be started.");
        }
        const [agentSnap, productSnap] = await Promise.all([
          tx.get(agentRef(uid)),
          tx.get(db.collection("products").doc(String(data.productId))),
        ]);
        if (agentSnap.data()?.status !== "active") {
          throw new HttpsError("permission-denied", "Your agent account is not active.");
        }
        if (!productSnap.exists) throw new HttpsError("failed-precondition", "The listing no longer exists.");
        tx.update(ref, {
          status: "INSPECTION_IN_PROGRESS",
          startedAt: Date.now(),
          // What the agent is looking at. The inspection only counts if the
          // listing still matches this when it is approved.
          snapshotAtStart: materialSnapshot(productSnap.data()!),
          updatedAt: Date.now(),
        });
      });
      return { success: true };
    }

    // ---- agent: submit the report ----
    if (action === "submitReport") {
      const checklist = request.data?.checklist;
      const photos = request.data?.photos;
      const notes = typeof request.data?.notes === "string" ? request.data.notes.trim().slice(0, 1000) : "";
      const serialNumber =
        typeof request.data?.serialNumber === "string" ? request.data.serialNumber.trim().slice(0, 64) : "";

      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        const data = snap.data()!;
        if (data.agentId !== uid) throw new HttpsError("permission-denied", "This inspection is not assigned to you.");
        if (data.status !== "INSPECTION_IN_PROGRESS" || data.reportStatus === "submitted") {
          throw new HttpsError("failed-precondition", "A report cannot be submitted right now.");
        }
        if ((await tx.get(agentRef(uid))).data()?.status !== "active") {
          throw new HttpsError("permission-denied", "Your agent account is not active.");
        }

        const kind = data.kind as InspectionKind;
        const required = CHECKLISTS[kind];
        if (
          !checklist ||
          typeof checklist !== "object" ||
          Object.keys(checklist).length !== required.length ||
          !required.every((key) => CHECK_VALUES.includes(checklist[key]))
        ) {
          throw new HttpsError("invalid-argument", "Answer every checklist item.");
        }
        // The written findings are always required: they are the report.
        if (!notes) {
          throw new HttpsError("invalid-argument", "Describe the item's condition in your findings.");
        }
        const minorIssues = required.filter((key) => checklist[key] === "minor_issue").length;
        const majorIssues = required.filter((key) => checklist[key] === "major_issue").length;

        const prefix = `inspection-photos/${inspectionId}/`;
        if (
          !Array.isArray(photos) ||
          photos.length < MIN_PHOTOS ||
          photos.length > MAX_PHOTOS ||
          !photos.every((path) => typeof path === "string" && path.startsWith(prefix) && !path.includes(".."))
        ) {
          throw new HttpsError("invalid-argument", `Attach ${MIN_PHOTOS} to ${MAX_PHOTOS} photos taken during the inspection.`);
        }

        tx.update(ref, {
          report: {
            checklist: Object.fromEntries(required.map((key) => [key, checklist[key]])),
            minorIssues,
            majorIssues,
            notes,
            serialNumber,
            photos,
            submittedAt: Date.now(),
          },
          reportStatus: "submitted",
          updatedAt: Date.now(),
        });
      });
      return { success: true };
    }

    // ---- admin: approve or reject the report ----
    if (action === "reviewReport") {
      const decision = request.data?.decision;
      if (decision !== "approve" && decision !== "reject") {
        throw new HttpsError("invalid-argument", "Decision must be approve or reject.");
      }
      const note =
        typeof request.data?.note === "string" ? request.data.note.trim().slice(0, 300) : "";
      if (decision === "reject" && !note) {
        throw new HttpsError("invalid-argument", "Tell the agent what to fix.");
      }

      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Inspection not found.");
        const data = snap.data()!;
        if (data.status !== "INSPECTION_IN_PROGRESS" || data.reportStatus !== "submitted") {
          throw new HttpsError("failed-precondition", "There is no submitted report to review.");
        }

        if (decision === "reject") {
          // The agent must go back and look again, which takes a fresh snapshot.
          tx.update(ref, {
            status: "AGENT_ASSIGNED",
            reportStatus: "rejected",
            reviewNote: note,
            updatedAt: Date.now(),
          });
          return;
        }

        const productRef = db.collection("products").doc(String(data.productId));
        const agentId = String(data.agentId);
        const [productSnap, agentSnap] = await Promise.all([
          tx.get(productRef),
          tx.get(agentRef(agentId)),
        ]);
        const batch = new LedgerBatch(db, tx);
        await batch.load(agentId);

        // If the seller took the listing down after the agent did the work, the
        // agent is still paid, but there is no listing left to carry the badge.
        // If the listing is still there, it must be as the agent saw it.
        if (productSnap.exists && materialSnapshot(productSnap.data()!) !== data.snapshotAtStart) {
          throw new HttpsError(
            "failed-precondition",
            "The listing changed after the agent started. Reject the report so the agent can look again."
          );
        }

        // An approved report always means "this item was inspected and here is
        // what was found". It is never a pass or a fail.
        const finalStatus = "INSPECTED";
        const now = Date.now();

        tx.update(ref, {
          status: finalStatus,
          reportStatus: "approved",
          reviewedBy: uid,
          reviewedAt: now,
          updatedAt: now,
        });
        if (productSnap.exists) {
          tx.update(productRef, {
            inspection: {
              status: finalStatus,
              inspectionId,
              agentId,
              at: now,
              snapshot: data.snapshotAtStart,
              minorIssues: Number(data.report?.minorIssues || 0),
              majorIssues: Number(data.report?.majorIssues || 0),
            },
          });
        }

        // The agent earns the whole inspection fee for doing the inspection,
        // whatever condition the item turned out to be in.
        batch.add(
          agentId,
          planAgentCredit({
            id: `inspectionfee_${inspectionId}`,
            type: "inspection_fee",
            agentId,
            amountCents: Number(data.feeCents || INSPECTION_FEE_CENTS),
            inspectionId,
            createdBy: uid,
          }),
          typeof agentSnap.data()?.phone === "string" ? agentSnap.data()!.phone : undefined
        );
        batch.flush();
      });
      return { success: true };
    }

    throw new HttpsError("invalid-argument", "Unsupported inspection action.");
  });

  return { manageAgent, manageInspection };
}
