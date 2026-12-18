"""End-to-end API tests for the CardioRisk FastAPI service."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.app.main import create_app

HIGH_RISK_PATIENT = {
    "age": 64,
    "sex": "male",
    "cp": "asymptomatic",
    "trestbps": 160,
    "chol": 286,
    "fbs": False,
    "restecg": "lv_hypertrophy",
    "thalach": 108,
    "exang": True,
    "oldpeak": 3.0,
    "slope": "flat",
    "ca": 3,
    "thal": "reversible_defect",
}

LOW_RISK_PATIENT = {
    "age": 37,
    "sex": "female",
    "cp": "non_anginal",
    "trestbps": 112,
    "chol": 182,
    "fbs": False,
    "restecg": "normal",
    "thalach": 178,
    "exang": False,
    "oldpeak": 0.0,
    "slope": "upsloping",
    "ca": 0,
    "thal": "normal",
}


@pytest.fixture(scope="module")
def client() -> TestClient:
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["model_loaded"] is True
    assert body["model_name"]
    assert body["model_version"]


def test_model_info_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/model-info")
    assert response.status_code == 200
    body = response.json()
    assert body["dataset"]["total_samples"] == 303
    assert len(body["model_comparison"]) >= 5
    assert len(body["global_feature_importance"]) == 13
    assert len(body["roc_curve"]) >= 2
    assert set(body["confusion_matrix"].keys()) == {
        "true_negative",
        "false_positive",
        "false_negative",
        "true_positive",
    }


def test_predict_risk_ordering_and_determinism(client: TestClient) -> None:
    high_resp_1 = client.post("/api/v1/predict", json=HIGH_RISK_PATIENT)
    high_resp_2 = client.post("/api/v1/predict", json=HIGH_RISK_PATIENT)
    low_resp = client.post("/api/v1/predict", json=LOW_RISK_PATIENT)

    assert high_resp_1.status_code == 200
    assert high_resp_2.status_code == 200
    assert low_resp.status_code == 200

    high_1 = high_resp_1.json()
    high_2 = high_resp_2.json()
    low = low_resp.json()

    # Deterministic inference (no random mock predictions)
    assert high_1["probability"] == high_2["probability"]
    assert high_1["contributions"] == high_2["contributions"]

    # Clinically sensible risk separation
    assert high_1["probability"] > low["probability"]
    assert high_1["risk_tier"] == "high"
    assert low["risk_tier"] == "low"

    # Full 13-feature SHAP contributions returned sorted by absolute impact
    assert len(high_1["contributions"]) == 13
    abs_impacts = [abs(c["shap_value"]) for c in high_1["contributions"]]
    assert abs_impacts == sorted(abs_impacts, reverse=True)


def test_predict_rejects_out_of_range_values(client: TestClient) -> None:
    bad_payload = {**LOW_RISK_PATIENT, "age": -5}
    response = client.post("/api/v1/predict", json=bad_payload)
    assert response.status_code == 422


def test_predict_rejects_missing_fields(client: TestClient) -> None:
    incomplete_payload = {k: v for k, v in LOW_RISK_PATIENT.items() if k != "chol"}
    response = client.post("/api/v1/predict", json=incomplete_payload)
    assert response.status_code == 422


def test_predict_rejects_unknown_extra_fields(client: TestClient) -> None:
    extra_payload = {**LOW_RISK_PATIENT, "unexpected_field": 123}
    response = client.post("/api/v1/predict", json=extra_payload)
    assert response.status_code == 422


def test_predict_rejects_invalid_enum(client: TestClient) -> None:
    bad_enum = {**LOW_RISK_PATIENT, "thal": "unknown_defect"}
    response = client.post("/api/v1/predict", json=bad_enum)
    assert response.status_code == 422
