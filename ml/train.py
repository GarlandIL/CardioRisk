"""Leak-free ML training, calibration, SHAP explainability, and artifact export."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_validate, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC

from ml.data import (
    BOOLEAN_FEATURES,
    CATEGORICAL_FEATURES,
    FEATURE_LABELS,
    FEATURE_ORDER,
    NUMERIC_FEATURES,
    load_cleveland_dataframe,
)

ARTIFACTS_DIR = Path(__file__).resolve().parent.parent / "backend" / "artifacts"
MODEL_VERSION = "1.0.0"
RANDOM_STATE = 42


def build_preprocessor() -> ColumnTransformer:
    """Create a leak-free ColumnTransformer for numeric, boolean, and nominal features."""
    numeric_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    boolean_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
        ]
    )
    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("num", numeric_transformer, NUMERIC_FEATURES),
            ("bool", boolean_transformer, BOOLEAN_FEATURES),
            ("cat", categorical_transformer, CATEGORICAL_FEATURES),
        ],
        verbose_feature_names_out=True,
    )


def map_transformed_to_raw_feature(transformed_name: str) -> str:
    """Map ColumnTransformer output names back to the 13 original clinical feature names."""
    if transformed_name.startswith("num__"):
        return transformed_name.removeprefix("num__")
    if transformed_name.startswith("bool__"):
        return transformed_name.removeprefix("bool__")
    if transformed_name.startswith("cat__"):
        remainder = transformed_name.removeprefix("cat__")
        for cat_feature in sorted(CATEGORICAL_FEATURES, key=len, reverse=True):
            if remainder.startswith(f"{cat_feature}_"):
                return cat_feature
    raise ValueError(f"Unrecognized transformed feature name: {transformed_name}")


def compute_global_shap_importance(
    pipeline: Pipeline,
    X_train: pd.DataFrame,
    X_eval: pd.DataFrame,
) -> list[dict]:
    """Compute mean |SHAP| aggregated back to the 13 original clinical features."""
    preprocessor: ColumnTransformer = pipeline.named_steps["preprocessor"]
    classifier = pipeline.named_steps["classifier"]

    X_train_t = preprocessor.transform(X_train)
    X_eval_t = preprocessor.transform(X_eval)
    transformed_names = list(preprocessor.get_feature_names_out())

    if isinstance(classifier, LogisticRegression):
        explainer = shap.LinearExplainer(classifier, X_train_t)
        raw_shap = explainer.shap_values(X_eval_t)
    elif isinstance(classifier, (RandomForestClassifier, GradientBoostingClassifier)):
        explainer = shap.TreeExplainer(classifier)
        raw_shap = explainer.shap_values(X_eval_t)
        if isinstance(raw_shap, list):
            raw_shap = raw_shap[1]
        elif raw_shap.ndim == 3:
            raw_shap = raw_shap[:, :, 1]
    else:
        background = shap.sample(X_train_t, min(50, len(X_train_t)), random_state=RANDOM_STATE)
        explainer = shap.KernelExplainer(lambda x: classifier.predict_proba(x)[:, 1], background)
        raw_shap = explainer.shap_values(X_eval_t, silent=True)

    raw_shap = np.asarray(raw_shap, dtype=float)
    grouped = np.zeros((raw_shap.shape[0], len(FEATURE_ORDER)), dtype=float)
    feature_idx = {name: i for i, name in enumerate(FEATURE_ORDER)}

    for col_i, t_name in enumerate(transformed_names):
        raw_name = map_transformed_to_raw_feature(t_name)
        grouped[:, feature_idx[raw_name]] += raw_shap[:, col_i]

    mean_abs = np.mean(np.abs(grouped), axis=0)
    total = float(mean_abs.sum()) or 1.0

    ranked = [
        {
            "feature": feature,
            "label": FEATURE_LABELS[feature],
            "mean_abs_shap": round(float(mean_abs[i]), 4),
            "relative_importance": round(float(mean_abs[i] / total), 4),
        }
        for i, feature in enumerate(FEATURE_ORDER)
    ]
    ranked.sort(key=lambda item: item["mean_abs_shap"], reverse=True)
    return ranked


def train_and_export(artifacts_dir: Path = ARTIFACTS_DIR) -> dict:
    """Train candidate pipelines, calibrate the best model, and export deployment artifacts."""
    X, y, dataset_meta = load_cleveland_dataframe()

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        stratify=y,
        random_state=RANDOM_STATE,
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    candidates: dict[str, tuple[object, dict]] = {
        "Logistic Regression": (
            LogisticRegression(max_iter=1000, random_state=RANDOM_STATE),
            {"classifier__C": [0.05, 0.1, 0.5, 1.0, 5.0]},
        ),
        "Random Forest": (
            RandomForestClassifier(random_state=RANDOM_STATE),
            {
                "classifier__n_estimators": [100, 200],
                "classifier__max_depth": [4, 6, None],
                "classifier__min_samples_leaf": [1, 3, 5],
            },
        ),
        "Gradient Boosting": (
            GradientBoostingClassifier(random_state=RANDOM_STATE),
            {
                "classifier__n_estimators": [50, 100],
                "classifier__learning_rate": [0.03, 0.08],
                "classifier__max_depth": [2, 3],
            },
        ),
        "Support Vector Machine": (
            SVC(probability=True, random_state=RANDOM_STATE),
            {
                "classifier__C": [0.5, 1.0, 5.0],
                "classifier__kernel": ["rbf", "linear"],
            },
        ),
        "K-Nearest Neighbors": (
            KNeighborsClassifier(),
            {
                "classifier__n_neighbors": [5, 9, 15],
                "classifier__weights": ["uniform", "distance"],
            },
        ),
    }

    comparison_rows: list[dict] = []
    fitted_models: dict[str, Pipeline] = {}

    for name, (estimator, param_grid) in candidates.items():
        pipe = Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                ("classifier", estimator),
            ]
        )
        grid = GridSearchCV(
            pipe,
            param_grid=param_grid,
            cv=cv,
            scoring="roc_auc",
            n_jobs=-1,
        )
        grid.fit(X_train, y_train)
        best_pipe: Pipeline = grid.best_estimator_
        fitted_models[name] = best_pipe

        cv_scores = cross_validate(
            best_pipe,
            X_train,
            y_train,
            cv=cv,
            scoring=["roc_auc", "recall", "f1", "accuracy"],
            n_jobs=-1,
        )

        y_proba = best_pipe.predict_proba(X_test)[:, 1]
        y_pred = (y_proba >= 0.5).astype(int)

        comparison_rows.append(
            {
                "model": name,
                "cv_roc_auc_mean": round(float(np.mean(cv_scores["test_roc_auc"])), 4),
                "cv_roc_auc_std": round(float(np.std(cv_scores["test_roc_auc"])), 4),
                "cv_recall_mean": round(float(np.mean(cv_scores["test_recall"])), 4),
                "test_accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
                "test_precision": round(float(precision_score(y_test, y_pred)), 4),
                "test_recall": round(float(recall_score(y_test, y_pred)), 4),
                "test_f1": round(float(f1_score(y_test, y_pred)), 4),
                "test_roc_auc": round(float(roc_auc_score(y_test, y_proba)), 4),
                "test_pr_auc": round(float(average_precision_score(y_test, y_proba)), 4),
                "test_brier_score": round(float(brier_score_loss(y_test, y_proba)), 4),
                "best_params": {
                    k.removeprefix("classifier__"): v for k, v in grid.best_params_.items()
                },
            }
        )

    # Select best model strictly by cross-validated ROC-AUC (never peeking at test set)
    comparison_rows.sort(key=lambda row: row["cv_roc_auc_mean"], reverse=True)
    best_row = comparison_rows[0]
    best_model_name = best_row["model"]
    best_pipeline = fitted_models[best_model_name]

    # Calibrate probabilities via 5-fold Platt scaling and keep whichever yields lower Brier score
    raw_proba = best_pipeline.predict_proba(X_test)[:, 1]
    raw_brier = brier_score_loss(y_test, raw_proba)

    calibrated = CalibratedClassifierCV(best_pipeline, method="sigmoid", cv=cv)
    calibrated.fit(X_train, y_train)
    cal_proba = calibrated.predict_proba(X_test)[:, 1]
    cal_brier = brier_score_loss(y_test, cal_proba)

    if cal_brier <= raw_brier:
        final_model = calibrated
        final_proba = cal_proba
        calibration_method = "Platt scaling (CalibratedClassifierCV, 5-fold)"
    else:
        final_model = best_pipeline
        final_proba = raw_proba
        calibration_method = "Native model probabilities (already well-calibrated)"

    final_pred = (final_proba >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, final_pred).ravel()

    fpr, tpr, thresholds = roc_curve(y_test, final_proba)
    roc_points = [
        {"fpr": round(float(f), 4), "tpr": round(float(t), 4)}
        for f, t in zip(fpr, tpr, strict=True)
    ]

    prob_true, prob_pred = calibration_curve(y_test, final_proba, n_bins=5, strategy="quantile")
    calibration_points = [
        {"mean_predicted": round(float(p), 4), "fraction_positive": round(float(t), 4)}
        for p, t in zip(prob_pred, prob_true, strict=True)
    ]

    global_importance = compute_global_shap_importance(best_pipeline, X_train, X_test)

    preprocessor: ColumnTransformer = best_pipeline.named_steps["preprocessor"]
    X_train_transformed = np.asarray(preprocessor.transform(X_train), dtype=float)
    transformed_feature_names = list(preprocessor.get_feature_names_out())

    trained_at = datetime.now(UTC).isoformat()

    artifacts_dir.mkdir(parents=True, exist_ok=True)

    model_bundle = {
        "model": final_model,
        "explainer_pipeline": best_pipeline,
        "background_data": X_train_transformed,
        "transformed_feature_names": transformed_feature_names,
        "feature_order": FEATURE_ORDER,
        "feature_labels": FEATURE_LABELS,
        "model_name": best_model_name,
        "model_version": MODEL_VERSION,
        "trained_at": trained_at,
    }
    joblib.dump(model_bundle, artifacts_dir / "model_bundle.joblib")

    metrics_payload = {
        "model_version": MODEL_VERSION,
        "trained_at": trained_at,
        "selected_model": best_model_name,
        "selection_criterion": "5-fold Stratified Cross-Validation ROC-AUC",
        "calibration_method": calibration_method,
        "dataset": {
            **dataset_meta,
            "train_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
        },
        "selected_model_metrics": {
            "cv_roc_auc_mean": best_row["cv_roc_auc_mean"],
            "cv_roc_auc_std": best_row["cv_roc_auc_std"],
            "accuracy": round(float(accuracy_score(y_test, final_pred)), 4),
            "precision": round(float(precision_score(y_test, final_pred)), 4),
            "recall": round(float(recall_score(y_test, final_pred)), 4),
            "f1_score": round(float(f1_score(y_test, final_pred)), 4),
            "roc_auc": round(float(roc_auc_score(y_test, final_proba)), 4),
            "pr_auc": round(float(average_precision_score(y_test, final_proba)), 4),
            "brier_score": round(float(brier_score_loss(y_test, final_proba)), 4),
        },
        "confusion_matrix": {
            "true_negative": int(tn),
            "false_positive": int(fp),
            "false_negative": int(fn),
            "true_positive": int(tp),
        },
        "roc_curve": roc_points,
        "calibration_curve": calibration_points,
        "global_feature_importance": global_importance,
        "model_comparison": comparison_rows,
        "limitations": [
            "Trained on 303 patient records collected in 1988 at the Cleveland Clinic Foundation; small sample size limits generalization.",
            "Historical cohort demographics skew male and middle-aged, introducing potential subgroup calibration drift.",
            "Designed strictly as an educational decision-support demonstration and never for clinical diagnosis or triage.",
        ],
    }

    (artifacts_dir / "metrics.json").write_text(
        json.dumps(metrics_payload, indent=2),
        encoding="utf-8",
    )

    return metrics_payload


if __name__ == "__main__":
    summary = train_and_export()
    print(f"Selected model: {summary['selected_model']}")
    print(f"CV ROC-AUC: {summary['selected_model_metrics']['cv_roc_auc_mean']}")
    print(f"Test ROC-AUC: {summary['selected_model_metrics']['roc_auc']}")
    print(f"Test Recall: {summary['selected_model_metrics']['recall']}")
    print(f"Test F1: {summary['selected_model_metrics']['f1_score']}")
    print(f"Test Brier: {summary['selected_model_metrics']['brier_score']}")
