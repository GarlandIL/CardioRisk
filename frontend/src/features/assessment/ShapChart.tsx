import { useState } from 'react';
import type { FeatureContribution } from '../../types/clinical';

interface ShapChartProps {
  contributions: FeatureContribution[];
}

export function ShapChart({ contributions }: ShapChartProps) {
  const [showAll, setShowAll] = useState(false);

  const visible = showAll ? contributions : contributions.slice(0, 5);
  const maxAbs = Math.max(0.15, ...contributions.map((c) => Math.abs(c.shap_value)));

  return (
    <section aria-label="Per-patient SHAP feature contributions" className="pt-6">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          SHAP Feature Attribution
        </h3>

        <button
          type="button"
          onClick={() => setShowAll((prev) => !prev)}
          className="text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-950 focus:outline-none"
        >
          {showAll ? 'Top 5' : `All ${contributions.length}`}
        </button>
      </div>

      <ul className="mt-4 divide-y divide-neutral-200/70">
        {visible.map((item) => {
          const widthPct = Math.min(100, (Math.abs(item.shap_value) / maxAbs) * 100);
          const isPositive = item.shap_value > 0;
          const isNeutral = Math.abs(item.shap_value) < 0.005;

          return (
            <li
              key={item.feature}
              className="grid grid-cols-[minmax(0,1.1fr)_minmax(100px,0.9fr)_48px] items-center gap-3 py-2.5"
              title={`${item.label}: ${item.display_value}`}
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-neutral-900">{item.label}</p>
                <p className="truncate text-[11.5px] text-neutral-500">{item.display_value}</p>
              </div>

              <div className="relative flex h-1.5 items-center" aria-hidden="true">
                <div className="flex h-full w-1/2 justify-end pr-px">
                  {!isPositive && !isNeutral && (
                    <div
                      className="h-full rounded-l-full bg-emerald-600 transition-all duration-300 ease-out"
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
                <span className="h-3 w-px shrink-0 bg-neutral-300" />
                <div className="flex h-full w-1/2 justify-start pl-px">
                  {isPositive && !isNeutral && (
                    <div
                      className="h-full rounded-r-full bg-rose-600 transition-all duration-300 ease-out"
                      style={{ width: `${widthPct}%` }}
                    />
                  )}
                </div>
              </div>

              <span
                className={`text-right font-mono-num text-xs font-medium ${
                  isNeutral
                    ? 'text-neutral-400'
                    : isPositive
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                }`}
              >
                {item.shap_value > 0
                  ? `+${item.shap_value.toFixed(2)}`
                  : item.shap_value.toFixed(2)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
