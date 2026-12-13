import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Brand } from "../../../constants/brand";
import { CHECKLISTS, FINDING_COLOR, FINDING_LABEL, STATUS_LABEL, type CheckValue, type InspectionKind } from "../../../constants/inspection";
import { auth, db } from "../../../lib/firebase";
import { manageInspectionRequest } from "../../../lib/inspectionActions";
import { uploadImageAsync } from "../../../lib/uploadImage";

type Inspection = {
  productId: string;
  productTitle: string;
  kind: InspectionKind;
  town: string;
  status: string;
  agentId?: string;
  reportStatus?: string;
  reviewNote?: string;
};
type Contacts = { sellerName: string; sellerPhone: string; requesterName: string; requesterPhone: string };

const MIN_PHOTOS = 3;
const MAX_PHOTOS = 12;

export default function AgentInspectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const uid = auth.currentUser?.uid;

  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [answers, setAnswers] = useState<Record<string, CheckValue>>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [serial, setSerial] = useState("");

  useEffect(() => {
    if (!id) return;
    const unsubInspection = onSnapshot(
      doc(db, "inspections", String(id)),
      (snap) => {
        setInspection(snap.exists() ? (snap.data() as Inspection) : null);
        setLoading(false);
      },
      () => setLoading(false)
    );
    const unsubContacts = onSnapshot(
      doc(db, "inspectionContacts", String(id)),
      (snap) => setContacts(snap.exists() ? (snap.data() as Contacts) : null),
      () => setContacts(null)
    );
    return () => {
      unsubInspection();
      unsubContacts();
    };
  }, [id]);

  const call = (phone?: string) => {
    if (phone) Linking.openURL(`tel:${phone}`).catch(() => Alert.alert("Could not start the call"));
  };

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    try {
      setBusy(true);
      await manageInspectionRequest({ action, inspectionId: String(id), ...extra });
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  // Photos are taken with the camera on site, not picked from the gallery.
  const takePhoto = async () => {
    if (photos.length >= MAX_PHOTOS) return;
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera needed", "Allow camera access to photograph the item.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]) setPhotos((current) => [...current, result.assets[0].uri]);
  };

  const submit = async () => {
    if (!inspection) return;
    const items = CHECKLISTS[inspection.kind];
    if (items.some((item) => !answers[item.key])) {
      Alert.alert("Checklist incomplete", "Answer every item (use N/A if it does not apply).");
      return;
    }
    if (!notes.trim()) {
      Alert.alert("Describe what you found", "Write a short summary of the item's condition. The buyer reads this.");
      return;
    }
    if (photos.length < MIN_PHOTOS) {
      Alert.alert("More photos needed", `Take at least ${MIN_PHOTOS} photos of the item.`);
      return;
    }

    try {
      setBusy(true);
      const stamp = Date.now();
      const paths = photos.map((_, index) => `inspection-photos/${id}/${stamp}-${index}.jpg`);
      await Promise.all(photos.map((uri, index) => uploadImageAsync(uri, paths[index])));

      await manageInspectionRequest({
        action: "submitReport",
        inspectionId: String(id),
        checklist: answers,
        notes: notes.trim(),
        serialNumber: serial.trim(),
        photos: paths,
      });
      setPhotos([]);
      setAnswers({});
      setNotes("");
    } catch (error: any) {
      Alert.alert("Could not submit", error?.message || "Check your connection and try again.");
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

  if (!inspection || inspection.agentId !== uid) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: Brand.color.background }}>
        <Text style={{ color: Brand.color.onSurfaceVariant, textAlign: "center" }}>This task is not assigned to you.</Text>
      </View>
    );
  }

  const card = { backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: Brand.radius.xxl, padding: 16, marginBottom: 14 } as const;
  const heading = { fontWeight: "800", fontSize: 16, color: Brand.color.onSurface, marginBottom: 8 } as const;
  const muted = { color: Brand.color.onSurfaceVariant, lineHeight: 20 } as const;
  const input = { borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 12, padding: 10, color: Brand.color.onSurface } as const;

  const inProgress = inspection.status === "INSPECTION_IN_PROGRESS" && inspection.reportStatus !== "submitted";
  const items = CHECKLISTS[inspection.kind] ?? [];

  const chip = (itemKey: string, value: CheckValue, label: string, color: string) => {
    const selected = answers[itemKey] === value;
    return (
      <TouchableOpacity
        key={value}
        onPress={() => setAnswers((current) => ({ ...current, [itemKey]: value }))}
        style={{
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: Brand.radius.full,
          borderWidth: 1,
          borderColor: selected ? color : Brand.color.outline,
          backgroundColor: selected ? color : "transparent",
        }}
      >
        <Text style={{ color: selected ? Brand.color.surfaceContainerLowest : Brand.color.onSurface, fontWeight: "700", fontSize: 12 }}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 55, paddingHorizontal: Brand.spacing.containerMargin, paddingBottom: 14, backgroundColor: Brand.color.surfaceContainerLowest }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: "800", color: Brand.color.onSurface }}>Inspection task</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: Brand.spacing.containerMargin, paddingBottom: 80 }}>
        <View style={card}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: Brand.color.onSurface }}>{inspection.productTitle}</Text>
          <Text style={{ marginTop: 4, ...muted }}>{inspection.town}</Text>
          <Text style={{ marginTop: 6, fontWeight: "700", color: Brand.color.primary }}>{STATUS_LABEL[inspection.status] ?? inspection.status}</Text>
          <TouchableOpacity onPress={() => router.push(`/product/${inspection.productId}` as any)}>
            <Text style={{ marginTop: 8, fontWeight: "700", color: Brand.color.primary }}>View the listing</Text>
          </TouchableOpacity>
        </View>

        {contacts && (
          <View style={card}>
            <Text style={heading}>Who to contact</Text>
            {[
              { label: "Seller", name: contacts.sellerName, phone: contacts.sellerPhone },
              { label: "Buyer who asked", name: contacts.requesterName, phone: contacts.requesterPhone },
            ].map((person) => (
              <View key={person.label} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 6 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: Brand.color.onSurface }}>{person.label}{person.name ? `: ${person.name}` : ""}</Text>
                  <Text style={muted}>{person.phone || "No phone number on file"}</Text>
                </View>
                {person.phone ? (
                  <TouchableOpacity onPress={() => call(person.phone)}>
                    <Ionicons name="call" size={22} color={Brand.color.primary} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </View>
        )}

        {inspection.status === "AGENT_ASSIGNED" && (
          <View style={card}>
            {inspection.reportStatus === "rejected" && inspection.reviewNote ? (
              <>
                <Text style={{ ...heading, color: Brand.color.error }}>Zama asked for changes</Text>
                <Text style={{ ...muted, marginBottom: 10 }}>{inspection.reviewNote}</Text>
              </>
            ) : null}
            <Text style={muted}>Contact the seller, agree a time, then start the inspection when you are with the item.</Text>
            <TouchableOpacity
              onPress={() => act("startInspection")}
              disabled={busy}
              style={{ marginTop: 14, height: 46, borderRadius: Brand.radius.full, backgroundColor: Brand.color.primary, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
            >
              {busy ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={{ color: Brand.color.onPrimary, fontWeight: "700" }}>Start inspection</Text>}
            </TouchableOpacity>
          </View>
        )}

        {inProgress && (
          <>
            <View style={card}>
              <Text style={heading}>Checklist</Text>
              {items.map((item) => (
                <View key={item.key} style={{ paddingVertical: 8 }}>
                  <Text style={{ color: Brand.color.onSurface, marginBottom: 6 }}>{item.label}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {(["as_described", "minor_issue", "major_issue", "na"] as CheckValue[]).map((value) =>
                      chip(item.key, value, FINDING_LABEL[value], FINDING_COLOR[value])
                    )}
                  </View>
                </View>
              ))}
            </View>

            {inspection.kind === "device" && (
              <View style={card}>
                <Text style={heading}>Serial number / IMEI (optional)</Text>
                <TextInput value={serial} onChangeText={setSerial} placeholder="Serial number or IMEI" style={input} maxLength={64} />
              </View>
            )}

            <View style={card}>
              <Text style={heading}>Your findings</Text>
              <Text style={{ ...muted, marginBottom: 8 }}>
                Describe the item's condition as you found it, in plain words. There is no pass or fail: the buyer reads this and decides for themselves.
              </Text>
              <TextInput value={notes} onChangeText={setNotes} placeholder="For example: works well, two scratches on the back, battery drains quickly." multiline maxLength={1000} style={{ ...input, minHeight: 100 }} />
            </View>

            <View style={card}>
              <Text style={heading}>Photos ({photos.length}/{MAX_PHOTOS}, at least {MIN_PHOTOS})</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {photos.map((uri, index) => (
                  <TouchableOpacity key={uri} onPress={() => setPhotos((current) => current.filter((_, i) => i !== index))}>
                    <Image source={{ uri }} style={{ width: 90, height: 90, borderRadius: 10 }} />
                    <View style={{ position: "absolute", top: 4, right: 4, backgroundColor: "#000a", borderRadius: 10 }}>
                      <Ionicons name="close" size={16} color={Brand.color.surfaceContainerLowest} />
                    </View>
                  </TouchableOpacity>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <TouchableOpacity onPress={takePhoto} style={{ width: 90, height: 90, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: Brand.color.outline, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="camera" size={26} color={Brand.color.primary} />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <TouchableOpacity
              onPress={submit}
              disabled={busy}
              style={{ height: 50, borderRadius: Brand.radius.full, backgroundColor: Brand.color.primary, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
            >
              {busy ? <ActivityIndicator color={Brand.color.onPrimary} /> : <Text style={{ color: Brand.color.onPrimary, fontWeight: "800" }}>Submit report</Text>}
            </TouchableOpacity>
          </>
        )}

        {inspection.reportStatus === "submitted" && inspection.status === "INSPECTION_IN_PROGRESS" && (
          <View style={card}>
            <Text style={heading}>Report submitted</Text>
            <Text style={muted}>Zama is reviewing your report. You are paid once it is approved.</Text>
            <TouchableOpacity onPress={() => router.push(`/inspection/${id}` as any)}>
              <Text style={{ marginTop: 10, fontWeight: "700", color: Brand.color.primary }}>View what you submitted</Text>
            </TouchableOpacity>
          </View>
        )}

        {inspection.status === "INSPECTED" && (
          <View style={card}>
            <Text style={heading}>{STATUS_LABEL[inspection.status]}</Text>
            <Text style={muted}>Approved by Zama. Your N$50 fee has been added to your earnings.</Text>
            <TouchableOpacity onPress={() => router.push(`/inspection/${id}` as any)}>
              <Text style={{ marginTop: 10, fontWeight: "700", color: Brand.color.primary }}>View the report</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
