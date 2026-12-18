import { AlertCircle, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ModelInfoResponse } from '../../types/clinical';

interface ModelInsightsViewProps {
  modelInfo: ModelInfoResponse | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ModelInsightsView({
  modelInfo,
  isLoading,
  error,
  onRetry,
}: ModelInsightsViewProps) {
  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading model metrics">
        <div className="h-16 animate-pulse rounded-lg bg-neutral-100" />
        <div className="h-64 animate-pulse rounded-lg bg-neutral-100" />
      </div>
    );
  }

  if (error || !modelInfo) {
    return (
      <div role="alert" className="rounded-lg border border-neutral-200 p-10 text-center">
        <AlertCircle className="mx-auto h-5 w-5 text-rose-600" aria-hidden="true" />
        <h2 className="mt-3 text-sm font-semibold text-neutral-900">Model metrics unavailable</h2>
        <p className="mt-1 text-xs text-neutral-500">
          {error ?? 'Start the FastAPI backend to inspect training and calibration metrics.'}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }

  const m = modelInfo.selected_model_metrics;
  const cm = modelInfo.confusion_matrix;
  const totalTest = cm.true_negative + cm.false_positive + cm.false_negative + cm.true_positive;
  const specificity = cm.true_negative / Math.max(1, cm.true_negative + cm.false_positive);

  const kpis = [
    {
      label: 'Test ROC-AUC',
      value: m.roc_auc.toFixed(3),
      detail: `CV ${m.cv_roc_auc_mean.toFixed(3)} ± ${m.cv_roc_auc_std.toFixed(3)}`,
    },
    {
      label: 'Sensitivity',
      value: `${(m.recall * 100).toFixed(1)}%`,
      detail: `${cm.true_positive}/${cm.true_positive + cm.false_negative} positives`,
    },
    {
      label: 'Brier score',
      value: m.brier_score.toFixed(3),
      detail: 'Lower is better calibrated',
    },
    {
      label: 'F1-score',
      value: `${(m.f1_score * 100).toFixed(1)}%`,
      detail: `Accuracy ${(m.accuracy * 100).toFixed(1)}%`,
    },
  ];

  const topGlobal = modelInfo.global_feature_importance.slice(0, 8);

  return (
    <div className="space-y-12">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">
            {modelInfo.selected_model}
          </h1>
          <p className="mt-1 text-sm text-neutral-500">{modelInfo.calibration_method}</p>
        </div>

        <div className="font-mono-num text-xs text-neutral-500 sm:text-right">
          <p className="text-neutral-800">
            UCI Cleveland · {modelInfo.dataset.total_samples} records
          </p>
          <p className="mt-0.5">
            Train {modelInfo.dataset.train_samples} / Test {modelInfo.dataset.test_samples} · Base{' '}
            {(modelInfo.dataset.positive_rate * 100).toFixed(1)}%
          </p>
        </div>
      </section>

      {/* KPI Strip — Hairline, No Boxes */}
      <section className="grid gap-8 border-b border-neutral-200 pb-10 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label}>
            <p className="text-xs text-neutral-500">{kpi.label}</p>
            <p className="mt-1 font-mono-num text-3xl font-medium tracking-tight text-neutral-950">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-neutral-400">{kpi.detail}</p>
          </div>
        ))}
      </section>

      {/* ROC + Calibration Curve */}
      <div className="grid gap-10 border-b border-neutral-200 pb-10 lg:grid-cols-2">
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            ROC Curve (Test Set)
          </h2>
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={modelInfo.roc_curve}
                margin={{ top: 8, right: 12, left: -14, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="fpr"
                  type="number"
                  domain={[0, 1]}
                  tick={{ fontSize: 11, fill: '#737373' }}
                />
                <YAxis
                  dataKey="tpr"
                  type="number"
                  domain={[0, 1]}
                  tick={{ fontSize: 11, fill: '#737373' }}
                />
                <ReferenceLine
                  segment={[
                    { x: 0, y: 0 },
                    { x: 1, y: 1 },
                  ]}
                  stroke="#d4d4d4"
                  strokeDasharray="4 4"
                />
                <Tooltip
                  formatter={(value) => [Number(value).toFixed(3), 'TPR']}
                  labelFormatter={(label) => `FPR ${Number(label).toFixed(3)}`}
                />
                <Area
                  type="monotone"
                  dataKey="tpr"
                  stroke="#2563eb"
                  strokeWidth={2}
                  fill="#2563eb"
                  fillOpacity={0.1}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Calibration Reliability Curve
          </h2>
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={modelInfo.calibration_curve}
                margin={{ top: 8, right: 12, left: -14, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="mean_predicted"
                  type="number"
                  domain={[0, 1]}
                  tick={{ fontSize: 11, fill: '#737373' }}
                />
                <YAxis
                  dataKey="fraction_positive"
                  type="number"
                  domain={[0, 1]}
                  tick={{ fontSize: 11, fill: '#737373' }}
                />
                <ReferenceLine
                  segment={[
                    { x: 0, y: 0 },
                    { x: 1, y: 1 },
                  ]}
                  stroke="#d4d4d4"
                  strokeDasharray="4 4"
                />
                <Tooltip
                  formatter={(value) => [`${(Number(value) * 100).toFixed(1)}%`, 'Observed']}
                  labelFormatter={(label) => `Predicted ${(Number(label) * 100).toFixed(1)}%`}
                />
                <Line
                  type="monotone"
                  dataKey="fraction_positive"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#059669', stroke: '#ffffff', strokeWidth: 1.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Confusion Matrix + Global SHAP */}
      <div className="grid gap-10 border-b border-neutral-200 pb-10 lg:grid-cols-2">
        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Confusion Matrix (n = {totalTest})
          </h2>

          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-neutral-200 bg-neutral-200">
            <div className="bg-white p-5">
              <p className="text-xs text-neutral-500">True negative</p>
              <p className="mt-1 font-mono-num text-3xl font-medium text-neutral-950">
                {cm.true_negative}
              </p>
            </div>
            <div className="bg-white p-5">
              <p className="text-xs text-neutral-500">False positive</p>
              <p className="mt-1 font-mono-num text-3xl font-medium text-amber-700">
                {cm.false_positive}
              </p>
            </div>
            <div className="bg-white p-5">
              <p className="text-xs text-neutral-500">False negative</p>
              <p className="mt-1 font-mono-num text-3xl font-medium text-rose-600">
                {cm.false_negative}
              </p>
            </div>
            <div className="bg-white p-5">
              <p className="text-xs text-neutral-500">True positive</p>
              <p className="mt-1 font-mono-num text-3xl font-medium text-emerald-700">
                {cm.true_positive}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-5 font-mono-num text-xs text-neutral-500">
            <span>Sensitivity {(m.recall * 100).toFixed(1)}%</span>
            <span>Specificity {(specificity * 100).toFixed(1)}%</span>
            <span>PR-AUC {m.pr_auc.toFixed(3)}</span>
          </div>
        </section>

        <section>
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Global Feature Importance (Mean |SHAP|)
          </h2>

          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topGlobal}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f5f5f5" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#737373' }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={170}
                  tick={{ fontSize: 11.5, fill: '#262626' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip formatter={(value) => [Number(value).toFixed(4), 'Mean |SHAP|']} />
                <Bar dataKey="mean_abs_shap" fill="#2563eb" radius={[0, 3, 3, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 5-Model Benchmark */}
      <section className="border-b border-neutral-200 pb-10">
        <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          5-Model Benchmark
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-medium text-neutral-400">
                <th className="py-2.5 pr-4">Model</th>
                <th className="px-3 py-2.5">CV ROC-AUC</th>
                <th className="px-3 py-2.5">Test ROC-AUC</th>
                <th className="px-3 py-2.5">Sensitivity</th>
                <th className="px-3 py-2.5">F1</th>
                <th className="pl-3 py-2.5">Brier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {modelInfo.model_comparison.map((row) => {
                const active = row.model === modelInfo.selected_model;
                return (
                  <tr
                    key={row.model}
                    className={active ? 'font-medium text-neutral-950' : 'text-neutral-600'}
                  >
                    <td className="py-3 pr-4">
                      <span>{row.model}</span>
                      {active && (
                        <span className="ml-2 text-[11px] font-medium text-emerald-700">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono-num">
                      {row.cv_roc_auc_mean.toFixed(3)} ± {row.cv_roc_auc_std.toFixed(3)}
                    </td>
                    <td className="px-3 py-3 font-mono-num">{row.test_roc_auc.toFixed(3)}</td>
                    <td className="px-3 py-3 font-mono-num">
                      {(row.test_recall * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 font-mono-num">{(row.test_f1 * 100).toFixed(1)}%</td>
                    <td className="pl-3 py-3 font-mono-num">{row.test_brier_score.toFixed(3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Limitations */}
      <section>
        <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          Limitations
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-neutral-600">
          {modelInfo.limitations.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
