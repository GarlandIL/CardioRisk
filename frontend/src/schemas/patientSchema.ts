import { z } from 'zod';
import type { PatientInput } from '../types/clinical';

function requiredNumber(options: {
  int?: boolean;
  min: number;
  max: number;
  minMsg: string;
  maxMsg: string;
  intMsg?: string;
}) {
  let numSchema = z.number({
    required_error: 'Required',
    invalid_type_error: 'Enter a valid number',
  });
  if (options.int) {
    numSchema = numSchema.int(options.intMsg ?? 'Must be a whole number');
  }
  numSchema = numSchema.min(options.min, options.minMsg).max(options.max, options.maxMsg);

  return z.preprocess((val) => {
    if (val === '' || val === null || val === undefined) return undefined;
    const parsed = typeof val === 'number' ? val : Number(val);
    return Number.isNaN(parsed) ? val : parsed;
  }, numSchema);
}

export const patientSchema = z.object({
  age: requiredNumber({
    int: true,
    min: 18,
    max: 110,
    minMsg: 'Minimum age is 18 years',
    maxMsg: 'Maximum age is 110 years',
    intMsg: 'Age must be a whole number',
  }),
  sex: z.enum(['female', 'male'], {
    errorMap: () => ({ message: 'Select biological sex' }),
  }),
  cp: z.enum(['typical_angina', 'atypical_angina', 'non_anginal', 'asymptomatic'], {
    errorMap: () => ({ message: 'Select chest pain type' }),
  }),
  trestbps: requiredNumber({
    int: true,
    min: 70,
    max: 250,
    minMsg: 'Range: 70–250 mm Hg',
    maxMsg: 'Range: 70–250 mm Hg',
    intMsg: 'Must be a whole number',
  }),
  chol: requiredNumber({
    int: true,
    min: 100,
    max: 600,
    minMsg: 'Range: 100–600 mg/dL',
    maxMsg: 'Range: 100–600 mg/dL',
    intMsg: 'Must be a whole number',
  }),
  fbs: z.boolean({
    required_error: 'Select Yes or No',
    invalid_type_error: 'Select Yes or No',
  }),
  restecg: z.enum(['normal', 'st_t_abnormality', 'lv_hypertrophy'], {
    errorMap: () => ({ message: 'Select resting ECG' }),
  }),
  thalach: requiredNumber({
    int: true,
    min: 60,
    max: 230,
    minMsg: 'Range: 60–230 bpm',
    maxMsg: 'Range: 60–230 bpm',
    intMsg: 'Must be a whole number',
  }),
  exang: z.boolean({
    required_error: 'Select Yes or No',
    invalid_type_error: 'Select Yes or No',
  }),
  oldpeak: requiredNumber({
    min: 0,
    max: 10,
    minMsg: 'Range: 0.0–10.0 mm',
    maxMsg: 'Range: 0.0–10.0 mm',
  }),
  slope: z.enum(['upsloping', 'flat', 'downsloping'], {
    errorMap: () => ({ message: 'Select ST slope' }),
  }),
  ca: requiredNumber({
    int: true,
    min: 0,
    max: 3,
    minMsg: 'Select 0–3 vessels',
    maxMsg: 'Select 0–3 vessels',
  }),
  thal: z.enum(['normal', 'fixed_defect', 'reversible_defect'], {
    errorMap: () => ({ message: 'Select thalassemia result' }),
  }),
});

export interface PatientFormDraft {
  age: string;
  sex: PatientInput['sex'] | '';
  cp: PatientInput['cp'] | '';
  trestbps: string;
  chol: string;
  fbs: boolean | null;
  restecg: PatientInput['restecg'] | '';
  thalach: string;
  exang: boolean | null;
  oldpeak: string;
  slope: PatientInput['slope'] | '';
  ca: string;
  thal: PatientInput['thal'] | '';
}

export const EMPTY_PATIENT_DRAFT: PatientFormDraft = {
  age: '',
  sex: '',
  cp: '',
  trestbps: '',
  chol: '',
  fbs: null,
  restecg: '',
  thalach: '',
  exang: null,
  oldpeak: '',
  slope: '',
  ca: '',
  thal: '',
};

export function toFormDraft(input: PatientInput): PatientFormDraft {
  return {
    age: String(input.age),
    sex: input.sex,
    cp: input.cp,
    trestbps: String(input.trestbps),
    chol: String(input.chol),
    fbs: input.fbs,
    restecg: input.restecg,
    thalach: String(input.thalach),
    exang: input.exang,
    oldpeak: String(input.oldpeak),
    slope: input.slope,
    ca: String(input.ca),
    thal: input.thal,
  };
}

export interface PatientPreset {
  id: 'low' | 'borderline' | 'high';
  name: string;
  subtitle: string;
  values: PatientInput;
}

export const PATIENT_PRESETS: PatientPreset[] = [
  {
    id: 'low',
    name: 'Low-Risk Profile',
    subtitle: '38F · Normal ECG · High exercise capacity',
    values: {
      age: 38,
      sex: 'female',
      cp: 'non_anginal',
      trestbps: 114,
      chol: 186,
      fbs: false,
      restecg: 'normal',
      thalach: 176,
      exang: false,
      oldpeak: 0.0,
      slope: 'upsloping',
      ca: 0,
      thal: 'normal',
    },
  },
  {
    id: 'borderline',
    name: 'Borderline Profile',
    subtitle: '54M · Elevated BP & lipids · Mild ST depression',
    values: {
      age: 54,
      sex: 'male',
      cp: 'atypical_angina',
      trestbps: 142,
      chol: 248,
      fbs: false,
      restecg: 'lv_hypertrophy',
      thalach: 148,
      exang: false,
      oldpeak: 1.4,
      slope: 'flat',
      ca: 1,
      thal: 'normal',
    },
  },
  {
    id: 'high',
    name: 'High-Risk Profile',
    subtitle: '63M · Asymptomatic ischemia · Reversible defect',
    values: {
      age: 63,
      sex: 'male',
      cp: 'asymptomatic',
      trestbps: 158,
      chol: 282,
      fbs: true,
      restecg: 'lv_hypertrophy',
      thalach: 114,
      exang: true,
      oldpeak: 2.8,
      slope: 'flat',
      ca: 2,
      thal: 'reversible_defect',
    },
  },
];

export const FIELD_HELP: Record<keyof PatientInput, string> = {
  age: 'Patient age in years (18–110).',
  sex: 'Biological sex recorded in the UCI Cleveland clinical protocol.',
  cp: 'Chest pain presentation. In the Cleveland cohort, asymptomatic (silent ischemia) correlates strongly with angiographic narrowing.',
  trestbps: 'Resting systolic blood pressure on hospital admission (70–250 mm Hg).',
  chol: 'Total serum cholesterol concentration (100–600 mg/dL).',
  fbs: 'Whether fasting blood glucose exceeds 120 mg/dL.',
  restecg: 'Resting 12-lead electrocardiogram interpretation.',
  thalach: 'Peak heart rate reached during treadmill stress testing (60–230 bpm).',
  exang: 'Whether chest pain (angina) was provoked by exercise testing.',
  oldpeak: 'ST-segment depression induced by exercise relative to rest (0.0–10.0 mm).',
  slope: 'Slope of the peak exercise ST segment.',
  ca: 'Number of major coronary vessels (0–3) colored by fluoroscopy.',
  thal: 'Thallium-201 myocardial perfusion scan result.',
};

export const FIELD_DISPLAY_NAMES: Record<keyof PatientInput, string> = {
  age: 'Age',
  sex: 'Biological Sex',
  cp: 'Chest Pain Type',
  trestbps: 'Resting BP',
  chol: 'Serum Cholesterol',
  fbs: 'Fasting Blood Sugar > 120',
  restecg: 'Resting ECG',
  thalach: 'Max Heart Rate',
  exang: 'Exercise Angina',
  oldpeak: 'ST Depression',
  slope: 'ST Slope',
  ca: 'Major Vessels (CA)',
  thal: 'Thalassemia',
};

const ENUM_LABELS: Record<string, string> = {
  female: 'Female',
  male: 'Male',
  typical_angina: 'Typical angina',
  atypical_angina: 'Atypical angina',
  non_anginal: 'Non-anginal pain',
  asymptomatic: 'Asymptomatic',
  normal: 'Normal',
  st_t_abnormality: 'ST-T wave abnormality',
  lv_hypertrophy: 'LV hypertrophy',
  upsloping: 'Upsloping',
  flat: 'Flat',
  downsloping: 'Downsloping',
  fixed_defect: 'Fixed defect',
  reversible_defect: 'Reversible defect',
};

export function formatClinicalValue(key: keyof PatientInput, value: PatientInput[keyof PatientInput]): string {
  switch (key) {
    case 'age':
      return `${value} yrs`;
    case 'trestbps':
      return `${value} mm Hg`;
    case 'chol':
      return `${value} mg/dL`;
    case 'thalach':
      return `${value} bpm`;
    case 'oldpeak':
      return `${Number(value).toFixed(1)} mm`;
    case 'ca':
      return `${value} vessel${Number(value) === 1 ? '' : 's'}`;
    case 'fbs':
      return value ? 'Yes (> 120 mg/dL)' : 'No (≤ 120 mg/dL)';
    case 'exang':
      return value ? 'Yes' : 'No';
    default:
      return ENUM_LABELS[String(value)] ?? String(value);
  }
}

export function encodeScenarioToSearchParams(input: PatientInput): string {
  const params = new URLSearchParams();
  (Object.entries(input) as Array<[keyof PatientInput, PatientInput[keyof PatientInput]]>).forEach(
    ([key, value]) => {
      params.set(key, String(value));
    },
  );
  return params.toString();
}

export function decodeScenarioFromSearchParams(search: string): PatientInput | null {
  const params = new URLSearchParams(search);
  if (!params.has('age') || !params.has('cp')) {
    return null;
  }

  const candidate = {
    age: params.get('age'),
    sex: params.get('sex'),
    cp: params.get('cp'),
    trestbps: params.get('trestbps'),
    chol: params.get('chol'),
    fbs: params.get('fbs') === 'true',
    restecg: params.get('restecg'),
    thalach: params.get('thalach'),
    exang: params.get('exang') === 'true',
    oldpeak: params.get('oldpeak'),
    slope: params.get('slope'),
    ca: params.get('ca'),
    thal: params.get('thal'),
  };

  const parsed = patientSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
