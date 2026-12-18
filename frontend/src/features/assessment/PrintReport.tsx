import { FIELD_DISPLAY_NAMES, formatClinicalValue } from '../../schemas/patientSchema';
import type { PatientInput, PredictionResponse } from '../../types/clinical';

interface PrintReportProps {
  input: PatientInput | null;
  prediction: PredictionResponse | null;
}

const PARAMETER_ORDER: Array<keyof PatientInput> = [
  'age',
  'sex',
  'cp',
  'trestbps',
  'chol',
  'fbs',
  'restecg',
  'thalach',
  'exang',
  'oldpeak',
  'slope',
  'ca',
  'thal',
];

const TIER_LABELS = {
  low: 'Low estimated risk (< 35%)',
  moderate: 'Moderate estimated risk (35%-65%)',
  high: 'Elevated estimated risk (> 65%)',
} as const;

export function PrintReport({ input, prediction }: PrintReportProps) {
  if (!input || !prediction) {
    return null;
  }

  const generatedAt = new Date().toLocaleString();
  const baseRatePct = (prediction.base_risk_rate * 100).toFixed(1);

  return (
    <article
      aria-label="Printable clinical risk summary"
      className="hidden print:block text-[#111315]"
    >
      {/* Report Header */}
      <header className="flex items-end justify-between border-b-2 border-slate-900 pb-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            CardioRisk | Clinical Risk Summary
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
            Cardiovascular Risk Assessment
          </h1>
        </div>
        <div className="text-right font-mono-num text-[11px] text-slate-600">
          <p>Generated: {generatedAt}</p>
          <p>
            Model: {prediction.model_name} (v{prediction.model_version})
          </p>
        </div>
      </header>

      {/* Side-by-Side Body: Parameters Summary + Assessment Result */}
      <div className="mt-6 grid grid-cols-12 gap-8">
        {/* Left: Summary of Parameters Used */}
        <section className="col-span-5">
          <h2 className="border-b border-stone-300 pb-1.5 text-[11px] font-semibold uppercase tracking-widest text-stone-500">
            Parameters Used
          </h2>
          <dl className="mt-2 divide-y divide-stone-200 text-xs">
            {PARAMETER_ORDER.map((key) => (
              <div key={key} className="flex items-baseline justify-between gap-2 py-1.5">
                <dt className="text-stone-600">{FIELD_DISPLAY_NAMES[key]}</dt>
                <dd className="text-right font-mono-num font-medium text-stone-950">
                  {formatClinicalValue(key, input[key])}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Right: Risk Estimate & SHAP Attribution */}
        <section className="col-span-7 space-y-6">
          <div className="rounded-lg border border-stone-300 p-5">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-stone-500">
              Calibrated Risk Estimate
            </p>
            <div className="mt-2 flex items-baseline justify-between gap-4">
              <span className="font-mono-num text-4xl font-semibold text-stone-950">
                {prediction.risk_percentage.toFixed(1)}%
              </span>
              <span className="text-xs font-semibold text-stone-800">
                {TIER_LABELS[prediction.risk_tier]}
              </span>
            </div>
            <p className="mt-2 font-mono-num text-[11px] text-stone-500">
              Cohort baseline: {baseRatePct}% | Classification threshold:{' '}
              {(prediction.threshold * 100).toFixed(0)}%
            </p>
          </div>

          <div>
            <h2 className="border-b border-stone-300 pb-1.5 text-[11px] font-semibold uppercase tracking-widest text-stone-500">
              Key Feature Contributions (SHAP)
            </h2>
            <table className="mt-2 w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-left text-[10px] uppercase tracking-wider text-stone-500">
                  <th className="py-1.5 pr-2 font-medium">Factor</th>
                  <th className="py-1.5 px-2 font-medium">Recorded Value</th>
                  <th className="py-1.5 pl-2 text-right font-medium">SHAP Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {prediction.contributions.slice(0, 8).map((item) => (
                  <tr key={item.feature}>
                    <td className="py-1.5 pr-2 font-medium text-stone-800">{item.label}</td>
                    <td className="py-1.5 px-2 text-stone-600">{item.display_value}</td>
                    <td className="py-1.5 pl-2 text-right font-mono-num font-medium text-stone-900">
                      {item.shap_value > 0
                        ? `+${item.shap_value.toFixed(3)}`
                        : item.shap_value.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Print Disclaimer Footer */}
      <footer className="mt-8 border-t border-stone-300 pt-3 text-[10px] leading-relaxed text-stone-500">
        <strong>Disclaimer:</strong> {prediction.disclaimer}
      </footer>
    </article>
  );
}
