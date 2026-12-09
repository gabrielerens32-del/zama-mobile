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

const money = (value: number) =>
  `N$ ${Math.abs(value).toFixed(2)}`;

// One readable line per ledger entry.
function describe(entry: WalletEntry): {
  title: string;
  amount: string;
  color: string;
} {
  const green = '#4CAF50';
  const red = '#ff3b30';
  const grey = '#666';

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
        <Text style={styles.label}>Waiting to be released</Text>
        <Text style={styles.sales}>N$ {wallet.pending.toFixed(2)}</Text>
        <Text style={styles.note}>
          Online sales are held until Zama releases them to your balance.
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
          • Cash sales add Zama's commission to the amount you owe.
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
    backgroundColor: '#fff',
    padding: 20,
    paddingTop: 60,
  },

  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 30,
  },

  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 20,
    elevation: 5,
    marginBottom: 20,
  },

  label: {
    color: '#666',
    fontSize: 16,
  },

  balance: {
    fontSize: 34,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginTop: 10,
  },

  debt: {
    fontSize: 34,
    fontWeight: 'bold',
    color: '#ff3b30',
    marginTop: 10,
  },

  sales: {
    fontSize: 34,
    fontWeight: 'bold',
    color: '#ff6600',
    marginTop: 10,
  },



  note: {
    color: '#666',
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
    borderBottomColor: '#eee',
  },

  rowTitle: {
    fontSize: 15,
    color: '#222',
  },

  rowDate: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },

  rowAmount: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  infoBox: {
    marginTop: 35,
    backgroundColor: '#f5f5f5',
    borderRadius: 16,
    padding: 18,
  },

  info: {
    fontSize: 15,
    color: '#444',
    marginBottom: 12,
    lineHeight: 22,
  },
});