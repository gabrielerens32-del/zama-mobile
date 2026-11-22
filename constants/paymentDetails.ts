// Fill in your real business bank details once. Everywhere EFT payment
// info is shown to a buyer pulls from here, so this is the one place to
// update if account details ever change.

export type BankAccount = {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  branchCode: string;
};

export const ZAMA_BANK_ACCOUNTS: BankAccount[] = [
  {
    bankName: "FNB Namibia",
    accountHolder: "TODO: Zama business account holder name",
    accountNumber: "TODO: insert FNB account number",
    branchCode: "TODO: insert FNB branch code",
  },
  {
    bankName: "Standard Bank Namibia",
    accountHolder: "TODO: Zama business account holder name",
    accountNumber: "TODO: insert Standard Bank account number",
    branchCode: "TODO: insert Standard Bank branch code",
  },
];

// The WhatsApp number buyers send proof of payment to. Must be in
// international format with no "+", spaces or dashes, e.g. "264811234567".
export const ZAMA_PAYMENTS_WHATSAPP_NUMBER = "TODO: insert WhatsApp number, e.g. 264811234567";