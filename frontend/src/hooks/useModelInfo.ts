import { useCallback, useEffect, useState } from 'react';
import { fetchHealth, fetchModelInfo } from '../lib/api';
import type { HealthResponse, ModelInfoResponse } from '../types/clinical';

interface UseModelInfoReturn {
  health: HealthResponse | null;
  modelInfo: ModelInfoResponse | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useModelInfo(): UseModelInfoReturn {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<number>(0);

  const refetch = useCallback(() => {
    setAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    Promise.all([fetchHealth(controller.signal), fetchModelInfo(controller.signal)])
      .then(([healthData, infoData]) => {
        if (controller.signal.aborted) return;
        setHealth(healthData);
        setModelInfo(infoData);
        setIsLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError('Could not load model telemetry from the API.');
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [attempt]);

  return { health, modelInfo, isLoading, error, refetch };
}
