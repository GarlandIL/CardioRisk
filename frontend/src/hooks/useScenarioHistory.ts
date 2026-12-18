import { useCallback, useEffect, useState } from 'react';
import type { PatientInput, PredictionResponse, SavedScenario } from '../types/clinical';

const STORAGE_KEY = 'cardiorisk.saved_scenarios.v1';
const MAX_SCENARIOS = 15;

function readStoredScenarios(): SavedScenario[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedScenario[]) : [];
  } catch {
    return [];
  }
}

export function useScenarioHistory() {
  const [scenarios, setScenarios] = useState<SavedScenario[]>(() => readStoredScenarios());
  const [pinnedBaseline, setPinnedBaseline] = useState<SavedScenario | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(scenarios));
    } catch {
      // Ignore storage quota errors in private browsing modes
    }
  }, [scenarios]);

  const saveScenario = useCallback(
    (label: string, input: PatientInput, result: PredictionResponse): SavedScenario => {
      const entry: SavedScenario = {
        id:
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        label: label.trim() || `Scenario (${input.age}${input.sex === 'male' ? 'M' : 'F'})`,
        createdAt: new Date().toISOString(),
        input,
        result,
      };
      setScenarios((prev) => [entry, ...prev].slice(0, MAX_SCENARIOS));
      return entry;
    },
    [],
  );

  const deleteScenario = useCallback((id: string) => {
    setScenarios((prev) => prev.filter((item) => item.id !== id));
    setPinnedBaseline((current) => (current?.id === id ? null : current));
  }, []);

  const clearHistory = useCallback(() => {
    setScenarios([]);
    setPinnedBaseline(null);
  }, []);

  const pinCurrentAsBaseline = useCallback(
    (input: PatientInput, result: PredictionResponse) => {
      const baseline: SavedScenario = {
        id: `baseline-${Date.now()}`,
        label: `Baseline (${input.age}${input.sex === 'male' ? 'M' : 'F'}, BP ${input.trestbps})`,
        createdAt: new Date().toISOString(),
        input: { ...input },
        result,
      };
      setPinnedBaseline(baseline);
    },
    [],
  );

  return {
    scenarios,
    pinnedBaseline,
    setPinnedBaseline,
    pinCurrentAsBaseline,
    saveScenario,
    deleteScenario,
    clearHistory,
  };
}
