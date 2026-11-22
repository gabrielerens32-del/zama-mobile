export type SellerTier = 'beginner' | 'growing' | 'established';

export function getSellerTier(totalEarnings: number): SellerTier {
  if (totalEarnings <= 30) {
    return 'beginner';
  }

  if (totalEarnings >= 100 && totalEarnings < 1000) {
    return 'growing';
  }

  return 'established';
}

export function getOrderFee(tier: SellerTier) {
  switch (tier) {
    case 'beginner':
      return 0;

    case 'growing':
      return 5;

    case 'established':
      return 10;

    default:
      return 0;
  }
}