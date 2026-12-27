const PAYMENT_BACKEND_BASE_URL =
  "https://YOUR-CLOUD-FUNCTION-OR-BACKEND-URL";

type CreateHostedPaymentSessionArgs = {
  transactionId: string;
  amount: number;
  currency: "NAD";
  productTitle: string;
  buyerEmail: string;
};

type HostedPaymentSession = {
  provider: "paytoday";
  checkoutUrl: string;
  reference: string;
  paymentIntentId?: string | null;
};

export async function createHostedPaymentSession(
  args: CreateHostedPaymentSessionArgs
): Promise<HostedPaymentSession> {
  if (PAYMENT_BACKEND_BASE_URL.includes("YOUR-CLOUD-FUNCTION-OR-BACKEND-URL")) {
    throw new Error("Hosted PayToday checkout is not configured. Zama currently supports manual payment workflows only.");
  }

  const response = await fetch(
    `${PAYMENT_BACKEND_BASE_URL}/createPaymentSession`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.message || "Could not create payment session.");
  }

  if (!data?.checkoutUrl || !data?.reference) {
    throw new Error("Invalid payment session response from backend.");
  }

  return {
    provider: "paytoday",
    checkoutUrl: data.checkoutUrl,
    reference: data.reference,
    paymentIntentId: data.paymentIntentId ?? null,
  };
}