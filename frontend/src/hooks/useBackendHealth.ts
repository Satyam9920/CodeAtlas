import { useCallback, useEffect, useState } from 'react';
import { healthApi } from '@/services/apiClient';
import type { HealthResponse } from '@/types/api';

export function useBackendHealth() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checking, setChecking] = useState<boolean>(true);
  const [unreachable, setUnreachable] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    const controller = new AbortController();
    setChecking(true);
    try {
      const data = await healthApi.getHealth(controller.signal);
      setHealth(data);
      setUnreachable(false);
    } catch {
      setHealth(null);
      setUnreachable(true);
    } finally {
      setChecking(false);
    }
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setChecking(true);
    healthApi
      .getHealth(controller.signal)
      .then((data) => {
        setHealth(data);
        setUnreachable(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHealth(null);
          setUnreachable(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setChecking(false);
        }
      });

    return () => controller.abort();
  }, []);

  return { health, checking, unreachable, refresh };
}
