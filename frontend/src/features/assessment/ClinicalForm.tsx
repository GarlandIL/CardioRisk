import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import {
  EMPTY_PATIENT_DRAFT,
  FIELD_HELP,
  PATIENT_PRESETS,
  formatClinicalValue,
  patientSchema,
  toFormDraft,
  type PatientFormDraft,
  type PatientPreset,
} from '../../schemas/patientSchema';
import type { PatientInput } from '../../types/clinical';

export interface DomainProgress {
  demographics: number;
  vitals: number;
  stress: number;
  total: number;
}

type StepIndex = 0 | 1 | 2;

interface ClinicalFormProps {
  savedDraft: PatientFormDraft;
  draftVersion: number;
  activePresetId: PatientPreset['id'] | null;
  baselineInput: PatientInput | null;
  hasPrediction: boolean;
  onDraftChange: (draft: PatientFormDraft, presetId: PatientPreset['id'] | null) => void;
  onValidChange: (values: PatientInput) => void;
  onSubmitImmediate: (values: PatientInput) => void;
  onClear: () => void;
  onProgressChange?: (progress: DomainProgress) => void;
}

interface NumberSliderFieldProps {
  id: keyof PatientFormDraft;
  label: string;
  unit: string;
  min: number;
  max: number;
  step?: number;
  defaultAnchor: number;
  value: string;
  helpText: string;
  baselineValue?: number | null;
  baselineDiff?: string | null;
  error?: string;
  onChange: (value: string) => void;
}

function NumberSliderField({
  id,
  label,
  unit,
  min,
  max,
  step = 1,
  defaultAnchor,
  value,
  helpText,
  baselineValue,
  baselineDiff,
  error,
  onChange,
}: NumberSliderFieldProps) {
  const errorId = `${id}-error`;
  const parsed = value !== '' && !Number.isNaN(Number(value)) ? Number(value) : null;
  const sliderVal = parsed !== null ? Math.min(Math.max(parsed, min), max) : defaultAnchor;
  const fillPct = ((sliderVal - min) / (max - min)) * 100;
  const baselinePct =
    baselineValue !== undefined && baselineValue !== null
      ? Math.min(Math.max(((baselineValue - min) / (max - min)) * 100, 0), 100)
      : null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <label
            htmlFor={id}
            title={helpText}
            className="text-[13px] font-medium text-neutral-900"
          >
            {label}
          </label>
          {baselineDiff && (
            <span className="font-mono-num text-[11px] text-neutral-400">
              was {baselineDiff}
            </span>
          )}
        </div>

        <div className="relative w-[112px] shrink-0">
          <input
            id={id}
            name={id}
            type="number"
            inputMode={step < 1 ? 'decimal' : 'numeric'}
            min={min}
            max={max}
            step={step}
            placeholder={step < 1 ? `${min.toFixed(1)}-${max.toFixed(1)}` : `${min}-${max}`}
            value={value}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => onChange(e.target.value)}
            className={`w-full rounded-lg border py-1 pl-2.5 pr-12 text-right font-mono-num text-[13px] font-medium text-neutral-900 placeholder:font-normal placeholder:text-[11px] placeholder:text-neutral-300 transition-colors focus:outline-none ${
              error
                ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                : 'border-neutral-200 bg-white hover:border-neutral-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15'
            }`}
          />
          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono-num text-[11px] text-neutral-400">
            {unit}
          </span>
        </div>
      </div>

      <div className="relative flex h-5 items-center">
        {/* Visual rail + primary-colored progress fill */}
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 h-[5px] -translate-y-1/2 overflow-hidden rounded-full bg-neutral-200/90"
          aria-hidden="true"
        >
          {parsed !== null && (
            <div
              className="h-full rounded-full bg-blue-600 transition-[width] duration-75"
              style={{ width: `${fillPct}%` }}
            />
          )}
        </div>

        {baselinePct !== null && (
          <span
            title={`Baseline: ${baselineValue} ${unit}`}
            style={{ left: `${baselinePct}%` }}
            className="pointer-events-none absolute top-1/2 z-10 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-neutral-500/70"
            aria-hidden="true"
          />
        )}

        <input
          type="range"
          aria-label={`Adjust ${label}`}
          min={min}
          max={max}
          step={step}
          value={sliderVal}
          onChange={(e) => onChange(e.target.value)}
          className={`minimal-slider relative z-20 h-5 w-full ${
            parsed === null ? 'minimal-slider-empty' : ''
          }`}
        />
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

interface SegmentedFieldProps {
  id: string;
  label: string;
  helpText: string;
  options: Array<{ label: string; value: string }>;
  columnsClass?: string;
  value: string | null;
  baselineDiff?: string | null;
  error?: string;
  onChange: (value: string) => void;
}

function SegmentedField({
  id,
  label,
  helpText,
  options,
  columnsClass = 'grid-cols-2',
  value,
  baselineDiff,
  error,
  onChange,
}: SegmentedFieldProps) {
  const labelId = `${id}-label`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2">
        <span
          id={labelId}
          title={helpText}
          className="text-[13px] font-medium text-neutral-900"
        >
          {label}
        </span>
        {baselineDiff && (
          <span className="font-mono-num text-[11px] text-neutral-400">was {baselineDiff}</span>
        )}
      </div>

      <div
        role="group"
        aria-labelledby={labelId}
        className={`grid ${columnsClass} overflow-hidden rounded-lg border divide-x ${
          error
            ? 'border-rose-300 divide-rose-200'
            : 'border-neutral-200 divide-neutral-200'
        }`}
      >
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(opt.value)}
              className={`px-3 py-1.5 text-center text-[13px] font-medium transition-colors focus:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600/30 ${
                selected
                  ? 'bg-blue-50 text-blue-700 font-semibold shadow-[inset_0_0_0_1px_rgba(37,99,235,0.28)]'
                  : 'bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

function countFilled(values: Array<string | boolean | null>): number {
  return values.filter((v) => v !== '' && v !== null).length;
}

const PRESET_SHORT: Record<PatientPreset['id'], string> = {
  low: 'Low',
  borderline: 'Borderline',
  high: 'High',
};

export function ClinicalForm({
  savedDraft,
  draftVersion,
  activePresetId,
  baselineInput,
  hasPrediction,
  onDraftChange,
  onValidChange,
  onSubmitImmediate,
  onClear,
  onProgressChange,
}: ClinicalFormProps) {
  const [step, setStep] = useState<StepIndex>(0);

  const {
    watch,
    setValue,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<PatientFormDraft>({
    resolver: zodResolver(patientSchema),
    defaultValues: savedDraft,
    mode: 'onTouched',
  });

  useEffect(() => {
    if (draftVersion > 0) {
      reset(savedDraft);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftVersion, reset]);

  const draft = watch();

  const demographicsDone = countFilled([draft.age, draft.sex, draft.cp]);
  const vitalsDone = countFilled([draft.trestbps, draft.chol, draft.fbs, draft.restecg]);
  const stressDone = countFilled([
    draft.thalach,
    draft.oldpeak,
    draft.exang,
    draft.slope,
    draft.ca,
    draft.thal,
  ]);
  const totalDone = demographicsDone + vitalsDone + stressDone;

  useEffect(() => {
    onProgressChange?.({
      demographics: demographicsDone,
      vitals: vitalsDone,
      stress: stressDone,
      total: totalDone,
    });
  }, [demographicsDone, vitalsDone, stressDone, totalDone, onProgressChange]);

  const updateField = <K extends keyof PatientFormDraft>(field: K, val: PatientFormDraft[K]) => {
    setValue(field, val as never, { shouldValidate: true, shouldDirty: true, shouldTouch: true });

    const nextDraft: PatientFormDraft = { ...draft, [field]: val };
    onDraftChange(nextDraft, null);

    const parsed = patientSchema.safeParse(nextDraft);
    if (parsed.success && hasPrediction) {
      onValidChange(parsed.data);
    }
  };

  const applyPreset = (preset: PatientPreset) => {
    const nextDraft = toFormDraft(preset.values);
    reset(nextDraft);
    onDraftChange(nextDraft, preset.id);
    onSubmitImmediate(preset.values);
  };

  const handleClear = () => {
    reset(EMPTY_PATIENT_DRAFT);
    onDraftChange(EMPTY_PATIENT_DRAFT, null);
    setStep(0);
    onClear();
  };

  const getBaselineDiff = (key: keyof PatientInput, currentRaw: string | boolean | null) => {
    if (!baselineInput || currentRaw === '' || currentRaw === null) return null;
    const baseVal = baselineInput[key];
    if (typeof baseVal === 'boolean') {
      if (Boolean(currentRaw) === baseVal) return null;
    } else if (typeof baseVal === 'number') {
      if (Number(currentRaw) === baseVal) return null;
    } else if (String(currentRaw) === String(baseVal)) {
      return null;
    }
    return formatClinicalValue(key, baseVal);
  };

  const steps: Array<{ index: StepIndex; label: string; done: number; total: number }> = [
    { index: 0, label: 'Patient', done: demographicsDone, total: 3 },
    { index: 1, label: 'Vitals', done: vitalsDone, total: 4 },
    { index: 2, label: 'Stress test', done: stressDone, total: 6 },
  ];

  const onInvalidSubmit = (fieldErrors: typeof errors) => {
    if (fieldErrors.age || fieldErrors.sex || fieldErrors.cp) {
      setStep(0);
    } else if (
      fieldErrors.trestbps ||
      fieldErrors.chol ||
      fieldErrors.fbs ||
      fieldErrors.restecg
    ) {
      setStep(1);
    } else {
      setStep(2);
    }
  };

  return (
    <form
      onSubmit={handleSubmit((rawData) => {
        const parsed = patientSchema.safeParse(rawData);
        if (parsed.success) {
          onSubmitImmediate(parsed.data);
        }
      }, onInvalidSubmit)}
      noValidate
    >
      {/* Minimalist 3-Step Navigation Bar */}
      <div
        role="tablist"
        aria-label="Assessment steps"
        className="flex items-center gap-7 border-b border-neutral-200"
      >
        {steps.map((s) => {
          const active = step === s.index;
          const complete = s.done === s.total;
          return (
            <button
              key={s.label}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(s.index)}
              className={`relative flex items-center gap-2 pb-2.5 text-[13px] font-medium transition-colors focus:outline-none ${
                active ? 'text-blue-700' : 'text-neutral-400 hover:text-neutral-700'
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full font-mono-num text-[11px] transition-colors ${
                  complete
                    ? 'bg-emerald-600 text-white'
                    : active
                      ? 'bg-blue-600 text-white'
                      : 'bg-neutral-100 text-neutral-500'
                }`}
              >
                {complete ? <Check className="h-3 w-3" aria-hidden="true" /> : s.index + 1}
              </span>
              <span>{s.label}</span>
              {active && (
                <span
                  className="absolute inset-x-0 -bottom-px h-[2px] bg-blue-600"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Unified Single-Column Spine Across All 3 Steps */}
      <div className="mt-5">
        {step === 0 && (
          <div className="space-y-5">
            <NumberSliderField
              id="age"
              label="Age"
              unit="yrs"
              min={18}
              max={110}
              defaultAnchor={54}
              value={draft.age}
              helpText={FIELD_HELP.age}
              baselineValue={baselineInput?.age ?? null}
              baselineDiff={getBaselineDiff('age', draft.age)}
              error={errors.age?.message}
              onChange={(val) => updateField('age', val)}
            />

            <SegmentedField
              id="sex"
              label="Biological sex"
              helpText={FIELD_HELP.sex}
              value={draft.sex || null}
              baselineDiff={getBaselineDiff('sex', draft.sex || null)}
              error={errors.sex?.message}
              options={[
                { label: 'Female', value: 'female' },
                { label: 'Male', value: 'male' },
              ]}
              onChange={(val) => updateField('sex', val as PatientInput['sex'])}
            />

            <SegmentedField
              id="cp"
              label="Chest pain presentation"
              helpText={FIELD_HELP.cp}
              columnsClass="grid-cols-2 sm:grid-cols-4"
              value={draft.cp || null}
              baselineDiff={getBaselineDiff('cp', draft.cp || null)}
              error={errors.cp?.message}
              options={[
                { label: 'Typical', value: 'typical_angina' },
                { label: 'Atypical', value: 'atypical_angina' },
                { label: 'Non-anginal', value: 'non_anginal' },
                { label: 'Asymptomatic', value: 'asymptomatic' },
              ]}
              onChange={(val) => updateField('cp', val as PatientInput['cp'])}
            />
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <NumberSliderField
              id="trestbps"
              label="Resting blood pressure"
              unit="mmHg"
              min={70}
              max={250}
              defaultAnchor={125}
              value={draft.trestbps}
              helpText={FIELD_HELP.trestbps}
              baselineValue={baselineInput?.trestbps ?? null}
              baselineDiff={getBaselineDiff('trestbps', draft.trestbps)}
              error={errors.trestbps?.message}
              onChange={(val) => updateField('trestbps', val)}
            />

            <NumberSliderField
              id="chol"
              label="Serum cholesterol"
              unit="mg/dL"
              min={100}
              max={600}
              defaultAnchor={210}
              value={draft.chol}
              helpText={FIELD_HELP.chol}
              baselineValue={baselineInput?.chol ?? null}
              baselineDiff={getBaselineDiff('chol', draft.chol)}
              error={errors.chol?.message}
              onChange={(val) => updateField('chol', val)}
            />

            <SegmentedField
              id="fbs"
              label="Fasting blood glucose > 120 mg/dL"
              helpText={FIELD_HELP.fbs}
              value={draft.fbs === null ? null : String(draft.fbs)}
              baselineDiff={getBaselineDiff('fbs', draft.fbs)}
              error={errors.fbs?.message}
              options={[
                { label: 'No', value: 'false' },
                { label: 'Yes', value: 'true' },
              ]}
              onChange={(val) => updateField('fbs', val === 'true')}
            />

            <SegmentedField
              id="restecg"
              label="Resting ECG"
              helpText={FIELD_HELP.restecg}
              columnsClass="grid-cols-3"
              value={draft.restecg || null}
              baselineDiff={getBaselineDiff('restecg', draft.restecg || null)}
              error={errors.restecg?.message}
              options={[
                { label: 'Normal', value: 'normal' },
                { label: 'ST-T abnormality', value: 'st_t_abnormality' },
                { label: 'LV hypertrophy', value: 'lv_hypertrophy' },
              ]}
              onChange={(val) => updateField('restecg', val as PatientInput['restecg'])}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3.5">
            <NumberSliderField
              id="thalach"
              label="Max heart rate"
              unit="bpm"
              min={60}
              max={230}
              defaultAnchor={150}
              value={draft.thalach}
              helpText={FIELD_HELP.thalach}
              baselineValue={baselineInput?.thalach ?? null}
              baselineDiff={getBaselineDiff('thalach', draft.thalach)}
              error={errors.thalach?.message}
              onChange={(val) => updateField('thalach', val)}
            />

            <NumberSliderField
              id="oldpeak"
              label="ST depression"
              unit="mm"
              min={0}
              max={10}
              step={0.1}
              defaultAnchor={1.0}
              value={draft.oldpeak}
              helpText={FIELD_HELP.oldpeak}
              baselineValue={baselineInput?.oldpeak ?? null}
              baselineDiff={getBaselineDiff('oldpeak', draft.oldpeak)}
              error={errors.oldpeak?.message}
              onChange={(val) => updateField('oldpeak', val)}
            />

            <SegmentedField
              id="exang"
              label="Exercise-induced angina"
              helpText={FIELD_HELP.exang}
              value={draft.exang === null ? null : String(draft.exang)}
              baselineDiff={getBaselineDiff('exang', draft.exang)}
              error={errors.exang?.message}
              options={[
                { label: 'No', value: 'false' },
                { label: 'Yes', value: 'true' },
              ]}
              onChange={(val) => updateField('exang', val === 'true')}
            />

            <SegmentedField
              id="ca"
              label="Major vessels (fluoroscopy)"
              helpText={FIELD_HELP.ca}
              columnsClass="grid-cols-4"
              value={draft.ca || null}
              baselineDiff={getBaselineDiff('ca', draft.ca || null)}
              error={errors.ca?.message}
              options={[
                { label: '0', value: '0' },
                { label: '1', value: '1' },
                { label: '2', value: '2' },
                { label: '3', value: '3' },
              ]}
              onChange={(val) => updateField('ca', val)}
            />

            <SegmentedField
              id="slope"
              label="Peak ST slope"
              helpText={FIELD_HELP.slope}
              columnsClass="grid-cols-3"
              value={draft.slope || null}
              baselineDiff={getBaselineDiff('slope', draft.slope || null)}
              error={errors.slope?.message}
              options={[
                { label: 'Upsloping', value: 'upsloping' },
                { label: 'Flat', value: 'flat' },
                { label: 'Downsloping', value: 'downsloping' },
              ]}
              onChange={(val) => updateField('slope', val as PatientInput['slope'])}
            />

            <SegmentedField
              id="thal"
              label="Thalassemia scan"
              helpText={FIELD_HELP.thal}
              columnsClass="grid-cols-3"
              value={draft.thal || null}
              baselineDiff={getBaselineDiff('thal', draft.thal || null)}
              error={errors.thal?.message}
              options={[
                { label: 'Normal', value: 'normal' },
                { label: 'Fixed defect', value: 'fixed_defect' },
                { label: 'Reversible', value: 'reversible_defect' },
              ]}
              onChange={(val) => updateField('thal', val as PatientInput['thal'])}
            />
          </div>
        )}
      </div>

      {/* Anchored Step Footer */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-100 pt-4">
        <div className="flex items-center gap-2.5">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev - 1) as StepIndex)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3.5 py-2 text-[13px] font-medium text-neutral-700 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
          )}

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev + 1) as StepIndex)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <span>{step === 0 ? 'Next: Vitals' : 'Next: Stress test'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : !hasPrediction ? (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <span>Calculate risk</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <span className="text-xs font-medium text-blue-600">Live updates active</span>
          )}
        </div>

        {/* Quiet Sample Case Links + Reset */}
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span className="mr-1 text-neutral-400">Sample:</span>
          {PATIENT_PRESETS.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-label={preset.name}
                title={preset.subtitle}
                onClick={() => applyPreset(preset)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/25'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                }`}
              >
                {PRESET_SHORT[preset.id]}
              </button>
            );
          })}

          {(totalDone > 0 || hasPrediction) && (
            <>
              <span className="mx-1.5 h-3 w-px bg-neutral-200" aria-hidden="true" />
              <button
                type="button"
                onClick={handleClear}
                className="text-neutral-400 transition-colors hover:text-neutral-900"
              >
                Reset
              </button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
