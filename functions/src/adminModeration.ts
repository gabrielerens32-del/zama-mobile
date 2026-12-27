import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { isAdminUser } from "./adminAuth";

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpsError("invalid-argument", `${field} is required (maximum ${maxLength} characters).`);
  }
  return value.trim();
}

function requireAction(value: unknown, allowed: string[]): string {
  if (typeof value !== "string" || !allowed.includes(value)) {
    throw new HttpsError("invalid-argument", "Unsupported moderation action.");
  }
  return value;
}

export function createAdminModeration(db: Firestore) {
  const moderateUser = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to continue.");
    }
    const actorId = request.auth.uid;
    if (!(await isAdminUser(db, actorId))) {
      throw new HttpsError("permission-denied", "Only a Zama administrator can moderate users.");
    }

    const targetId = requiredText(request.data?.userId, "User ID", 128);
    const reason = requiredText(request.data?.reason, "Moderation reason", 500);
    const action = requireAction(request.data?.action, ["suspend", "restore"]);
    if (targetId === actorId) throw new HttpsError("failed-precondition", "Administrators cannot suspend their own account.");
    const userRef = db.collection("users").doc(targetId);
    const auth = getAuth();

    await db.runTransaction(async (tx) => {
      const profile = await tx.get(userRef);
      if (!profile.exists) throw new HttpsError("not-found", "User profile not found.");
      if (profile.data()?.isAdmin === true) {
        throw new HttpsError("failed-precondition", "Administrator accounts cannot be moderated here.");
      }
      const suspended = action === "suspend";
      tx.set(userRef, {
        accountStatus: suspended ? "suspended" : "active",
        moderationReason: reason,
        moderatedAt: FieldValue.serverTimestamp(),
        moderatedBy: actorId,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      const auditRef = db.collection("adminModerationLogs").doc();
      tx.create(auditRef, {
        action: suspended ? "user_suspended" : "user_restored",
        targetType: "user",
        targetId,
        reason,
        actorId,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    try {
      await auth.updateUser(targetId, { disabled: action === "suspend" });
      if (action === "suspend") await auth.revokeRefreshTokens(targetId);
    } catch (error: any) {
      // Do not leave profile and Authentication state disagreeing silently.
      await userRef.set({
        accountStatus: "moderation_sync_error",
        moderationSyncErrorAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      console.error("User moderation Authentication sync failed:", error);
      throw new HttpsError("internal", "The moderation record was saved, but account access could not be synchronized. Retry or contact support.");
    }
    return { success: true, accountStatus: action === "suspend" ? "suspended" : "active" };
  });

  const moderateListing = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to continue.");
    }
    const actorId = request.auth.uid;
    if (!(await isAdminUser(db, actorId))) {
      throw new HttpsError("permission-denied", "Only a Zama administrator can moderate listings.");
    }
    const targetId = requiredText(request.data?.listingId, "Listing ID", 128);
    const kind = requireAction(request.data?.kind, ["product", "food"]);
    const action = requireAction(request.data?.action, ["hide", "restore"]);
    const reason = requiredText(request.data?.reason, "Moderation reason", 500);
    const listingRef = db.collection(kind === "food" ? "foods" : "products").doc(targetId);

    await db.runTransaction(async (tx) => {
      const listing = await tx.get(listingRef);
      if (!listing.exists) throw new HttpsError("not-found", "Listing not found.");
      const data = listing.data()!;
      if (data.reservedTransactionId) {
        throw new HttpsError("failed-precondition", "This listing has an active transaction and cannot be moderated right now.");
      }
      tx.update(listingRef, {
        moderationStatus: action === "hide" ? "hidden" : "visible",
        moderationReason: reason,
        moderatedAt: FieldValue.serverTimestamp(),
        moderatedBy: actorId,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.create(db.collection("adminModerationLogs").doc(), {
        action: action === "hide" ? "listing_hidden" : "listing_restored",
        targetType: kind,
        targetId,
        sellerId: String(data.sellerId || ""),
        reason,
        actorId,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    return { success: true, moderationStatus: action === "hide" ? "hidden" : "visible" };
  });

  const moderateReport = onCall(async (request) => {
    if (!request.auth || request.auth.token?.firebase?.sign_in_provider === "anonymous") {
      throw new HttpsError("unauthenticated", "Please sign in to continue.");
    }
    const actorId = request.auth.uid;
    if (!(await isAdminUser(db, actorId))) {
      throw new HttpsError("permission-denied", "Only a Zama administrator can manage reports.");
    }
    const reportId = requiredText(request.data?.reportId, "Report ID", 128);
    const action = requireAction(request.data?.action, ["resolve", "reopen"]);
    const reason = requiredText(request.data?.reason, "Resolution note", 500);
    const reportRef = db.collection("reports").doc(reportId);

    await db.runTransaction(async (tx) => {
      const report = await tx.get(reportRef);
      if (!report.exists) throw new HttpsError("not-found", "Report not found.");
      const nextStatus = action === "resolve" ? "resolved" : "open";
      tx.update(reportRef, {
        status: nextStatus,
        resolutionNote: reason,
        resolvedAt: action === "resolve" ? FieldValue.serverTimestamp() : FieldValue.delete(),
        resolvedBy: action === "resolve" ? actorId : FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.create(db.collection("adminModerationLogs").doc(), {
        action: action === "resolve" ? "report_resolved" : "report_reopened",
        targetType: "report",
        targetId: reportId,
        reason,
        actorId,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    return { success: true, status: action === "resolve" ? "resolved" : "open" };
  });

  return { moderateUser, moderateListing, moderateReport };
}
