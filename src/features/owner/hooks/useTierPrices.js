import { useMemo } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  assignPriceCode,
  createPriceCode,
  createTierPrice,
  deleteTierPrice,
  getAllTierPrices,
  getAllVariantPrices,
  getPriceCodes,
  setPriceCodeActive,
  updateTierPrice,
} from '../services/tierPriceService';

export const tierKeys = Object.freeze({
  codes: ['tier', 'priceCodes'],
  tiers: ['tier', 'tierPrices'],
  variants: ['tier', 'variantPrices'],
});

export function usePriceCodes() {
  return useQuery({
    queryKey: tierKeys.codes,
    queryFn: getPriceCodes,
    staleTime: 30 * 1000,
    retry: 1,
  });
}

/** Semua tier, plus pengelompokan per kode harga: Map(priceCodeId -> tier[]). */
export function useTierPrices() {
  const query = useQuery({
    queryKey: tierKeys.tiers,
    queryFn: getAllTierPrices,
    staleTime: 30 * 1000,
    retry: 1,
  });

  const tiersByCode = useMemo(() => {
    const map = new Map();
    (query.data ?? []).forEach((tier) => {
      const list = map.get(tier.priceCodeId) ?? [];
      list.push(tier);
      map.set(tier.priceCodeId, list);
    });
    map.forEach((list) => list.sort((a, b) => a.minQty - b.minQty));
    return map;
  }, [query.data]);

  return { ...query, tiersByCode };
}

/** Harga/kode harga semua varian di semua toko milik Owner. */
export function useVariantPrices() {
  return useQuery({
    queryKey: tierKeys.variants,
    queryFn: getAllVariantPrices,
    staleTime: 15 * 1000,
    retry: 1,
  });
}

const useInvalidate = (keys) => {
  const queryClient = useQueryClient();
  return () => keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
};

export function useCreatePriceCode() {
  const invalidate = useInvalidate([tierKeys.codes]);
  return useMutation({ mutationFn: createPriceCode, onSuccess: invalidate });
}

export function useSetPriceCodeActive() {
  const invalidate = useInvalidate([tierKeys.codes]);
  return useMutation({ mutationFn: setPriceCodeActive, onSuccess: invalidate });
}

export function useCreateTier() {
  const invalidate = useInvalidate([tierKeys.tiers]);
  return useMutation({ mutationFn: createTierPrice, onSuccess: invalidate });
}

export function useUpdateTier() {
  const invalidate = useInvalidate([tierKeys.tiers]);
  return useMutation({ mutationFn: updateTierPrice, onSuccess: invalidate });
}

export function useDeleteTier() {
  const invalidate = useInvalidate([tierKeys.tiers]);
  return useMutation({ mutationFn: deleteTierPrice, onSuccess: invalidate });
}

export function useAssignPriceCode() {
  const invalidate = useInvalidate([tierKeys.variants]);
  return useMutation({ mutationFn: assignPriceCode, onSuccess: invalidate });
}
