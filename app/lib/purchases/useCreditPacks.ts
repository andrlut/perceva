import { useQuery } from '@tanstack/react-query';
import type { PurchasesStoreProduct } from 'react-native-purchases';

import { CREDIT_PACKS, type CreditPackId } from './creditPacks';
import { getCreditPackProducts, purchasesAvailable } from './purchases';

export interface CreditPackOffer {
  id: CreditPackId;
  credits: number;
  /** The store's price, formatted for this person ("R$ 2,99"). */
  price: string;
  product: PurchasesStoreProduct;
}

/**
 * The packs the store has for this person, priced by the store. Empty when
 * the store returned none (products not created yet). Only asks the store
 * when `enabled` — the sale is open and this binary can buy.
 */
export function useCreditPacks(enabled: boolean) {
  return useQuery({
    queryKey: ['purchases', 'creditPacks'],
    enabled: enabled && purchasesAvailable(),
    staleTime: 1000 * 60 * 30,
    queryFn: async (): Promise<CreditPackOffer[]> => {
      const products = await getCreditPackProducts(CREDIT_PACKS.map((p) => p.id));
      return CREDIT_PACKS.flatMap((pack) => {
        const product = products.find((p) => p.identifier === pack.id);
        return product
          ? [{ id: pack.id, credits: pack.credits, price: product.priceString, product }]
          : [];
      });
    },
  });
}
