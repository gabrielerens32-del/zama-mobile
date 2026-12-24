import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { STATUS_LABEL } from "../../constants/inspection";
import { auth, db } from "../../lib/firebase";

type Agent = { name: string; towns: string[]; status: string; idVerified: boolean };
type Task = { id: string; productTitle: string; town: string; status: string; reportStatus?: string };

const OPEN = ["AGENT_ASSIGNED", "INSPECTION_IN_PROGRESS"];

export default function AgentDashboardScreen() {
  const router = useRouter();
  const uid = auth.currentUser?.uid;

  const [agent, setAgent] = useState<Agent | null | undefined>(undefined);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [balance, setBalance] = useState(0);

  useEffect(() => {
    if (!uid) return;

    const unsubAgent = onSnapshot(
      doc(db, "agents", uid),
      (snap) => setAgent(snap.exists() ? (snap.data() as Agent) : null),
      () => setAgent(null)
    );
    const unsubTasks = onSnapshot(
      query(collection(db, "inspections"), where("agentId", "==", uid)),
      (snap) =>
        setTasks(
          snap.docs.map((d) => ({
            id: d.id,
            productTitle: d.data().productTitle,
            town: d.data().town,
            status: d.data().status,
            reportStatus: d.data().reportStatus,
          }))
        ),
      () => setTasks([])
    );
    const unsubWallet = onSnapshot(
      doc(db, "sellerWallets", uid),
      (snap) => setBalance(Number(snap.data()?.balanceCents || 0) / 100),
      () => setBalance(0)
    );
    return () => {
      unsubAgent();
      unsubTasks();
      unsubWallet();
    };
  }, [uid]);

  if (agent === undefined) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Brand.color.background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!agent) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: Brand.color.background }}>
        <Ionicons name="lock-closed-outline" size={40} color={Brand.color.outline} />
        <Text style={{ marginTop: 12, textAlign: "center", color: Brand.color.onSurfaceVariant }}>
          You are not a Zama Agent. Agents are added by Zama.
        </Text>
      </View>
    );
  }

  const open = tasks.filter((t) => OPEN.includes(t.status));
  const done = tasks.filter((t) => !OPEN.includes(t.status));
  const card = { backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: Brand.radius.xxl, padding: 16, marginBottom: 12 } as const;

  const taskCard = (task: Task) => (
    <TouchableOpacity key={task.id} style={card} onPress={() => router.push(`/agent/inspection/${task.id}` as any)}>
      <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>{task.productTitle}</Text>
      <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant }}>{task.town}</Text>
      <Text style={{ marginTop: 6, fontWeight: "700", color: Brand.color.primary }}>
        {task.reportStatus === "submitted" ? "Waiting for Zama review" : task.reportStatus === "rejected" ? "Changes requested" : STATUS_LABEL[task.status] ?? task.status}
      </Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: Brand.color.background }} contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingTop: 60, paddingBottom: 60 }}>
      <TouchableOpacity onPress={() => router.back()} style={{ marginBottom: 10 }}>
        <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
      </TouchableOpacity>
      <Text style={{ fontSize: 24, fontWeight: "900", color: Brand.color.onSurface }}>Agent dashboard</Text>
      <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant }}>
        {agent.name} · {agent.towns?.join(", ")}
      </Text>

      {agent.status !== "active" && (
        <View style={{ ...card, marginTop: 16, borderWidth: 1, borderColor: Brand.color.error }}>
          <Text style={{ fontWeight: "700", color: Brand.color.error }}>Your agent account is {agent.status}.</Text>
          <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant }}>You cannot start or submit inspections. Contact Zama.</Text>
        </View>
      )}

      <TouchableOpacity style={{ ...card, marginTop: 16 }} onPress={() => router.push("/seller-wallet" as any)}>
        <Text style={{ color: Brand.color.onSurfaceVariant }}>Earnings available</Text>
        <Text style={{ marginTop: 4, fontSize: 28, fontWeight: "900", color: Brand.color.primary }}>N$ {balance.toFixed(2)}</Text>
        <Text style={{ marginTop: 4, color: Brand.color.primary, fontWeight: "700" }}>See payment history</Text>
      </TouchableOpacity>

      <Text style={{ fontWeight: "800", fontSize: 16, marginTop: 8, marginBottom: 10, color: Brand.color.onSurface }}>
        Your tasks ({open.length})
      </Text>
      {open.length === 0 && <Text style={{ color: Brand.color.onSurfaceVariant, marginBottom: 12 }}>Nothing assigned right now.</Text>}
      {open.map(taskCard)}

      {done.length > 0 && (
        <>
          <Text style={{ fontWeight: "800", fontSize: 16, marginTop: 12, marginBottom: 10, color: Brand.color.onSurface }}>History</Text>
          {done.map(taskCard)}
        </>
      )}
    </ScrollView>
  );
}
