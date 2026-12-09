
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  getWarehouses,
  createWarehouse,
  updateWarehouse,
  setDefaultWarehouse,
  setWarehouseStatus,
} from '../services/warehouseService';

export const warehouseQueryKey = (storeId) => [
  'warehouses',
  String(storeId),
];

export function useWarehouses(storeId) {
  return useQuery({
    queryKey: warehouseQueryKey(storeId),
    queryFn: () => getWarehouses(storeId),
    enabled: Boolean(storeId),
    staleTime: 60 * 1000,
    retry: 1,
  });
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createWarehouse,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: warehouseQueryKey(variables.storeId),
      });

      queryClient.invalidateQueries({
        queryKey: ['stores'],
      });
    },
  });
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateWarehouse,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['warehouses'],
      });
    },
  });
}

export function useSetDefaultWarehouse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setDefaultWarehouse,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['warehouses'],
      });
    },
  });
}

export function useSetWarehouseStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setWarehouseStatus,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['warehouses'],
      });
    },
  });
}
