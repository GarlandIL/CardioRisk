export type Sex = 'female' | 'male';

export type ChestPainType =
  | 'typical_angina'
  | 'atypical_angina'
  | 'non_anginal'
  | 'asymptomatic';

export type RestingECG = 'normal' | 'st_t_abnormality' | 'lv_hypertrophy';

export type STSlope = 'upsloping' | 'flat' | 'downsloping';

export type Thalassemia = 'normal' | 'fixed_defect' | 'reversible_defect';

export type RiskTier = 'low' | 'moderate' | 'high';

export type ImpactDirection = 'increases_risk' | 'decreases_risk' | 'neutral';

export interface PatientInput {
  age: number;
  sex: Sex;
  cp: ChestPainType;
  trestbps: number;
  chol: number;
  fbs: boolean;
  restecg: RestingECG;
  thalach: number;
  exang: boolean;
  oldpeak: number;
  slope: STSlope;
  ca: number;
  thal: Thalassemia;
}

export interface FeatureContribution {
  feature: keyof PatientInput | string;
  label: string;
  display_value: string;
  shap_value: number;
  direction: ImpactDirection;
  relative_impact: number;
}

export interface PredictionResponse {
  probability: number;
  risk_percentage: number;
  risk_tier: RiskTier;
  prediction: 0 | 1;
  threshold: number;
  base_risk_rate: number;
  contributions: FeatureContribution[];
  model_name: string;
  model_version: string;
  disclaimer: string;
}

export interface HealthResponse {
  status: 'healthy' | 'degraded';
  model_loaded: boolean;
  model_name: string | null;
  model_version: string | null;
}

export interface ModelComparisonRow {
  model: string;
  cv_roc_auc_mean: number;
  cv_roc_auc_std: number;
  cv_recall_mean: number;
  test_accuracy: number;
  test_precision: number;
  test_recall: number;
  test_f1: number;
  test_roc_auc: number;
  test_pr_auc: number;
  test_brier_score: number;
  best_params: Record<string, string | number | null>;
}

export interface GlobalImportanceItem {
  feature: string;
  label: string;
  mean_abs_shap: number;
  relative_importance: number;
}

export interface ModelInfoResponse {
  model_version: string;
  trained_at: string;
  selected_model: string;
  selection_criterion: string;
  calibration_method: string;
  dataset: {
    source: string;
    source_url: string;
    total_samples: number;
    train_samples: number;
    test_samples: number;
    positive_cases: number;
    negative_cases: number;
    positive_rate: number;
    missing_values_imputed: Record<string, number>;
    feature_count: number;
  };
  selected_model_metrics: {
    cv_roc_auc_mean: number;
    cv_roc_auc_std: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    roc_auc: number;
    pr_auc: number;
    brier_score: number;
  };
  confusion_matrix: {
    true_negative: number;
    false_positive: number;
    false_negative: number;
    true_positive: number;
  };
  roc_curve: Array<{ fpr: number; tpr: number }>;
  calibration_curve: Array<{ mean_predicted: number; fraction_positive: number }>;
  global_feature_importance: GlobalImportanceItem[];
  model_comparison: ModelComparisonRow[];
  limitations: string[];
}

export interface SavedScenario {
  id: string;
  label: string;
  createdAt: string;
  input: PatientInput;
  result: PredictionResponse;
}
