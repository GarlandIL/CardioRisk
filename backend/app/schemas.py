"""Strict Pydantic v2 request and response schemas for clinical risk inference."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Sex = Literal["female", "male"]
ChestPainType = Literal[
    "typical_angina",
    "atypical_angina",
    "non_anginal",
    "asymptomatic",
]
RestingECG = Literal["normal", "st_t_abnormality", "lv_hypertrophy"]
STSlope = Literal["upsloping", "flat", "downsloping"]
Thalassemia = Literal["normal", "fixed_defect", "reversible_defect"]
RiskTier = Literal["low", "moderate", "high"]
ImpactDirection = Literal["increases_risk", "decreases_risk", "neutral"]


class PatientInput(BaseModel):
    """13 clinical measurements from the UCI Cleveland Heart Disease protocol."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "age": 58,
                "sex": "male",
                "cp": "asymptomatic",
                "trestbps": 146,
                "chol": 265,
                "fbs": False,
                "restecg": "lv_hypertrophy",
                "thalach": 132,
                "exang": True,
                "oldpeak": 2.2,
                "slope": "flat",
                "ca": 2,
                "thal": "reversible_defect",
            }
        },
    )

    age: int = Field(..., ge=18, le=110, description="Patient age in years")
    sex: Sex = Field(..., description="Biological sex")
    cp: ChestPainType = Field(..., description="Chest pain classification")
    trestbps: int = Field(
        ...,
        ge=70,
        le=250,
        description="Resting blood pressure on admission (mm Hg)",
    )
    chol: int = Field(..., ge=100, le=600, description="Serum cholesterol (mg/dL)")
    fbs: bool = Field(..., description="Fasting blood sugar > 120 mg/dL")
    restecg: RestingECG = Field(..., description="Resting electrocardiographic results")
    thalach: int = Field(..., ge=60, le=230, description="Maximum heart rate achieved (bpm)")
    exang: bool = Field(..., description="Exercise-induced angina")
    oldpeak: float = Field(
        ...,
        ge=0.0,
        le=10.0,
        description="ST depression induced by exercise relative to rest (mm)",
    )
    slope: STSlope = Field(..., description="Slope of peak exercise ST segment")
    ca: int = Field(
        ...,
        ge=0,
        le=3,
        description="Number of major vessels (0-3) colored by fluoroscopy",
    )
    thal: Thalassemia = Field(..., description="Thalassemia stress test result")


class FeatureContribution(BaseModel):
    """Per-patient SHAP contribution aggregated to an original clinical feature."""

    feature: str
    label: str
    display_value: str
    shap_value: float
    direction: ImpactDirection
    relative_impact: float = Field(..., ge=0.0, le=1.0)


class PredictionResponse(BaseModel):
    """Calibrated heart disease risk estimate with per-feature SHAP explanations."""

    probability: float = Field(..., ge=0.0, le=1.0)
    risk_percentage: float = Field(..., ge=0.0, le=100.0)
    risk_tier: RiskTier
    prediction: Literal[0, 1]
    threshold: float = 0.5
    base_risk_rate: float
    contributions: list[FeatureContribution]
    model_name: str
    model_version: str
    disclaimer: str


class HealthResponse(BaseModel):
    status: Literal["healthy", "degraded"]
    model_loaded: bool
    model_name: str | None = None
    model_version: str | None = None
