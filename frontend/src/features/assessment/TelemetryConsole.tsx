import { useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  Link2,
  Pin,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type {
  HealthResponse,
  ModelInfoResponse,
  PatientInput,
  PredictionResponse,
  SavedScenario,
} from '../../types/clinical';
import type { DomainProgress } from './ClinicalForm';
import { ComparisonCard } from './ComparisonCard';
import { ShapChart } from './ShapChart';

interface TelemetryConsoleProps {
  prediction: PredictionResponse | null;
  formValues: PatientInput | null;
  progress: DomainProgress;
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  health: HealthResponse | null;
  modelInfo: ModelInfoResponse | null;
  pinnedBaseline: SavedScenario | null;
  onRetry: () => void;
  onPinBaseline: () => void;
  onRestoreBaseline: () => void;
  onClearBaseline: () => void;
  onSaveScenario: (label: string) => void;
  onCopyShareLink: () => Promise<boolean>;
}

const RISK_META = {
  low: {
    label: 'Low Risk',
    dot: 'bg-emerald-600',
    text: 'text-emerald-700',
  },
  moderate: {
    label: 'Moderate Risk',
    dot: 'bg-amber-500',
    text: 'text-amber-700',
  },
  high: {
    label: 'Elevated Risk',
    dot: 'bg-rose-600',
    text: 'text-rose-700',
  },
} as const;

export function TelemetryConsole({
  prediction,
  formValues,
  progress,
  isLoading,
  isUpdating,
  error,
  health,
  modelInfo,
  pinnedBaseline,
  onRetry,
  onPinBaseline,
  onRestoreBaseline,
  onClearBaseline,
  onSaveScenario,
  onCopyShareLink,
}: TelemetryConsoleProps) {
  const [savedToast, setSavedToast] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  const tier = prediction ? RISK_META[prediction.risk_tier] : null;
  const currentPct = prediction ? Math.min(Math.max(prediction.probability * 100, 0), 100) : null;
  const baseRatePct = prediction
    ? Math.min(Math.max(prediction.base_risk_rate * 100, 0), 100)
    : modelInfo
      ? modelInfo.dataset.positive_rate * 100
      : 45.9;

  const baselinePct = pinnedBaseline
    ? Math.min(Math.max(pinnedBaseline.result.probability * 100, 0), 100)
    : null;

  const deltaVsBase =
    currentPct !== null ? Number((currentPct - baseRatePct).toFixed(1)) : null;

  const handleSave = () => {
    if (!formValues) return;
    const label = `${formValues.age}${formValues.sex === 'male' ? 'M' : 'F'} · BP ${formValues.trestbps} · Chol ${formValues.chol}`;
    onSaveScenario(label);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const handleShare = async () => {
    const ok = await onCopyShareLink();
    if (ok) {
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 1800);
    }
  };

  return (
    <aside
      aria-label="Cardiovascular risk estimate and SHAP analysis"
      className="flex flex-col justify-between bg-[#FAFAFA] px-6 py-5 sm:px-10 sm:py-6 lg:h-full lg:overflow-y-auto"
    >
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-medium text-rose-950">Prediction request failed</p>
                <p className="mt-0.5 text-rose-800">{error}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry Assessment
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Risk Display */}
        <section aria-label="Predicted cardiovascular risk">
          {prediction && tier && currentPct !== null ? (
            <div>
              <div className="flex items-center gap-2 text-xs font-medium">
                <span className={`h-2 w-2 rounded-full ${tier.dot}`} aria-hidden="true" />
                <span className={tier.text}>{tier.label}</span>
                {deltaVsBase !== null && (
                  <>
                    <span className="text-neutral-300">·</span>
                    <span className="font-mono-num text-neutral-500">
                      {deltaVsBase > 0 ? `+${deltaVsBase.toFixed(1)}` : deltaVsBase.toFixed(1)} pts
                      vs. {baseRatePct.toFixed(0)}% avg
                    </span>
                  </>
                )}
              </div>

              <div
                aria-live="polite"
                aria-atomic="true"
                className={`mt-2 font-mono-num text-5xl font-semibold tracking-tight text-neutral-950 transition-opacity sm:text-[54px] sm:leading-none ${
                  isLoading || isUpdating ? 'opacity-45' : 'opacity-100'
                }`}
              >
                {prediction.risk_percentage.toFixed(1)}%
              </div>

              {/* Minimal 3-Zone Spectrum Hairline */}
              <div className="mt-6">
                <div className="relative py-2">
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-neutral-200/80">
                    <div className="h-full w-[35%] bg-emerald-500/30" />
                    <div className="h-full w-[30%] border-x border-white bg-amber-500/30" />
                    <div className="h-full w-[35%] bg-rose-500/30" />
                  </div>

                  {/* Cohort base tick */}
                  <span
                    title={`Cohort baseline: ${baseRatePct.toFixed(1)}%`}
                    style={{ left: `${baseRatePct}%` }}
                    className="pointer-events-none absolute top-1 h-3.5 w-px -translate-x-1/2 bg-neutral-400"
                    aria-hidden="true"
                  />

                  {/* Baseline ghost dot */}
                  {baselinePct !== null && (
                    <span
                      title={`Baseline: ${baselinePct.toFixed(1)}%`}
                      style={{ left: `${baselinePct}%` }}
                      className="pointer-events-none absolute top-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-neutral-500 bg-white"
                      aria-hidden="true"
                    />
                  )}

                  {/* Current dot */}
                  <span
                    style={{ left: `${Math.min(Math.max(currentPct, 1.5), 98.5)}%` }}
                    className={`pointer-events-none absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition-all duration-300 ease-out ${tier.dot}`}
                    aria-hidden="true"
                  />
                </div>

                <div className="relative mt-1 flex items-center justify-between font-mono-num text-[10.5px] text-neutral-400">
                  <span>0%</span>
                  <span className="absolute left-[35%] -translate-x-1/2">35%</span>
                  <span className="absolute left-[65%] -translate-x-1/2">65%</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Quiet Inline Actions — Only shown when a prediction exists */}
              <div className="mt-6 flex flex-wrap items-center gap-5 text-xs text-neutral-500">
                <button
                  type="button"
                  onClick={onPinBaseline}
                  aria-label="Pin as Baseline"
                  className={`inline-flex items-center gap-1.5 font-medium transition-colors hover:text-blue-700 ${
                    pinnedBaseline ? 'text-blue-700' : ''
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pinnedBaseline ? 'Pinned' : 'Pin baseline'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-neutral-950"
                >
                  {savedToast ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">Saved</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-neutral-950"
                >
                  {copiedToast ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Share</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  aria-label="Print clinical summary"
                  className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-neutral-950"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          ) : (
            /* Serene Standby State — Zero Clutter, Zero Disabled Buttons */
            <div className="py-12">
              <div
                aria-live="polite"
                className="font-mono-num text-5xl font-medium tracking-tight text-neutral-300"
              >
                —.—%
              </div>

              <div className="mt-6 max-w-xs">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Progress</span>
                  <span className="font-mono-num">{progress.total} / 13 entered</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-300"
                    style={{ width: `${(progress.total / 13) * 100}%` }}
                  />
                </div>
                <p className="mt-4 text-xs leading-relaxed text-neutral-400">
                  Complete the 3 steps or select a sample case to see calibrated risk and SHAP
                  drivers.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Conditional Baseline Diff */}
        {prediction && pinnedBaseline && formValues && (
          <ComparisonCard
            baseline={pinnedBaseline}
            currentInput={formValues}
            currentPrediction={prediction}
            onRestoreBaseline={onRestoreBaseline}
            onClearBaseline={onClearBaseline}
          />
        )}

        {/* SHAP Feature Attribution */}
        {prediction && (
          <div className="border-t border-neutral-200">
            <ShapChart contributions={prediction.contributions} />
          </div>
        )}
      </div>

      {/* Whisper-Quiet Single-Line Footer */}
      <footer className="mt-6 border-t border-neutral-200/80 pt-3 text-[11px] text-neutral-400">
        {modelInfo?.selected_model ?? health?.model_name ?? 'Logistic Regression'} · UCI Cleveland
        (n={modelInfo?.dataset.total_samples ?? 303}) · Educational use only
      </footer>
    </aside>
  );
}
