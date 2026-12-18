import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, predictHeartRisk } from '../lib/api';
import type { PatientInput, PredictionResponse } from '../types/clinical';

interface UsePredictionReturn {
  prediction: PredictionResponse | null;
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  runPrediction: (input: PatientInput) => Promise<PredictionResponse | null>;
  schedulePrediction: (input: PatientInput, delayMs?: number) => void;
  resetPrediction: () => void;
  retry: () => void;
}

export function usePrediction(initialInput: PatientInput | null): UsePredictionReturn {
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(initialInput !== null);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastInputRef = useRef<PatientInput | null>(initialInput);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const runPrediction = useCallback(async (input: PatientInput) => {
    lastInputRef.current = input;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedOnceRef.current) {
      setIsUpdating(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const response = await predictHeartRisk(input, controller.signal);
      if (controller.signal.aborted) {
        return null;
      }
      hasLoadedOnceRef.current = true;
      setPrediction(response);
      setIsLoading(false);
      setIsUpdating(false);
      return response;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return null;
      }
      const message =
        err instanceof ApiError
          ? err.message
          : 'Unable to reach the prediction API. Make sure the backend server is running.';
      setError(message);
      setIsLoading(false);
      setIsUpdating(false);
      return null;
    }
  }, []);

  const schedulePrediction = useCallback(
    (input: PatientInput, delayMs = 260) => {
      lastInputRef.current = input;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        void runPrediction(input);
      }, delayMs);
    },
    [runPrediction],
  );

  const resetPrediction = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current?.abort();
    lastInputRef.current = null;
    hasLoadedOnceRef.current = false;
    setPrediction(null);
    setError(null);
    setIsLoading(false);
    setIsUpdating(false);
  }, []);

  const retry = useCallback(() => {
    if (lastInputRef.current) {
      void runPrediction(lastInputRef.current);
    }
  }, [runPrediction]);

  useEffect(() => {
    if (initialInput) {
      void runPrediction(initialInput);
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      abortRef.current?.abort();
    };
    // Only evaluate on mount if opened with a pre-filled URL scenario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    prediction,
    isLoading,
    isUpdating,
    error,
    runPrediction,
    schedulePrediction,
    resetPrediction,
    retry,
  };
}
