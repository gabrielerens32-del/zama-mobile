import {
    createContext,
    ReactNode,
    useContext,
    useState,
} from 'react';

type SellerWallet = {
  balance: number;

  debt: number;

  totalSales: number;
};

type SellerWalletContextType = {
  wallet: SellerWallet;

  addSale: (
    amount: number,
    paymentMethod: 'Cash' | 'EFT',
    platformFee: number
  ) => void;

  payDebt: (
    amount: number
  ) => void;
};

const SellerWalletContext =
  createContext<
    SellerWalletContextType | undefined
  >(undefined);

export function SellerWalletProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [wallet, setWallet] =
    useState<SellerWallet>({
      balance: 0,

      debt: 0,

      totalSales: 0,
    });

  const addSale = (
    amount: number,
    paymentMethod:
      | 'Cash'
      | 'EFT',
    platformFee: number
  ) => {
    setWallet((prev) => {
      if (
        paymentMethod ===
        'Cash'
      ) {
        return {
          ...prev,

          debt:
            prev.debt +
            platformFee,

          totalSales:
            prev.totalSales +
            amount,
        };
      }

      return {
        ...prev,

        balance:
          prev.balance +
          (amount -
            platformFee),

        totalSales:
          prev.totalSales +
          amount,
      };
    });
  };

  const payDebt = (
    amount: number
  ) => {
    setWallet((prev) => ({
      ...prev,

      debt: Math.max(
        prev.debt - amount,
        0
      ),
    }));
  };

  return (
    <SellerWalletContext.Provider
      value={{
        wallet,
        addSale,
        payDebt,
      }}
    >
      {children}
    </SellerWalletContext.Provider>
  );
}

export function useSellerWallet() {
  const context = useContext(
    SellerWalletContext
  );

  if (!context) {
    throw new Error(
      'useSellerWallet must be used inside SellerWalletProvider'
    );
  }

  return context;
}