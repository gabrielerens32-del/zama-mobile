import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useSellerWallet,
  type WalletEntry,
} from '../context/SellerWalletContext';
import { auth } from '../lib/firebase';
import { Brand } from "../constants/brand";

const money = (value: number) =>
  `N$ ${Math.abs(value).toFixed(2)}`;

// One readable line per ledger entry.
function describe(entry: WalletEntry): {
  title: string;
  amount: string;
  color: string;
} {
  const green = Brand.color.success;
  const red = Brand.color.error;
  const grey = Brand.color.onSurfaceVariant;

  switch (entry.type) {
    case 'sale_pending':
      return {
        title: 'Online sale (held until released)',
        amount: `+${money(entry.pendingDelta)}`,
        color: grey,
      };
    case 'escrow_release':
      return {
        title: 'Sale released to your balance',
        amount: `+${money(entry.balanceDelta)}`,
        color: green,
      };
    case 'food_cash_commission':
      return {
        title: 'Legacy food commission entry',
        amount: `+${money(entry.debtDelta)} owed`,
        color: red,
      };
    case 'inspection_fee':
      return {
        title: 'Inspection fee',
        amount: `+${money(entry.balanceDelta)}`,
        color: green,
      };
    case 'agent_share_pending':
      return {
        title: 'Commission share (pending until Zama collects the commission)',
        amount: `${money(entry.pendingDelta)} pending`,
        color: grey,
      };
    case 'agent_share_release':
      return {
        title: 'Commission share released',
        amount: `+${money(entry.balanceDelta)}`,
        color: green,
      };
    case 'sale_cash_commission':
      return {
        title: 'Cash sale commission',
        amount: `+${money(entry.debtDelta)} owed`,
        color: red,
      };
    case 'debt_offset':
      return {
        title: 'Commission paid from your balance',
        amount: `-${money(entry.debtDelta)} owed`,
        color: green,
      };
    case 'debt_payment':
      return {
        title: `Commission payment recorded${entry.reference ? ` (${entry.reference})` : ''}`,
        amount: `-${money(entry.debtDelta)} owed`,
        color: green,
      };
    case 'payout':
      return {
        title: `Payout${entry.reference ? ` (${entry.reference})` : ''}`,
        amount: `-${money(entry.balanceDelta)}`,
        color: grey,
      };
    default:
      return { title: entry.type, amount: '', color: grey };
  }
}

export default function SellerWalletScreen() {
  const { wallet, entries, loading } = useSellerWallet();

  const uid = auth.currentUser?.uid || '';
  const paymentReference = `ZAMA-DEBT-${uid.slice(-6).toUpperCase()}`;

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 60 }}
    >
      <Text style={styles.title}>Seller Wallet</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Available Balance</Text>
        <Text style={styles.balance}>N$ {wallet.balance.toFixed(2)}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Pending</Text>
        <Text style={styles.sales}>N$ {wallet.pending.toFixed(2)}</Text>
        <Text style={styles.note}>
          Online sales are held until the buyer has authorised the release and Zama pays it into your balance. Agent commission shares stay pending until Zama has collected the commission.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Commission you owe Zama</Text>
        <Text style={styles.debt}>N$ {wallet.debt.toFixed(2)}</Text>
        {wallet.debt > 0 && (
          <Text style={styles.note}>
            Pay by EFT and quote reference {paymentReference}. Zama will
            confirm your payment and update this amount. It is also taken
            automatically from your next released online sale.
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Total Sales</Text>
        <Text style={styles.sales}>N$ {wallet.totalSales.toFixed(2)}</Text>
      </View>

      <Text style={styles.sectionTitle}>Recent activity</Text>

      {entries.length === 0 ? (
        <Text style={styles.note}>
          Nothing yet. Completed sales will appear here.
        </Text>
      ) : (
        entries.map((entry) => {
          const line = describe(entry);
          return (
            <View key={entry.id} style={styles.row}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.rowTitle}>{line.title}</Text>
                <Text style={styles.rowDate}>
                  {entry.createdAt
                    ? new Date(entry.createdAt).toLocaleDateString()
                    : ''}
                </Text>
              </View>
              <Text style={[styles.rowAmount, { color: line.color }]}>
                {line.amount}
              </Text>
            </View>
          );
        })
      )}

      <View style={styles.infoBox}>
        <Text style={styles.info}>
          • Online (EFT) sales are held, then released to your balance by Zama.
        </Text>
        <Text style={styles.info}>
          • Cash sales are recorded in Zama. Standard marketplace sales carry 15% commission; food orders carry 0% commission.
        </Text>
        <Text style={styles.info}>
          • Anything you owe is taken from your balance before it is paid out.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Brand.color.surfaceContainerLowest,
    padding: 20,
    paddingTop: 60,
  },

  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 30,
  },

  card: {
    backgroundColor: Brand.color.surfaceContainerLowest,
    borderRadius: 18,
    padding: 20,
    elevation: 5,
    marginBottom: 20,
  },

  label: {
    color: Brand.color.onSurfaceVariant,
    fontSize: 16,
  },

  balance: {
    fontSize: 34,
    fontWeight: 'bold',
    color: Brand.color.success,
    marginTop: 10,
  },

  debt: {
    fontSize: 34,
    fontWeight: 'bold',
    color: Brand.color.error,
    marginTop: 10,
  },

  sales: {
    fontSize: 34,
    fontWeight: 'bold',
    color: Brand.color.primary,
    marginTop: 10,
  },



  note: {
    color: Brand.color.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 10,
    marginBottom: 12,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Brand.color.outlineVariant,
  },

  rowTitle: {
    fontSize: 15,
    color: Brand.color.onSurface,
  },

  rowDate: {
    fontSize: 12,
    color: Brand.color.outline,
    marginTop: 2,
  },

  rowAmount: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  infoBox: {
    marginTop: 35,
    backgroundColor: Brand.color.surfaceContainerLow,
    borderRadius: 16,
    padding: 18,
  },

  info: {
    fontSize: 15,
    color: Brand.color.onSurfaceVariant,
    marginBottom: 12,
    lineHeight: 22,
  },
});