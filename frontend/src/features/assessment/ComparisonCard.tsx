import { ArrowRight, RotateCcw, X } from 'lucide-react';
import { FIELD_DISPLAY_NAMES, formatClinicalValue } from '../../schemas/patientSchema';
import type { PatientInput, PredictionResponse, SavedScenario } from '../../types/clinical';

interface ComparisonCardProps {
  baseline: SavedScenario;
  currentInput: PatientInput;
  currentPrediction: PredictionResponse;
  onRestoreBaseline: () => void;
  onClearBaseline: () => void;
}

export function ComparisonCard({
  baseline,
  currentInput,
  currentPrediction,
  onRestoreBaseline,
  onClearBaseline,
}: ComparisonCardProps) {
  const changedFields = (Object.keys(currentInput) as Array<keyof PatientInput>).filter(
    (key) => baseline.input[key] !== currentInput[key],
  );

  const delta = Number(
    ((currentPrediction.probability - baseline.result.probability) * 100).toFixed(1),
  );

  return (
    <section
      aria-label="Baseline scenario comparison"
      className="border-t border-neutral-200 pt-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium uppercase tracking-wider text-neutral-500">
            Baseline Comparison
          </span>
          <span className="inline-flex items-center gap-1 font-mono-num text-neutral-400">
            <span>{baseline.result.risk_percentage.toFixed(1)}%</span>
            <ArrowRight className="h-3 w-3 text-neutral-300" aria-hidden="true" />
            <strong className="font-semibold text-neutral-900">
              {currentPrediction.risk_percentage.toFixed(1)}%
            </strong>
          </span>
          <span
            className={`font-mono-num font-semibold ${
              delta < -0.1
                ? 'text-emerald-700'
                : delta > 0.1
                  ? 'text-rose-600'
                  : 'text-neutral-500'
            }`}
          >
            ({delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} pts)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {changedFields.length > 0 && (
            <button
              type="button"
              onClick={onRestoreBaseline}
              className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Restore</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClearBaseline}
            aria-label="Clear pinned baseline"
            className="text-neutral-400 transition-colors hover:text-neutral-900"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {changedFields.length > 0 ? (
        <ul className="mt-3 space-y-1 text-xs">
          {changedFields.slice(0, 4).map((key) => (
            <li key={key} className="flex items-center justify-between gap-2 text-neutral-600">
              <span>{FIELD_DISPLAY_NAMES[key]}</span>
              <span className="inline-flex items-center gap-1.5 font-mono-num text-[11.5px]">
                <span className="text-neutral-400">
                  {formatClinicalValue(key, baseline.input[key])}
                </span>
                <ArrowRight className="h-3 w-3 text-neutral-300" aria-hidden="true" />
                <span className="font-medium text-neutral-900">
                  {formatClinicalValue(key, currentInput[key])}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-neutral-500">
          Change any parameter on the left to compare against this baseline.
        </p>
      )}
    </section>
  );
}
