import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { INSPECTION_FEE, STATUS_LABEL, inspectionPaymentReference } from "../../constants/inspection";
import { useRoles } from "../../hooks/useRoles";
import { db } from "../../lib/firebase";
import { manageInspectionRequest } from "../../lib/inspectionActions";

type Inspection = {
  id: string;
  productTitle: string;
  town: string;
  status: string;
  feeStatus: string;
  sellerId: string;
  requesterId: string;
  agentId?: string;
  agentName?: string;
  reportStatus?: string;
};
type Agent = { id: string; name: string; towns: string[]; status: string; idVerified: boolean };

const OPEN = ["INSPECTION_REQUESTED", "AGENT_ASSIGNED", "INSPECTION_IN_PROGRESS"];
const card = { backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: Brand.radius.xxl, padding: 16, marginBottom: 14 } as const;
const input = { borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 12, paddingHorizontal: 12, height: 44, marginTop: 10, color: Brand.color.onSurface } as const;

function Row({ inspection, agents }: { inspection: Inspection; agents: Agent[] }) {
  const router = useRouter();
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    try {
      setBusy(true);
      await manageInspectionRequest({ action, inspectionId: inspection.id, ...extra });
      setReference("");
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Could not save that.");
    } finally {
      setBusy(false);
    }
  };

  const small = (label: string, onPress: () => void, danger = false) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      disabled={busy}
      style={{ paddingHorizontal: 14, height: 38, borderRadius: Brand.radius.full, borderWidth: 1, borderColor: danger ? Brand.color.error : Brand.color.primary, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
    >
      <Text style={{ color: danger ? Brand.color.error : Brand.color.primary, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </TouchableOpacity>
  );

  const cancel = () =>
    Alert.alert("Cancel this inspection?", inspection.feeStatus === "paid" ? "The buyer's fee will be marked as due for a refund." : "This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      { text: "Cancel inspection", style: "destructive", onPress: () => act("cancelInspection", { reason: "Cancelled by Zama" }) },
    ]);

  // Agents who could take this job: active, ID verified, covering the town,
  // and not the seller or the buyer.
  const eligible = agents.filter(
    (a) => a.status === "active" && a.idVerified && a.towns?.includes(inspection.town) && a.id !== inspection.sellerId && a.id !== inspection.requesterId
  );
  const open = OPEN.includes(inspection.status);
  const needsPayment = inspection.status === "INSPECTION_REQUESTED" && inspection.feeStatus === "unpaid";
  const canAssign = open && inspection.feeStatus === "paid" && inspection.reportStatus !== "submitted";
  const refundDue = inspection.feeStatus === "refund_due";

  return (
    <View style={card}>
      <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>{inspection.productTitle}</Text>
      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>{inspection.town}</Text>
      <Text style={{ marginTop: 6, fontWeight: "700", color: Brand.color.primary }}>
        {STATUS_LABEL[inspection.status] ?? inspection.status}
        {inspection.agentName ? ` · ${inspection.agentName}` : ""}
      </Text>

      {needsPayment && (
        <>
          <Text style={{ marginTop: 8, color: Brand.color.onSurfaceVariant }}>
            Waiting for the buyer's N${INSPECTION_FEE}. Their reference should be {inspectionPaymentReference(inspection.id)}.
          </Text>
          <TextInput value={reference} onChangeText={setReference} placeholder="Bank reference of the payment" style={input} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            {small("Confirm payment received", () => (reference.trim() ? act("confirmFee", { reference: reference.trim() }) : Alert.alert("Enter the bank reference")))}
          </View>
        </>
      )}

      {canAssign && (
        <View style={{ marginTop: 10 }}>
          <Text style={{ color: Brand.color.onSurfaceVariant }}>
            {inspection.agentId ? "Reassign to:" : "Assign an agent:"}
          </Text>
          {eligible.length === 0 ? (
            <Text style={{ marginTop: 6, color: Brand.color.error }}>No verified, active agent covers {inspection.town}.</Text>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {eligible.map((agent) => small(agent.name, () => act("assignAgent", { agentId: agent.id })))}
            </View>
          )}
        </View>
      )}

      {inspection.reportStatus === "submitted" && inspection.status === "INSPECTION_IN_PROGRESS" && (
        <View style={{ marginTop: 12 }}>{small("Review the report", () => router.push(`/inspection/${inspection.id}` as any))}</View>
      )}

      {refundDue && (
        <>
          <Text style={{ marginTop: 8, color: Brand.color.error }}>Refund N${INSPECTION_FEE} to the buyer, then record it.</Text>
          <TextInput value={reference} onChangeText={setReference} placeholder="Bank reference of the refund" style={input} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            {small("Mark refunded", () => (reference.trim() ? act("markFeeRefunded", { reference: reference.trim() }) : Alert.alert("Enter the bank reference")))}
          </View>
        </>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        {small("Details", () => router.push(`/inspection/${inspection.id}` as any))}
        {open && small("Cancel", cancel, true)}
      </View>
    </View>
  );
}

export default function AdminInspectionsScreen() {
  const router = useRouter();
  const { isAdmin, loading } = useRoles();
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubInspections = onSnapshot(
      collection(db, "inspections"),
      (snap) => setInspections(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Inspection, "id">) })).sort((a, b) => ((b as any).createdAt ?? 0) - ((a as any).createdAt ?? 0))),
      () => setInspections([])
    );
    const unsubAgents = onSnapshot(
      collection(db, "agents"),
      (snap) => setAgents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Agent, "id">) }))),
      () => setAgents([])
    );
    return () => {
      unsubInspections();
      unsubAgents();
    };
  }, [isAdmin]);

  if (loading) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}><ActivityIndicator /></View>;
  }
  if (!isAdmin) {
    return (
      <View style={{ flex: 1, backgroundColor: Brand.color.background, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Ionicons name="lock-closed-outline" size={40} color={Brand.color.outline} />
        <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant, textAlign: "center" }}>You don't have access to this page.</Text>
      </View>
    );
  }

  const needsAction = (i: Inspection) =>
    (i.status === "INSPECTION_REQUESTED") ||
    (OPEN.includes(i.status) && i.reportStatus === "submitted") ||
    i.feeStatus === "refund_due" ||
    i.status === "AGENT_ASSIGNED" ||
    i.status === "INSPECTION_IN_PROGRESS";
  const active = inspections.filter(needsAction);
  const history = inspections.filter((i) => !needsAction(i)).slice(0, 20);

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 55, paddingHorizontal: Brand.spacing.containerMargin, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: "800", color: Brand.color.onSurface }}>Inspections</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 60 }}>
        <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginBottom: 10 }}>In progress ({active.length})</Text>
        {active.length === 0 && <Text style={{ color: Brand.color.onSurfaceVariant, marginBottom: 14 }}>No inspections need attention.</Text>}
        {active.map((inspection) => (
          <Row key={inspection.id} inspection={inspection} agents={agents} />
        ))}

        {history.length > 0 && (
          <>
            <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginTop: 10, marginBottom: 10 }}>History</Text>
            {history.map((inspection) => (
              <Row key={inspection.id} inspection={inspection} agents={agents} />
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
