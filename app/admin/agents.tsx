import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

import { Brand } from "../../constants/brand";
import { LOCATION_OPTIONS } from "../../constants/locations";
import { useRoles } from "../../hooks/useRoles";
import { db } from "../../lib/firebase";
import { manageAgentRequest } from "../../lib/inspectionActions";

type Agent = {
  id: string;
  name: string;
  phone: string;
  towns: string[];
  status: "active" | "suspended" | "inactive";
  idVerified: boolean;
};

const card = { backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: Brand.radius.xxl, padding: 16, marginBottom: 14 } as const;
const input = { borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 12, paddingHorizontal: 12, height: 44, marginTop: 10, color: Brand.color.onSurface } as const;

function TownChips({ selected, onToggle }: { selected: string[]; onToggle: (town: string) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
      {LOCATION_OPTIONS.map((town) => {
        const on = selected.includes(town);
        return (
          <TouchableOpacity
            key={town}
            onPress={() => onToggle(town)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: Brand.radius.full,
              borderWidth: 1,
              borderColor: on ? Brand.color.primary : Brand.color.outline,
              backgroundColor: on ? Brand.color.primary : "transparent",
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: on ? Brand.color.onPrimary : Brand.color.onSurface }}>{town}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const toggle = (list: string[], town: string) => (list.includes(town) ? list.filter((t) => t !== town) : [...list, town]);

function AgentCard({ agent }: { agent: Agent }) {
  const [towns, setTowns] = useState(agent.towns || []);
  const [busy, setBusy] = useState(false);
  const changed = towns.slice().sort().join("|") !== (agent.towns || []).slice().sort().join("|");

  const run = async (payload: Record<string, unknown>) => {
    try {
      setBusy(true);
      await manageAgentRequest({ agentId: agent.id, ...payload });
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Could not save that.");
    } finally {
      setBusy(false);
    }
  };

  const button = (label: string, onPress: () => void, danger = false) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy}
      style={{ paddingHorizontal: 14, height: 38, borderRadius: Brand.radius.full, borderWidth: 1, borderColor: danger ? Brand.color.error : Brand.color.primary, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
    >
      <Text style={{ color: danger ? Brand.color.error : Brand.color.primary, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={card}>
      <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>{agent.name}</Text>
      <Text style={{ marginTop: 2, color: Brand.color.onSurfaceVariant }}>{agent.phone || "No phone"}</Text>
      <Text style={{ marginTop: 6, fontWeight: "700", color: agent.status === "active" ? Brand.color.success : Brand.color.error }}>
        {agent.status.toUpperCase()} · ID {agent.idVerified ? "verified" : "NOT verified"}
      </Text>

      <TownChips selected={towns} onToggle={(town) => setTowns((current) => toggle(current, town))} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        {changed && towns.length > 0 && button("Save towns", () => run({ action: "updateAgent", towns }))}
        {button(agent.idVerified ? "Remove ID verification" : "Mark ID verified", () =>
          Alert.alert(
            agent.idVerified ? "Remove verification?" : "Mark ID as verified?",
            agent.idVerified ? "This agent can no longer be assigned." : "Only confirm after you have checked this person's identity in person.",
            [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: () => run({ action: "verifyAgentId", verified: !agent.idVerified }) }]
          )
        )}
        {agent.status === "active"
          ? button("Suspend", () => run({ action: "setAgentStatus", status: "suspended" }), true)
          : button("Activate", () => run({ action: "setAgentStatus", status: "active" }))}
      </View>
    </View>
  );
}

export default function AdminAgentsScreen() {
  const router = useRouter();
  const { isAdmin, loading } = useRoles();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [towns, setTowns] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    return onSnapshot(
      collection(db, "agents"),
      (snap) => setAgents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Agent, "id">) })).sort((a, b) => a.name.localeCompare(b.name))),
      () => setAgents([])
    );
  }, [isAdmin]);

  const addAgent = async () => {
    if (!identifier.trim() || !name.trim() || towns.length === 0) {
      Alert.alert("Missing details", "Enter their registered email or phone number, their name, and at least one town.");
      return;
    }
    try {
      setAdding(true);
      await manageAgentRequest({ action: "addAgent", identifier: identifier.trim(), name: name.trim(), towns });
      setIdentifier("");
      setName("");
      setTowns([]);
      Alert.alert("Agent added", "Mark their ID as verified once you have checked it, then they can be assigned.");
    } catch (error: any) {
      Alert.alert("Could not add agent", error?.message || "Please try again.");
    } finally {
      setAdding(false);
    }
  };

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

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 55, paddingHorizontal: Brand.spacing.containerMargin, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: "800", color: Brand.color.onSurface }}>Zama Agents</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 60 }}>
        <View style={card}>
          <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface }}>Add an agent</Text>
          <Text style={{ marginTop: 4, color: Brand.color.onSurfaceVariant, lineHeight: 20 }}>
            The person must already have a Zama account. Find them by the email or phone number they registered with.
          </Text>
          <TextInput value={identifier} onChangeText={setIdentifier} placeholder="Email or phone (+264…)" autoCapitalize="none" style={input} />
          <TextInput value={name} onChangeText={setName} placeholder="Full name" style={input} />
          <Text style={{ marginTop: 12, color: Brand.color.onSurfaceVariant }}>Towns they cover</Text>
          <TownChips selected={towns} onToggle={(town) => setTowns((current) => toggle(current, town))} />
          <TouchableOpacity
            onPress={addAgent}
            disabled={adding}
            style={{ marginTop: 16, height: 46, borderRadius: Brand.radius.full, backgroundColor: Brand.color.primary, alignItems: "center", justifyContent: "center", opacity: adding ? 0.6 : 1 }}
          >
            {adding ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Add agent</Text>}
          </TouchableOpacity>
        </View>

        <Text style={{ fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginBottom: 10 }}>Agents ({agents.length})</Text>
        {agents.length === 0 && <Text style={{ color: Brand.color.onSurfaceVariant }}>No agents yet.</Text>}
        {agents.map((agent) => (
          <AgentCard key={agent.id + agent.towns.join()} agent={agent} />
        ))}
      </ScrollView>
    </View>
  );
}
