
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  getStores,
  createStore,
  assignManager,
} from '../services/storeService';

export const STORE_QUERY_KEY = ['stores'];

export function useStores() {
  return useQuery({
    queryKey: STORE_QUERY_KEY,
    queryFn: getStores,
    staleTime: 60 * 1000,
    retry: 1,
  });
}

export function useCreateStore() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createStore,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: STORE_QUERY_KEY,
      });
    },
  });
}

export function useAssignManager() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: assignManager,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: STORE_QUERY_KEY,
      });
    },
  });
}
