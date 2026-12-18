"""Inference and SHAP explainability service for heart disease risk assessment."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression

from backend.app.schemas import (
    FeatureContribution,
    PatientInput,
    PredictionResponse,
    RiskTier,
)

CATEGORICAL_FEATURES = ["sex", "cp", "restecg", "slope", "thal"]

DISCLAIMER_TEXT = (
    "Educational clinical decision-support demonstration trained on the 1988 UCI "
    "Cleveland Heart Disease dataset (303 records). Not intended for medical "
    "diagnosis, triage, or treatment decisions."
)

ENUM_DISPLAY_LABELS: dict[str, str] = {
    "female": "Female",
    "male": "Male",
    "typical_angina": "Typical Angina",
    "atypical_angina": "Atypical Angina",
    "non_anginal": "Non-Anginal Pain",
    "asymptomatic": "Asymptomatic",
    "normal": "Normal",
    "st_t_abnormality": "ST-T Wave Abnormality",
    "lv_hypertrophy": "LV Hypertrophy",
    "upsloping": "Upsloping",
    "flat": "Flat",
    "downsloping": "Downsloping",
    "fixed_defect": "Fixed Defect",
    "reversible_defect": "Reversible Defect",
}


def _map_transformed_to_raw(transformed_name: str) -> str:
    if transformed_name.startswith("num__"):
        return transformed_name.removeprefix("num__")
    if transformed_name.startswith("bool__"):
        return transformed_name.removeprefix("bool__")
    if transformed_name.startswith("cat__"):
        remainder = transformed_name.removeprefix("cat__")
        for cat_feature in sorted(CATEGORICAL_FEATURES, key=len, reverse=True):
            if remainder.startswith(f"{cat_feature}_"):
                return cat_feature
    raise ValueError(f"Unexpected transformed feature name: {transformed_name}")


def _format_display_value(feature: str, raw_value: Any) -> str:
    if feature == "age":
        return f"{raw_value} yrs"
    if feature == "trestbps":
        return f"{raw_value} mm Hg"
    if feature == "chol":
        return f"{raw_value} mg/dL"
    if feature == "thalach":
        return f"{raw_value} bpm"
    if feature == "oldpeak":
        return f"{raw_value:.1f} mm"
    if feature == "ca":
        return f"{raw_value} vessel{'s' if raw_value != 1 else ''}"
    if feature == "fbs":
        return "> 120 mg/dL" if raw_value else "<= 120 mg/dL"
    if feature == "exang":
        return "Yes" if raw_value else "No"
    return ENUM_DISPLAY_LABELS.get(str(raw_value), str(raw_value))


def _classify_risk_tier(probability: float) -> RiskTier:
    if probability < 0.35:
        return "low"
    if probability < 0.65:
        return "moderate"
    return "high"


class HeartRiskService:
    """Encapsulates model loading, calibrated inference, and SHAP feature attribution."""

    def __init__(self, artifacts_dir: Path) -> None:
        self.artifacts_dir = artifacts_dir
        self.bundle: dict[str, Any] | None = None
        self.metrics: dict[str, Any] | None = None
        self._explainer: Any = None
        self._column_to_feature_idx: list[int] = []

    @property
    def is_loaded(self) -> bool:
        return self.bundle is not None and self.metrics is not None

    @property
    def model_name(self) -> str | None:
        return self.bundle["model_name"] if self.bundle else None

    @property
    def model_version(self) -> str | None:
        return self.bundle["model_version"] if self.bundle else None

    def load(self) -> None:
        bundle_path = self.artifacts_dir / "model_bundle.joblib"
        metrics_path = self.artifacts_dir / "metrics.json"

        if not bundle_path.exists() or not metrics_path.exists():
            raise FileNotFoundError(
                f"Model artifacts not found in {self.artifacts_dir}. "
                "Run `python -m ml.train` to generate them."
            )

        self.bundle = joblib.load(bundle_path)
        self.metrics = json.loads(metrics_path.read_text(encoding="utf-8"))

        feature_order: list[str] = self.bundle["feature_order"]
        feature_idx = {name: i for i, name in enumerate(feature_order)}
        transformed_names: list[str] = self.bundle["transformed_feature_names"]
        self._column_to_feature_idx = [
            feature_idx[_map_transformed_to_raw(t_name)] for t_name in transformed_names
        ]

        classifier = self.bundle["explainer_pipeline"].named_steps["classifier"]
        background = self.bundle["background_data"]

        if isinstance(classifier, LogisticRegression):
            self._explainer = shap.LinearExplainer(classifier, background)
        elif isinstance(classifier, (RandomForestClassifier, GradientBoostingClassifier)):
            self._explainer = shap.TreeExplainer(classifier)
        else:
            bg_sample = shap.sample(background, min(50, len(background)), random_state=42)
            self._explainer = shap.KernelExplainer(
                lambda x: classifier.predict_proba(x)[:, 1], bg_sample
            )

    def get_model_info(self) -> dict[str, Any]:
        if not self.is_loaded or self.metrics is None:
            raise RuntimeError("Model service has not been loaded.")
        return self.metrics

    def _compute_contributions(
        self,
        patient: PatientInput,
        input_df: pd.DataFrame,
    ) -> list[FeatureContribution]:
        assert self.bundle is not None
        preprocessor = self.bundle["explainer_pipeline"].named_steps["preprocessor"]
        transformed = np.asarray(preprocessor.transform(input_df), dtype=float)

        classifier = self.bundle["explainer_pipeline"].named_steps["classifier"]
        if isinstance(classifier, LogisticRegression):
            raw_shap = self._explainer.shap_values(transformed)
        elif isinstance(classifier, (RandomForestClassifier, GradientBoostingClassifier)):
            raw_shap = self._explainer.shap_values(transformed)
            if isinstance(raw_shap, list):
                raw_shap = raw_shap[1]
            elif np.ndim(raw_shap) == 3:
                raw_shap = raw_shap[:, :, 1]
        else:
            raw_shap = self._explainer.shap_values(transformed, silent=True)

        row_shap = np.asarray(raw_shap, dtype=float).reshape(-1)

        feature_order: list[str] = self.bundle["feature_order"]
        feature_labels: dict[str, str] = self.bundle["feature_labels"]

        grouped = np.zeros(len(feature_order), dtype=float)
        for col_i, f_idx in enumerate(self._column_to_feature_idx):
            grouped[f_idx] += row_shap[col_i]

        total_abs = float(np.sum(np.abs(grouped))) or 1.0
        patient_dict = patient.model_dump()

        contributions: list[FeatureContribution] = []
        for idx, feature in enumerate(feature_order):
            val = float(grouped[idx])
            if abs(val) < 1e-4:
                direction = "neutral"
            elif val > 0:
                direction = "increases_risk"
            else:
                direction = "decreases_risk"

            contributions.append(
                FeatureContribution(
                    feature=feature,
                    label=feature_labels[feature],
                    display_value=_format_display_value(feature, patient_dict[feature]),
                    shap_value=round(val, 4),
                    direction=direction,
                    relative_impact=round(abs(val) / total_abs, 4),
                )
            )

        contributions.sort(key=lambda item: abs(item.shap_value), reverse=True)
        return contributions

    def predict(self, patient: PatientInput) -> PredictionResponse:
        if not self.is_loaded or self.bundle is None or self.metrics is None:
            raise RuntimeError("Model service has not been loaded.")

        feature_order: list[str] = self.bundle["feature_order"]
        raw_payload = patient.model_dump()
        row = {
            key: (float(raw_payload[key]) if isinstance(raw_payload[key], bool) else raw_payload[key])
            for key in feature_order
        }
        input_df = pd.DataFrame([row], columns=feature_order)

        probability = float(self.bundle["model"].predict_proba(input_df)[0, 1])
        probability = min(max(probability, 0.0), 1.0)
        prediction = 1 if probability >= 0.5 else 0

        contributions = self._compute_contributions(patient, input_df)

        return PredictionResponse(
            probability=round(probability, 4),
            risk_percentage=round(probability * 100.0, 1),
            risk_tier=_classify_risk_tier(probability),
            prediction=prediction,
            threshold=0.5,
            base_risk_rate=float(self.metrics["dataset"]["positive_rate"]),
            contributions=contributions,
            model_name=self.bundle["model_name"],
            model_version=self.bundle["model_version"],
            disclaimer=DISCLAIMER_TEXT,
        )
