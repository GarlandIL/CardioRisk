"""UCI Cleveland Heart Disease dataset loader and schema definitions."""

from __future__ import annotations

import ssl
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import pandas as pd

try:
    import certifi
except ImportError:  # pragma: no cover
    certifi = None

UCI_CLEVELAND_URL = (
    "https://archive.ics.uci.edu/ml/machine-learning-databases/"
    "heart-disease/processed.cleveland.data"
)

RAW_COLUMNS = [
    "age",
    "sex",
    "cp",
    "trestbps",
    "chol",
    "fbs",
    "restecg",
    "thalach",
    "exang",
    "oldpeak",
    "slope",
    "ca",
    "thal",
    "num",
]

NUMERIC_FEATURES = ["age", "trestbps", "chol", "thalach", "oldpeak", "ca"]
CATEGORICAL_FEATURES = ["sex", "cp", "restecg", "slope", "thal"]
BOOLEAN_FEATURES = ["fbs", "exang"]

FEATURE_ORDER = [
    "age",
    "sex",
    "cp",
    "trestbps",
    "chol",
    "fbs",
    "restecg",
    "thalach",
    "exang",
    "oldpeak",
    "slope",
    "ca",
    "thal",
]

FEATURE_LABELS: dict[str, str] = {
    "age": "Age",
    "sex": "Biological Sex",
    "cp": "Chest Pain Type",
    "trestbps": "Resting Blood Pressure",
    "chol": "Serum Cholesterol",
    "fbs": "Fasting Blood Sugar > 120 mg/dL",
    "restecg": "Resting ECG",
    "thalach": "Max Heart Rate Achieved",
    "exang": "Exercise-Induced Angina",
    "oldpeak": "ST Depression (Oldpeak)",
    "slope": "Peak Exercise ST Slope",
    "ca": "Major Vessels Colored (Fluoroscopy)",
    "thal": "Thalassemia",
}

SEX_MAP = {0: "female", 1: "male"}
CP_MAP = {
    1: "typical_angina",
    2: "atypical_angina",
    3: "non_anginal",
    4: "asymptomatic",
}
RESTECG_MAP = {
    0: "normal",
    1: "st_t_abnormality",
    2: "lv_hypertrophy",
}
SLOPE_MAP = {
    1: "upsloping",
    2: "flat",
    3: "downsloping",
}
THAL_MAP = {
    3: "normal",
    6: "fixed_defect",
    7: "reversible_defect",
}

DEFAULT_DATA_PATH = Path(__file__).resolve().parent / "data" / "cleveland.csv"


def download_cleveland_dataset(destination: Path = DEFAULT_DATA_PATH) -> Path:
    """Download the official UCI Cleveland dataset if not already cached locally."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists() and destination.stat().st_size > 0:
        return destination

    ssl_context = (
        ssl.create_default_context(cafile=certifi.where())
        if certifi is not None
        else ssl.create_default_context()
    )
    with urlopen(UCI_CLEVELAND_URL, context=ssl_context, timeout=30) as response:
        content = response.read().decode("utf-8")

    destination.write_text(content, encoding="utf-8")
    return destination


def load_cleveland_dataframe(data_path: Path = DEFAULT_DATA_PATH) -> tuple[pd.DataFrame, pd.Series, dict]:
    """Load and decode the UCI Cleveland dataset into semantic domain values.

    Missing values ('?' in `ca` and `thal`) are preserved as NaN so imputation
    happens strictly inside the scikit-learn Pipeline without data leakage.
    """
    csv_path = download_cleveland_dataset(data_path)

    raw_df = pd.read_csv(
        csv_path,
        header=None,
        names=RAW_COLUMNS,
        na_values=["?"],
    )

    missing_counts = {
        col: int(count)
        for col, count in raw_df[FEATURE_ORDER].isna().sum().items()
        if count > 0
    }

    df = pd.DataFrame(index=raw_df.index)
    df["age"] = raw_df["age"].astype(float)
    df["sex"] = raw_df["sex"].map(SEX_MAP)
    df["cp"] = raw_df["cp"].map(CP_MAP)
    df["trestbps"] = raw_df["trestbps"].astype(float)
    df["chol"] = raw_df["chol"].astype(float)
    df["fbs"] = raw_df["fbs"].astype(int).astype(bool)
    df["restecg"] = raw_df["restecg"].map(RESTECG_MAP)
    df["thalach"] = raw_df["thalach"].astype(float)
    df["exang"] = raw_df["exang"].astype(int).astype(bool)
    df["oldpeak"] = raw_df["oldpeak"].astype(float)
    df["slope"] = raw_df["slope"].map(SLOPE_MAP)
    df["ca"] = raw_df["ca"].astype(float)
    df["thal"] = raw_df["thal"].map(THAL_MAP)

    # Original UCI target: 0 = absence, 1..4 = presence of heart disease (>50% vessel narrowing)
    y = (raw_df["num"].astype(int) > 0).astype(int)
    y.name = "target"

    # Keep booleans as numeric 0/1 inside sklearn while preserving clear schema at API layer
    for col in BOOLEAN_FEATURES:
        df[col] = df[col].astype(np.float64)

    metadata = {
        "source": "UCI Machine Learning Repository — Cleveland Heart Disease Dataset",
        "source_url": UCI_CLEVELAND_URL,
        "total_samples": int(len(df)),
        "positive_cases": int(y.sum()),
        "negative_cases": int((y == 0).sum()),
        "positive_rate": round(float(y.mean()), 4),
        "missing_values_imputed": missing_counts,
        "feature_count": len(FEATURE_ORDER),
    }

    return df[FEATURE_ORDER], y, metadata
