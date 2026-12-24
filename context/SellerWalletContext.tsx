import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';

import { auth, db } from '../lib/firebase';

// Amounts are shown in N$. They are stored on the server as whole cents.
export type SellerWallet = {
  balance: number; // available to pay out
  pending: number; // online sales waiting for Zama to release them
  debt: number; // commission owed to Zama on cash sales
  totalSales: number;
};

export type WalletEntry = {
  id: string;
  type: string;
  createdAt: number;
  balanceDelta: number;
  pendingDelta: number;
  debtDelta: number;
  reference?: string;
};

type SellerWalletContextType = {
  wallet: SellerWallet;
  entries: WalletEntry[];
  loading: boolean;
};

const EMPTY: SellerWallet = {
  balance: 0,
  pending: 0,
  debt: 0,
  totalSales: 0,
};

const SellerWalletContext = createContext<
  SellerWalletContextType | undefined
>(undefined);

const cents = (value: unknown) => Number(value || 0) / 100;

// Read-only. Money changes only on the server (see functions/src/walletLedger.ts),
// so there is nothing here that can add a sale or clear a debt.
export function SellerWalletProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [uid, setUid] = useState<string | null>(
    auth.currentUser?.uid ?? null
  );
  const [wallet, setWallet] = useState<SellerWallet>(EMPTY);
  const [entries, setEntries] = useState<WalletEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return auth.onAuthStateChanged(
      (user) => setUid(user?.uid ?? null)
    );
  }, []);

  useEffect(() => {
    if (!uid) {
      setWallet(EMPTY);
      setEntries([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const unsubWallet = onSnapshot(
      doc(db, 'sellerWallets', uid),
      (snapshot) => {
        const data = snapshot.data();
        setWallet(
          data
            ? {
                balance: cents(data.balanceCents),
                pending: cents(data.pendingCents),
                debt: cents(data.debtCents),
                totalSales: cents(data.totalSalesCents),
              }
            : EMPTY
        );
        setLoading(false);
      },
      () => {
        setWallet(EMPTY);
        setLoading(false);
      }
    );

    const unsubEntries = onSnapshot(
      query(
        collection(db, 'walletLedger'),
        where('sellerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(25)
      ),
      (snapshot) =>
        setEntries(
          snapshot.docs.map((docItem) => {
            const data = docItem.data();
            return {
              id: docItem.id,
              type: String(data.type || ''),
              createdAt: Number(data.createdAt || 0),
              balanceDelta: cents(data.balanceDeltaCents),
              pendingDelta: cents(data.pendingDeltaCents),
              debtDelta: cents(data.debtDeltaCents),
              reference: data.reference,
            };
          })
        ),
      () => setEntries([])
    );

    return () => {
      unsubWallet();
      unsubEntries();
    };
  }, [uid]);

  return (
    <SellerWalletContext.Provider
      value={{ wallet, entries, loading }}
    >
      {children}
    </SellerWalletContext.Provider>
  );
}

export function useSellerWallet() {
  const context = useContext(SellerWalletContext);

  if (!context) {
    throw new Error(
      'useSellerWallet must be used within SellerWalletProvider'
    );
  }

  return context;
}
