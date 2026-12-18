import { Pin, Trash2 } from 'lucide-react';
import { formatClinicalValue } from '../../schemas/patientSchema';
import type { SavedScenario } from '../../types/clinical';

interface HistoryViewProps {
  scenarios: SavedScenario[];
  pinnedBaselineId: string | null;
  onLoadScenario: (scenario: SavedScenario) => void;
  onPinScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (id: string) => void;
  onClearAll: () => void;
  onReturnToAssessment: () => void;
}

export function HistoryView({
  scenarios,
  pinnedBaselineId,
  onLoadScenario,
  onPinScenario,
  onDeleteScenario,
  onClearAll,
  onReturnToAssessment,
}: HistoryViewProps) {
  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4 border-b border-neutral-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">Saved Cases</h1>
          <p className="mt-1 text-xs text-neutral-500">Stored locally in your browser.</p>
        </div>

        {scenarios.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-medium text-neutral-500 transition-colors hover:text-rose-600"
          >
            Clear all
          </button>
        )}
      </div>

      {scenarios.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-neutral-900">No saved cases yet</p>
          <p className="mt-1 text-xs text-neutral-500">
            Calculate an assessment and click Save to bookmark it here.
          </p>
          <button
            type="button"
            onClick={onReturnToAssessment}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
          >
            Back to assessment
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-neutral-200">
          {scenarios.map((scenario) => {
            const isPinned = pinnedBaselineId === scenario.id;
            const riskColor =
              scenario.result.risk_tier === 'low'
                ? 'text-emerald-700'
                : scenario.result.risk_tier === 'moderate'
                  ? 'text-amber-700'
                  : 'text-rose-600';

            return (
              <li
                key={scenario.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-3">
                    <span className={`font-mono-num text-base font-semibold ${riskColor}`}>
                      {scenario.result.risk_percentage.toFixed(1)}%
                    </span>
                    <span className="text-sm font-medium text-neutral-900">{scenario.label}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {formatClinicalValue('cp', scenario.input.cp)} · Max HR {scenario.input.thalach}{' '}
                    bpm · {new Date(scenario.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onLoadScenario(scenario)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white transition-colors hover:bg-blue-700"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => onPinScenario(scenario)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                      isPinned
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-neutral-200 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900'
                    }`}
                  >
                    <Pin className="h-3 w-3" aria-hidden="true" />
                    {isPinned ? 'Pinned' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteScenario(scenario.id)}
                    aria-label={`Delete ${scenario.label}`}
                    className="p-1 text-neutral-400 transition-colors hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
