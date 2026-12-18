import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import type { HealthResponse, ModelInfoResponse, PredictionResponse } from '../../types/clinical';

const MOCK_HEALTH: HealthResponse = {
  status: 'healthy',
  model_loaded: true,
  model_name: 'Logistic Regression',
  model_version: '1.0.0',
};

const MOCK_MODEL_INFO: ModelInfoResponse = {
  model_version: '1.0.0',
  trained_at: '2026-01-01T00:00:00+00:00',
  selected_model: 'Logistic Regression',
  selection_criterion: '5-fold Stratified Cross-Validation ROC-AUC',
  calibration_method: 'Platt scaling',
  dataset: {
    source: 'UCI Cleveland Heart Disease Dataset',
    source_url:
      'https://archive.ics.uci.edu/ml/machine-learning-databases/heart-disease/processed.cleveland.data',
    total_samples: 303,
    train_samples: 242,
    test_samples: 61,
    positive_cases: 139,
    negative_cases: 164,
    positive_rate: 0.4587,
    missing_values_imputed: { ca: 4, thal: 2 },
    feature_count: 13,
  },
  selected_model_metrics: {
    cv_roc_auc_mean: 0.902,
    cv_roc_auc_std: 0.031,
    accuracy: 0.869,
    precision: 0.857,
    recall: 0.857,
    f1_score: 0.857,
    roc_auc: 0.924,
    pr_auc: 0.915,
    brier_score: 0.108,
  },
  confusion_matrix: {
    true_negative: 29,
    false_positive: 4,
    false_negative: 4,
    true_positive: 24,
  },
  roc_curve: [
    { fpr: 0, tpr: 0 },
    { fpr: 0.12, tpr: 0.86 },
    { fpr: 1, tpr: 1 },
  ],
  calibration_curve: [
    { mean_predicted: 0.15, fraction_positive: 0.12 },
    { mean_predicted: 0.82, fraction_positive: 0.85 },
  ],
  global_feature_importance: [
    { feature: 'cp', label: 'Chest Pain Type', mean_abs_shap: 0.42, relative_importance: 0.25 },
  ],
  model_comparison: [
    {
      model: 'Logistic Regression',
      cv_roc_auc_mean: 0.902,
      cv_roc_auc_std: 0.031,
      cv_recall_mean: 0.83,
      test_accuracy: 0.869,
      test_precision: 0.857,
      test_recall: 0.857,
      test_f1: 0.857,
      test_roc_auc: 0.924,
      test_pr_auc: 0.915,
      test_brier_score: 0.108,
      best_params: { C: 0.5 },
    },
  ],
  limitations: ['Small 1988 Cleveland cohort of 303 patients.'],
};

function makePrediction(riskPct: number): PredictionResponse {
  const prob = riskPct / 100;
  return {
    probability: prob,
    risk_percentage: riskPct,
    risk_tier: prob < 0.35 ? 'low' : prob < 0.65 ? 'moderate' : 'high',
    prediction: prob >= 0.5 ? 1 : 0,
    threshold: 0.5,
    base_risk_rate: 0.4587,
    contributions: [
      {
        feature: 'cp',
        label: 'Chest Pain Type',
        display_value: 'Asymptomatic',
        shap_value: 0.48,
        direction: 'increases_risk',
        relative_impact: 0.4,
      },
      {
        feature: 'thalach',
        label: 'Max Heart Rate Achieved',
        display_value: '176 bpm',
        shap_value: -0.22,
        direction: 'decreases_risk',
        relative_impact: 0.2,
      },
    ],
    model_name: 'Logistic Regression',
    model_version: '1.0.0',
    disclaimer: 'Educational use only.',
  };
}

describe('CardioRisk Workbench', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts in standby with empty inputs and 0/13 completion before predicting', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.endsWith('/model-info')) {
        return new Response(JSON.stringify(MOCK_MODEL_INFO), { status: 200 });
      }
      return new Response(JSON.stringify(makePrediction(48.5)), { status: 200 });
    });

    render(<App />);

    expect(screen.getByText('--.-%')).toBeInTheDocument();
    expect(screen.getByText(/0 \/ 13 entered/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Age')).toHaveValue(null);

    const predictCalls = fetchSpy.mock.calls.filter(([url]) => String(url).endsWith('/predict'));
    expect(predictCalls).toHaveLength(0);
  });

  it('loads a sample profile, displays calibrated risk, SHAP drivers, and printable summary', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.endsWith('/model-info')) {
        return new Response(JSON.stringify(MOCK_MODEL_INFO), { status: 200 });
      }
      return new Response(JSON.stringify(makePrediction(48.5)), { status: 200 });
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Borderline Profile' }));

    const gaugeRegion = await screen.findByRole('region', {
      name: /Predicted cardiovascular risk/i,
    });
    expect(within(gaugeRegion).getByText('48.5%')).toBeInTheDocument();
    expect(within(gaugeRegion).getByText('Moderate Risk')).toBeInTheDocument();
    expect(screen.getByText(/SHAP Feature Attribution/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print clinical summary/i })).toBeEnabled();
    expect(
      screen.getByRole('article', { name: /Printable clinical risk summary/i }),
    ).toBeInTheDocument();
  });

  it('preserves clinical form inputs and active prediction across view navigation', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.endsWith('/model-info')) {
        return new Response(JSON.stringify(MOCK_MODEL_INFO), { status: 200 });
      }
      return new Response(JSON.stringify(makePrediction(2.1)), { status: 200 });
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Low-Risk Profile' }));
    const initialGauge = await screen.findByRole('region', {
      name: /Predicted cardiovascular risk/i,
    });
    expect(within(initialGauge).getByText('2.1%')).toBeInTheDocument();
    expect(screen.getByLabelText('Age')).toHaveValue(38);

    await user.click(screen.getByRole('button', { name: 'Saved' }));
    expect(screen.getByText(/No saved cases yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Assessment' }));
    expect(screen.getByLabelText('Age')).toHaveValue(38);
    const restoredGauge = screen.getByRole('region', {
      name: /Predicted cardiovascular risk/i,
    });
    expect(within(restoredGauge).getByText('2.1%')).toBeInTheDocument();
  });

  it('validates out-of-range clinical inputs inline', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      return new Response(JSON.stringify(MOCK_MODEL_INFO), { status: 200 });
    });

    const user = userEvent.setup();
    render(<App />);

    const ageInput = screen.getByLabelText('Age');
    await user.type(ageInput, '10');

    expect(await screen.findByText(/Minimum age is 18 years/i)).toBeInTheDocument();
  });

  it('supports pinning a baseline and comparing against another sample profile', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.endsWith('/model-info')) {
        return new Response(JSON.stringify(MOCK_MODEL_INFO), { status: 200 });
      }
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const risk = body.cp === 'asymptomatic' ? 84.2 : 12.4;
      return new Response(JSON.stringify(makePrediction(risk)), { status: 200 });
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Low-Risk Profile' }));

    const gaugeRegion = await screen.findByRole('region', {
      name: /Predicted cardiovascular risk/i,
    });
    expect(within(gaugeRegion).getByText('12.4%')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Pin as Baseline/i }));
    await user.click(screen.getByRole('button', { name: 'High-Risk Profile' }));

    await waitFor(() => {
      expect(within(gaugeRegion).getByText('84.2%')).toBeInTheDocument();
    });
    expect(screen.getByText(/BASELINE COMPARISON/i)).toBeInTheDocument();
  });

  it('shows graceful error state and recovers on retry', async () => {
    let failPredict = true;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/health')) {
        return new Response(JSON.stringify(MOCK_HEALTH), { status: 200 });
      }
      if (url.endsWith('/model-info')) {
        return new Response(JSON.stringify(MOCK_MODEL_INFO), { status: 200 });
      }
      if (failPredict) {
        return new Response(JSON.stringify({ detail: 'Model warming up' }), { status: 503 });
      }
      return new Response(JSON.stringify(makePrediction(31.0)), { status: 200 });
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Borderline Profile' }));
    expect(await screen.findByText(/Prediction request failed/i)).toBeInTheDocument();

    failPredict = false;
    await user.click(screen.getByRole('button', { name: /Retry Assessment/i }));

    const gaugeRegion = await screen.findByRole('region', {
      name: /Predicted cardiovascular risk/i,
    });
    expect(within(gaugeRegion).getByText('31.0%')).toBeInTheDocument();
  });
});
