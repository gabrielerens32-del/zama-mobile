export type TransactionStatus =
  | 'Pending'
  | 'Paid'
  | 'Failed';

export type TransactionType =
  | 'Cash'
  | 'EFT';

export type Transaction = {
  id: string;

  orderId: string;

  buyerId: string;

  sellerId: string;

  amount: number;

  type: TransactionType;

  status: TransactionStatus;

  createdAt: number;
};