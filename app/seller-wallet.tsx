import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { useSellerWallet } from '../context/SellerWalletContext';

export default function SellerWalletScreen() {
  const {
    wallet,
    payDebt,
  } = useSellerWallet();

  const handlePayDebt = () => {
    if (wallet.debt <= 0) {
      Alert.alert(
        'No Debt',
        'You do not owe the platform anything.'
      );

      return;
    }

    payDebt(wallet.debt);

    Alert.alert(
      'Debt Paid',
      'Platform debt cleared successfully.'
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Seller Wallet
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>
          Available Balance
        </Text>

        <Text
          style={styles.balance}
        >
          N$
          {wallet.balance.toFixed(
            2
          )}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>
          Platform Debt
        </Text>

        <Text style={styles.debt}>
          N$
          {wallet.debt.toFixed(
            2
          )}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>
          Total Sales
        </Text>

        <Text
          style={styles.sales}
        >
          N$
          {wallet.totalSales.toFixed(
            2
          )}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.payButton}
        onPress={handlePayDebt}
      >
        <Text
          style={styles.payButtonText}
        >
          Pay Platform Debt
        </Text>
      </TouchableOpacity>

      <View style={styles.infoBox}>
        <Text style={styles.info}>
          • EFT orders go directly
          into your balance.
        </Text>

        <Text style={styles.info}>
          • Cash orders increase
          your platform debt.
        </Text>

        <Text style={styles.info}>
          • Platform fees are
          tracked automatically.
        </Text>
      </View>
    </View>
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

  payButton: {
    backgroundColor: '#222',
    padding: 18,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 15,
  },

  payButtonText: {
    color: '#fff',
    fontSize: 17,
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