import { useCallback, useState } from 'react';
import { ApiClientError, normalizeApiError } from '@/services/apiClient';

export interface AsyncState<T> {
  data: T | null;
  isLoading: boolean;
  error: ApiClientError | null;
}

export function useAsyncState<T>(initialData: T | null = null) {
  const [state, setState] = useState<AsyncState<T>>({
    data: initialData,
    isLoading: false,
    error: null,
  });

  const execute = useCallback(async (operation: () => Promise<T>): Promise<T | null> => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const result = await operation();
      setState({ data: result, isLoading: false, error: null });
      return result;
    } catch (err) {
      const normalized = normalizeApiError(err);
      setState((prev) => ({ ...prev, isLoading: false, error: normalized }));
      return null;
    }
  }, []);

  const reset = useCallback(() => {
    setState({ data: initialData, isLoading: false, error: null });
  }, [initialData]);

  return {
    ...state,
    execute,
    reset,
  };
}
