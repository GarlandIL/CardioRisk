import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ClinicalForm, type DomainProgress } from './features/assessment/ClinicalForm';
import { PrintReport } from './features/assessment/PrintReport';
import { TelemetryConsole } from './features/assessment/TelemetryConsole';
import { HistoryView } from './features/history/HistoryView';
import { useModelInfo } from './hooks/useModelInfo';
import { usePrediction } from './hooks/usePrediction';
import { useScenarioHistory } from './hooks/useScenarioHistory';
import {
  EMPTY_PATIENT_DRAFT,
  decodeScenarioFromSearchParams,
  encodeScenarioToSearchParams,
  toFormDraft,
  type PatientFormDraft,
  type PatientPreset,
} from './schemas/patientSchema';
import type { PatientInput, SavedScenario } from './types/clinical';

const ModelInsightsView = lazy(() =>
  import('./features/insights/ModelInsightsView').then((mod) => ({
    default: mod.ModelInsightsView,
  })),
);

type ActiveView = 'workbench' | 'insights' | 'history';

function CardioRiskApp() {
  const initialScenario = useMemo<PatientInput | null>(
    () => decodeScenarioFromSearchParams(window.location.search),
    [],
  );

  const [activeView, setActiveView] = useState<ActiveView>('workbench');
  const [formValues, setFormValues] = useState<PatientInput | null>(initialScenario);
  const [formDraft, setFormDraft] = useState<PatientFormDraft>(() =>
    initialScenario ? toFormDraft(initialScenario) : EMPTY_PATIENT_DRAFT,
  );
  const [draftVersion, setDraftVersion] = useState<number>(0);
  const [activePresetId, setActivePresetId] = useState<PatientPreset['id'] | null>(null);
  const [progress, setProgress] = useState<DomainProgress>(() =>
    initialScenario
      ? { demographics: 3, vitals: 4, stress: 6, total: 13 }
      : { demographics: 0, vitals: 0, stress: 0, total: 0 },
  );

  const {
    prediction,
    isLoading,
    isUpdating,
    error,
    runPrediction,
    schedulePrediction,
    resetPrediction,
    retry,
  } = usePrediction(initialScenario);

  const {
    health,
    modelInfo,
    isLoading: isModelInfoLoading,
    error: modelInfoError,
    refetch: refetchModelInfo,
  } = useModelInfo();

  const {
    scenarios,
    pinnedBaseline,
    setPinnedBaseline,
    pinCurrentAsBaseline,
    saveScenario,
    deleteScenario,
    clearHistory,
  } = useScenarioHistory();

  const handleDraftChange = useCallback(
    (nextDraft: PatientFormDraft, presetId: PatientPreset['id'] | null) => {
      setFormDraft(nextDraft);
      setActivePresetId(presetId);
    },
    [],
  );

  const handleValidChange = useCallback(
    (nextValues: PatientInput) => {
      setFormValues(nextValues);
      schedulePrediction(nextValues, 240);
    },
    [schedulePrediction],
  );

  const handleImmediateSubmit = useCallback(
    (nextValues: PatientInput) => {
      setFormValues(nextValues);
      void runPrediction(nextValues);
    },
    [runPrediction],
  );

  const handleClear = useCallback(() => {
    setFormValues(null);
    setFormDraft(EMPTY_PATIENT_DRAFT);
    setDraftVersion((v) => v + 1);
    setActivePresetId(null);
    setPinnedBaseline(null);
    resetPrediction();
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [resetPrediction, setPinnedBaseline]);

  const handlePinBaseline = useCallback(() => {
    if (formValues && prediction) {
      pinCurrentAsBaseline(formValues, prediction);
    }
  }, [formValues, prediction, pinCurrentAsBaseline]);

  const handleRestoreBaseline = useCallback(() => {
    if (!pinnedBaseline) return;
    const restored = { ...pinnedBaseline.input };
    setFormDraft(toFormDraft(restored));
    setDraftVersion((v) => v + 1);
    setActivePresetId(null);
    setFormValues(restored);
    void runPrediction(restored);
  }, [pinnedBaseline, runPrediction]);

  const handleSaveScenario = useCallback(
    (label: string) => {
      if (formValues && prediction) {
        saveScenario(label, formValues, prediction);
      }
    },
    [formValues, prediction, saveScenario],
  );

  const handleCopyShareLink = useCallback(async (): Promise<boolean> => {
    if (!formValues) return false;
    const query = encodeScenarioToSearchParams(formValues);
    const shareUrl = `${window.location.origin}${window.location.pathname}?${query}`;
    window.history.replaceState(null, '', `?${query}`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      return true;
    } catch {
      return true;
    }
  }, [formValues]);

  const handleLoadSaved = useCallback(
    (scenario: SavedScenario) => {
      const next = { ...scenario.input };
      setFormDraft(toFormDraft(next));
      setDraftVersion((v) => v + 1);
      setActivePresetId(null);
      setFormValues(next);
      setActiveView('workbench');
      void runPrediction(next);
    },
    [runPrediction],
  );

  const handlePinSaved = useCallback(
    (scenario: SavedScenario) => {
      setPinnedBaseline(scenario);
      setActiveView('workbench');
    },
    [setPinnedBaseline],
  );

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <PrintReport input={formValues} prediction={prediction} />

      <div className="print:hidden">
        {/* Quiet Minimal Header */}
        <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
          <div className="flex h-12 items-center justify-between px-6 sm:px-10">
            <button
              type="button"
              onClick={() => setActiveView('workbench')}
              className="text-[15px] font-semibold tracking-tight text-neutral-950 focus:outline-none"
            >
              CardioRisk
            </button>

            <nav aria-label="Primary navigation" className="flex items-center gap-6 text-[13px]">
              <button
                type="button"
                aria-current={activeView === 'workbench' ? 'page' : undefined}
                onClick={() => setActiveView('workbench')}
                className={`transition-colors focus:outline-none ${
                  activeView === 'workbench'
                    ? 'font-medium text-blue-700'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Assessment
              </button>
              <button
                type="button"
                aria-current={activeView === 'insights' ? 'page' : undefined}
                onClick={() => setActiveView('insights')}
                className={`transition-colors focus:outline-none ${
                  activeView === 'insights'
                    ? 'font-medium text-blue-700'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                Model
              </button>
              <button
                type="button"
                aria-current={activeView === 'history' ? 'page' : undefined}
                onClick={() => setActiveView('history')}
                className={`inline-flex items-center gap-1.5 transition-colors focus:outline-none ${
                  activeView === 'history'
                    ? 'font-medium text-blue-700'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                <span>Saved</span>
                {scenarios.length > 0 && (
                  <span className="font-mono-num text-[11px] text-neutral-400">
                    ({scenarios.length})
                  </span>
                )}
              </button>
            </nav>
          </div>
        </header>

        {/* Assessment Split Canvas */}
        {activeView === 'workbench' && (
          <main className="grid lg:h-[calc(100vh-49px)] lg:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)] lg:divide-x lg:divide-neutral-200">
            <div className="px-6 py-5 sm:px-10 sm:py-6 lg:overflow-y-auto">
              <div className="mx-auto max-w-[540px]">
                <ClinicalForm
                  savedDraft={formDraft}
                  draftVersion={draftVersion}
                  activePresetId={activePresetId}
                  baselineInput={pinnedBaseline?.input ?? null}
                  hasPrediction={Boolean(prediction)}
                  onDraftChange={handleDraftChange}
                  onValidChange={handleValidChange}
                  onSubmitImmediate={handleImmediateSubmit}
                  onClear={handleClear}
                  onProgressChange={setProgress}
                />
              </div>
            </div>

            <TelemetryConsole
              prediction={prediction}
              formValues={formValues}
              progress={progress}
              isLoading={isLoading}
              isUpdating={isUpdating}
              error={error}
              health={health}
              modelInfo={modelInfo}
              pinnedBaseline={pinnedBaseline}
              onRetry={retry}
              onPinBaseline={handlePinBaseline}
              onRestoreBaseline={handleRestoreBaseline}
              onClearBaseline={() => setPinnedBaseline(null)}
              onSaveScenario={handleSaveScenario}
              onCopyShareLink={handleCopyShareLink}
            />
          </main>
        )}

        {/* Model Validation View */}
        {activeView === 'insights' && (
          <main className="mx-auto max-w-5xl px-6 py-10 sm:px-10">
            <Suspense
              fallback={
                <div className="space-y-6" aria-busy="true">
                  <div className="h-20 animate-pulse rounded-lg bg-neutral-100" />
                  <div className="h-64 animate-pulse rounded-lg bg-neutral-100" />
                </div>
              }
            >
              <ModelInsightsView
                modelInfo={modelInfo}
                isLoading={isModelInfoLoading}
                error={modelInfoError}
                onRetry={refetchModelInfo}
              />
            </Suspense>
          </main>
        )}

        {/* Saved Cases View */}
        {activeView === 'history' && (
          <main className="mx-auto max-w-3xl px-6 py-10 sm:px-10">
            <HistoryView
              scenarios={scenarios}
              pinnedBaselineId={pinnedBaseline?.id ?? null}
              onLoadScenario={handleLoadSaved}
              onPinScenario={handlePinSaved}
              onDeleteScenario={deleteScenario}
              onClearAll={clearHistory}
              onReturnToAssessment={() => setActiveView('workbench')}
            />
          </main>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CardioRiskApp />
    </ErrorBoundary>
  );
}
