import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import InspectionBadge from "../../components/InspectionBadge";
import { Brand } from "../../constants/brand";
import {
  CHECKLISTS,
  FINDING_COLOR,
  FINDING_LABEL,
  FINDING_MARK,
  INSPECTION_DISCLAIMER,
  INSPECTION_FEE,
  STATUS_LABEL,
  inspectionPaymentReference,
  issueSummary,
  type CheckValue,
  type InspectionKind,
} from "../../constants/inspection";
import { useRoles } from "../../hooks/useRoles";
import { useStorageUrls } from "../../hooks/useStorageUrls";
import { auth, db } from "../../lib/firebase";
import { manageInspectionRequest } from "../../lib/inspectionActions";

type Inspection = {
  productId: string;
  productTitle: string;
  kind: InspectionKind;
  town: string;
  status: string;
  feeStatus: string;
  requesterId: string;
  sellerId: string;
  agentId?: string;
  agentName?: string;
  reportStatus?: string;
  reviewNote?: string;
  cancelReason?: string;
  report?: {
    checklist: Record<string, CheckValue>;
    minorIssues?: number;
    majorIssues?: number;
    notes: string;
    serialNumber?: string;
    photos: string[];
  };
};

export default function InspectionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isAdmin } = useRoles();
  const uid = auth.currentUser?.uid;

  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejectNote, setRejectNote] = useState("");

  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db, "inspections", String(id)),
      (snap) => {
        setInspection(snap.exists() ? (snap.data() as Inspection) : null);
        setUnavailable(!snap.exists());
        setLoading(false);
      },
      () => {
        setUnavailable(true);
        setLoading(false);
      }
    );
  }, [id]);

  const photoUrls = useStorageUrls(inspection?.report?.photos);

  const review = async (decision: "approve" | "reject") => {
    try {
      setBusy(true);
      await manageInspectionRequest({
        action: "reviewReport",
        inspectionId: String(id),
        decision,
        note: rejectNote.trim(),
      });
      setRejectNote("");
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Could not save your decision.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (unavailable || !inspection) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: Brand.color.background }}>
        <Text style={{ color: Brand.color.onSurfaceVariant, textAlign: "center" }}>
          This inspection is not available.
        </Text>
      </View>
    );
  }

  const isRequester = uid === inspection.requesterId;
  const isInspected = inspection.status === "INSPECTED";
  const showReport = !!inspection.report && (isInspected || isRequester || isAdmin || uid === inspection.agentId || uid === inspection.sellerId);
  const checklist = CHECKLISTS[inspection.kind] ?? [];

  const section = {
    backgroundColor: Brand.color.surfaceContainerLowest,
    borderRadius: Brand.radius.xxl,
    padding: 16,
    marginBottom: 14,
  } as const;
  const heading = { fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginBottom: 8 } as const;
  const body = { color: Brand.color.onSurfaceVariant, lineHeight: 20 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: 55,
          paddingHorizontal: Brand.spacing.containerMargin,
          paddingBottom: 14,
          backgroundColor: Brand.color.surfaceContainerLowest,
        }}
      >
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: "800", color: Brand.color.onSurface }}>Inspection</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 60 }}>
        <View style={section}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: Brand.color.onSurface }}>{inspection.productTitle}</Text>
          <Text style={{ marginTop: 4, ...body }}>{inspection.town}</Text>
          <View style={{ marginTop: 10 }}>
            {isInspected ? (
              <InspectionBadge />
            ) : (
              <Text style={{ fontWeight: "700", color: Brand.color.primary }}>
                {STATUS_LABEL[inspection.status] ?? inspection.status}
              </Text>
            )}
          </View>
          {inspection.agentName ? <Text style={{ marginTop: 8, ...body }}>Agent: {inspection.agentName}</Text> : null}
          <TouchableOpacity onPress={() => router.push(`/product/${inspection.productId}` as any)}>
            <Text style={{ marginTop: 10, fontWeight: "700", color: Brand.color.primary }}>View listing</Text>
          </TouchableOpacity>
        </View>

        {isRequester && inspection.status === "INSPECTION_REQUESTED" && inspection.feeStatus === "unpaid" && (
          <View style={section}>
            <Text style={heading}>Pay the inspection fee</Text>
            <Text style={body}>
              The inspection fee is N${INSPECTION_FEE}. EFT payment details are not yet configured. Please do not transfer money until Zama provides verified bank details.
            </Text>
            <Text style={{ marginTop: 10, ...body }}>
              Payment reference: {inspectionPaymentReference(String(id))}
            </Text>
            <Text style={{ marginTop: 10, ...body }}>
              Once Zama confirms your payment, an agent will be assigned. The fee includes the agent's transport.
            </Text>
          </View>
        )}

        {isRequester && inspection.status === "INSPECTION_REQUESTED" && inspection.feeStatus === "paid" && (
          <View style={section}>
            <Text style={heading}>Payment received</Text>
            <Text style={body}>Zama is assigning an agent to inspect this item.</Text>
          </View>
        )}

        {inspection.status === "INSPECTION_CANCELLED" && (
          <View style={section}>
            <Text style={heading}>This inspection was cancelled</Text>
            {inspection.cancelReason ? <Text style={body}>{inspection.cancelReason}</Text> : null}
            {isRequester && inspection.feeStatus === "refund_due" && (
              <Text style={{ marginTop: 8, ...body }}>Your N${INSPECTION_FEE} will be refunded by Zama.</Text>
            )}
            {isRequester && inspection.feeStatus === "refunded" && (
              <Text style={{ marginTop: 8, ...body }}>Your N${INSPECTION_FEE} has been refunded.</Text>
            )}
          </View>
        )}

        {inspection.status === "INSPECTION_EXPIRED" && (
          <View style={section}>
            <Text style={heading}>No longer valid</Text>
            <Text style={body}>The listing was changed after this inspection, so it no longer applies.</Text>
          </View>
        )}

        {showReport && inspection.report && (
          <>
            <View style={section}>
              <Text style={heading}>What the agent found</Text>
              <Text style={{ fontWeight: "700", color: Brand.color.onSurface, marginBottom: 8 }}>
                {issueSummary(inspection.report.minorIssues, inspection.report.majorIssues)}
              </Text>
              {checklist.map((item) => {
                const value = (inspection.report!.checklist[item.key] ?? "na") as CheckValue;
                return (
                  <View key={item.key} style={{ flexDirection: "row", paddingVertical: 5 }}>
                    <Text style={{ width: 24, fontWeight: "900", color: FINDING_COLOR[value] }}>{FINDING_MARK[value]}</Text>
                    <Text style={{ flex: 1, color: Brand.color.onSurface }}>{item.label}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: FINDING_COLOR[value] }}>{FINDING_LABEL[value]}</Text>
                  </View>
                );
              })}
              {inspection.report.serialNumber ? (
                <Text style={{ marginTop: 10, ...body }}>Serial number: {inspection.report.serialNumber}</Text>
              ) : null}
            </View>

            {inspection.report.notes ? (
              <View style={section}>
                <Text style={heading}>Agent's findings</Text>
                <Text style={body}>{inspection.report.notes}</Text>
              </View>
            ) : null}

            <View style={section}>
              <Text style={body}>{INSPECTION_DISCLAIMER}</Text>
            </View>

            {photoUrls.length > 0 && (
              <View style={section}>
                <Text style={heading}>Photos</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {photoUrls.map((url) => (
                    <Image key={url} source={{ uri: url }} style={{ width: 100, height: 100, borderRadius: 10 }} />
                  ))}
                </View>
              </View>
            )}
          </>
        )}

        {inspection.reportStatus === "rejected" && inspection.reviewNote && uid === inspection.agentId && (
          <View style={section}>
            <Text style={heading}>Zama asked for changes</Text>
            <Text style={body}>{inspection.reviewNote}</Text>
          </View>
        )}

        {isAdmin && inspection.reportStatus === "submitted" && inspection.status === "INSPECTION_IN_PROGRESS" && (
          <View style={section}>
            <Text style={heading}>Review this report</Text>
            <Text style={body}>
              Approving gives the listing the INSPECTED badge, whatever the findings, and pays the agent N${INSPECTION_FEE}. The badge means a report exists to read. It is not a pass.
            </Text>
            <TextInput
              value={rejectNote}
              onChangeText={setRejectNote}
              placeholder="If rejecting: what should the agent fix?"
              multiline
              style={{
                marginTop: 12,
                borderWidth: 1,
                borderColor: Brand.color.outline,
                borderRadius: 12,
                padding: 10,
                minHeight: 60,
                color: Brand.color.onSurface,
              }}
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                onPress={() => review("approve")}
                disabled={busy}
                style={{ flex: 1, height: 46, borderRadius: Brand.radius.full, backgroundColor: Brand.color.primary, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
              >
                <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Approve</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => review("reject")}
                disabled={busy}
                style={{ flex: 1, height: 46, borderRadius: Brand.radius.full, borderWidth: 1, borderColor: Brand.color.error, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
              >
                <Text style={{ color: Brand.color.error, fontWeight: "700" }}>Send back</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
