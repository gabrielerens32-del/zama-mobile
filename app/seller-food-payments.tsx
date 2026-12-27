import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../context/AuthContext";
import { Brand } from "../constants/brand";

type Method = "Pay2Cell" | "EasyWallet" | "BlueVoucher" | "EFT";
type Config = { enabled: boolean; number?: string; bankName?: string; accountName?: string; accountNumber?: string; branchCode?: string };
const defaults: Record<Method, Config> = {
  Pay2Cell: { enabled: false, number: "" },
  EasyWallet: { enabled: false, number: "" },
  BlueVoucher: { enabled: false, number: "" },
  EFT: { enabled: false, bankName: "", accountName: "", accountNumber: "", branchCode: "" },
};

export default function SellerFoodPaymentsScreen() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [methods, setMethods] = useState<Record<Method, Config>>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!uid || user?.isAnonymous) { setLoading(false); return; }
      try {
        const snap = await getDoc(doc(db, "foodSellerPaymentProfiles", uid));
        if (active && snap.exists()) {
          const saved = snap.data().methods || {};
          setMethods({
            Pay2Cell: { ...defaults.Pay2Cell, ...saved.Pay2Cell },
            EasyWallet: { ...defaults.EasyWallet, ...saved.EasyWallet },
            BlueVoucher: { ...defaults.BlueVoucher, ...saved.BlueVoucher },
            EFT: { ...defaults.EFT, ...saved.EFT },
          });
        }
      } catch { if (active) Alert.alert("Load failed", "Could not load your payment settings."); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [uid]);

  const change = (method: Method, field: string, value: string | boolean) =>
    setMethods(current => ({ ...current, [method]: { ...current[method], [field]: value } }));

  const save = async () => {
    if (!uid || auth.currentUser?.isAnonymous) return;
    const enabled = (Object.keys(methods) as Method[]).filter(key => methods[key].enabled);
    if (!enabled.length) { Alert.alert("No methods enabled", "Enable at least one method, or keep Cash as your only option."); return; }
    for (const key of enabled) {
      const item = methods[key];
      if (key === "EFT" ? (!item.bankName?.trim() || !item.accountName?.trim() || !item.accountNumber?.trim()) : !item.number?.trim()) {
        Alert.alert("Incomplete details", "Complete the receiving details for every enabled method.");
        return;
      }
    }
    try {
      setSaving(true);
      await setDoc(doc(db, "foodSellerPaymentProfiles", uid), { sellerId: uid, methods, updatedAt: Date.now() });
      Alert.alert("Saved", "Your payment details are private and are shown to the buyer only after an order is placed.");
    } catch { Alert.alert("Save failed", "Please check your connection and try again."); }
    finally { setSaving(false); }
  };

  const card = (key: Method, title: string, hint: string) => (
    <View style={styles.card} key={key}>
      <View style={styles.header}>
        <Text style={styles.methodTitle}>{title}</Text>
        <TouchableOpacity style={[styles.toggle, methods[key].enabled && styles.enabled]} onPress={() => change(key, "enabled", !methods[key].enabled)}>
          <Text style={[styles.toggleText, methods[key].enabled && styles.enabledText]}>{methods[key].enabled ? "Enabled" : "Off"}</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.hint}>{hint}</Text>
      {methods[key].enabled && (key === "EFT" ? <>
        <TextInput style={styles.input} placeholder="Bank name" value={methods.EFT.bankName} onChangeText={v => change("EFT", "bankName", v)} />
        <TextInput style={styles.input} placeholder="Account holder name" value={methods.EFT.accountName} onChangeText={v => change("EFT", "accountName", v)} />
        <TextInput style={styles.input} placeholder="Account number" keyboardType="number-pad" value={methods.EFT.accountNumber} onChangeText={v => change("EFT", "accountNumber", v)} />
        <TextInput style={styles.input} placeholder="Branch code (optional)" value={methods.EFT.branchCode} onChangeText={v => change("EFT", "branchCode", v)} />
      </> : <TextInput style={styles.input} placeholder="Your receiving mobile number" keyboardType="phone-pad" value={methods[key].number} onChangeText={v => change(key, "number", v)} />)}
    </View>
  );

  if (!uid || auth.currentUser?.isAnonymous) return <View style={styles.center}><Text style={styles.title}>Seller account required</Text><Text style={styles.hint}>Sign in to manage your Food payment details.</Text><TouchableOpacity style={styles.save} onPress={() => router.push("/auth/login")}><Text style={styles.saveText}>Sign in</Text></TouchableOpacity></View>;
  return <ScrollView style={styles.container} contentContainerStyle={styles.content}>
    <Text style={styles.title}>Food payment methods</Text>
    <Text style={styles.intro}>Add the numbers or bank details where you want customers to pay you directly. Your details stay private and are shown only to you and the buyer after an order is placed. Food has 0% Zama commission and no escrow.</Text>
    {loading ? <Text style={styles.hint}>Loading…</Text> : <>
      {card("Pay2Cell", "Pay2Cell", "Add the mobile number that receives your Pay2Cell payments.")}
      {card("EasyWallet", "EasyWallet", "Add your EasyWallet receiving number.")}
      {card("BlueVoucher", "BlueVoucher", "Add the mobile number used for BlueVoucher payments or redemption.")}
      {card("EFT", "Bank EFT", "Add the bank account where customers can transfer payment.")}
      <View style={styles.card}><Text style={styles.methodTitle}>Cash</Text><Text style={styles.hint}>Cash is always available. Buyers pay you directly on collection or delivery.</Text></View>
      <TouchableOpacity disabled={saving} style={styles.save} onPress={save}><Text style={styles.saveText}>{saving ? "Saving…" : "Save payment settings"}</Text></TouchableOpacity>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Brand.color.surfaceContainerLowest },
  content: { padding: 20, paddingTop: 54, paddingBottom: 48 },
  center: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: Brand.color.surfaceContainerLowest },
  title: { fontSize: 27, fontWeight: "800", color: Brand.color.onSurface, marginBottom: 12 },
  intro: { color: Brand.color.onSurfaceVariant, lineHeight: 21, marginBottom: 20 },
  card: { backgroundColor: Brand.color.surfaceContainer, borderRadius: 14, padding: 16, marginBottom: 14 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  methodTitle: { fontSize: 18, fontWeight: "700", color: Brand.color.onSurface },
  hint: { color: Brand.color.onSurfaceVariant, lineHeight: 19, marginTop: 7 },
  toggle: { borderWidth: 1, borderColor: Brand.color.outline, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 7 },
  enabled: { backgroundColor: Brand.color.primary, borderColor: Brand.color.primary },
  toggleText: { color: Brand.color.onSurface, fontWeight: "700" },
  enabledText: { color: Brand.color.surfaceContainerLowest },
  input: { backgroundColor: Brand.color.surfaceContainerLowest, borderRadius: 10, paddingHorizontal: 13, height: 48, marginTop: 11, color: Brand.color.onSurface },
  save: { backgroundColor: Brand.color.primary, borderRadius: 12, padding: 17, alignItems: "center", marginTop: 4 },
  saveText: { color: Brand.color.surfaceContainerLowest, fontSize: 16, fontWeight: "800" },
});