import { useRouter } from "expo-router";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";

import { Brand } from "../constants/brand";
import { INSPECTION_DISCLAIMER, INSPECTION_FEE, inspectionKindFor, issueSummary } from "../constants/inspection";
import { auth, db } from "../lib/firebase";
import { manageInspectionRequest } from "../lib/inspectionActions";
import InspectionBadge from "./InspectionBadge";

type Props = {
  productId: string;
  category?: string;
  sellerId?: string;
  isSold?: boolean;
  inspection?: { status?: string; inspectionId?: string; minorIssues?: number; majorIssues?: number };
};

const OPEN = ["INSPECTION_REQUESTED", "AGENT_ASSIGNED", "INSPECTION_IN_PROGRESS"];

const card = {
  marginTop: 16,
  padding: 14,
  borderRadius: Brand.radius.xxl,
  backgroundColor: Brand.color.surfaceContainerLowest,
} as const;

// The inspection area of a listing: the badge when it has been inspected,
// otherwise a way for a buyer to request one (devices and furniture only).
export default function InspectionSection({ productId, category, sellerId, isSold, inspection }: Props) {
  const router = useRouter();
  const currentUser = auth.currentUser;
  const uid = currentUser && !currentUser.isAnonymous ? currentUser.uid : null;

  const [myOpenId, setMyOpenId] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);

  // The buyer's own request on this listing, if there is one in progress.
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(
        collection(db, "inspections"),
        where("requesterId", "==", uid),
        where("productId", "==", productId)
      ),
      (snapshot) => {
        const open = snapshot.docs.find((d) => OPEN.includes(String(d.data().status)));
        setMyOpenId(open ? open.id : null);
      },
      () => setMyOpenId(null)
    );
  }, [uid, productId]);

  const status = inspection?.status;

  if (status === "INSPECTED") {
    return (
      <View style={card}>
        <InspectionBadge />
        <Text style={{ marginTop: 8, fontWeight: "700", color: Brand.color.onSurface }}>
          {issueSummary(inspection?.minorIssues, inspection?.majorIssues)}
        </Text>
        <Text style={{ marginTop: 6, color: Brand.color.onSurfaceVariant, lineHeight: 20 }}>
          A Zama Agent looked at this item in person. Reading the report is free. {INSPECTION_DISCLAIMER}
        </Text>
        {inspection?.inspectionId ? (
          <TouchableOpacity
            onPress={() => {
              if (!auth.currentUser || auth.currentUser.isAnonymous) {
                Alert.alert("Account required", "Sign in to view the full inspection report.", [
                  { text: "Not now", style: "cancel" },
                  { text: "Sign in", onPress: () => router.push("/auth/login") },
                ]);
                return;
              }
              router.push(`/inspection/${inspection.inspectionId}` as any);
            }}
          >
            <Text style={{ marginTop: 10, fontWeight: "700", color: Brand.color.primary }}>View inspection report</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  const kind = inspectionKindFor(category);
  if (!kind || isSold || !uid) return null;

  if (sellerId === uid) return null;

  const request = async () => {
    try {
      setRequesting(true);
      const result = await manageInspectionRequest({ action: "requestInspection", productId });
      if (result.inspectionId) router.push(`/inspection/${result.inspectionId}` as any);
    } catch (error: any) {
      Alert.alert("Could not request an inspection", error?.message || "Please try again.");
    } finally {
      setRequesting(false);
    }
  };

  const confirmRequest = () =>
    Alert.alert(
      "Request a Zama inspection?",
      `A Zama Agent will check this ${kind === "device" ? "device" : "furniture"} in person and report back. It costs N$${INSPECTION_FEE}, including the agent's transport. You can still decide not to buy afterwards.`,
      [
        { text: "Not now", style: "cancel" },
        { text: `Request (N$${INSPECTION_FEE})`, onPress: request },
      ]
    );

  return (
    <View style={card}>
      {status === "INSPECTION_EXPIRED" && (
        <Text style={{ marginBottom: 8, color: Brand.color.onSurfaceVariant }}>
          This listing was changed after it was inspected, so that inspection no longer applies.
        </Text>
      )}

      {myOpenId ? (
        <>
          <Text style={{ fontWeight: "700", color: Brand.color.onSurface }}>You requested an inspection</Text>
          <TouchableOpacity onPress={() => router.push(`/inspection/${myOpenId}` as any)}>
            <Text style={{ marginTop: 8, fontWeight: "700", color: Brand.color.primary }}>View its status</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={{ fontWeight: "700", color: Brand.color.onSurface }}>Want it checked first?</Text>
          <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, lineHeight: 20 }}>
            Optional. A Zama Agent can inspect this {kind === "device" ? "device" : "furniture"} before you buy, and you can still buy without one. N${INSPECTION_FEE}, transport included.
          </Text>
          <TouchableOpacity
            onPress={confirmRequest}
            disabled={requesting}
            style={{
              marginTop: 12,
              height: 44,
              borderRadius: Brand.radius.full,
              borderWidth: 1,
              borderColor: Brand.color.primary,
              alignItems: "center",
              justifyContent: "center",
              opacity: requesting ? 0.6 : 1,
            }}
          >
            {requesting ? (
              <ActivityIndicator color={Brand.color.primary} />
            ) : (
              <Text style={{ color: Brand.color.primary, fontWeight: "700" }}>Request inspection</Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}
