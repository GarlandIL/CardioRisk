"""FastAPI application entrypoint for CardioRisk clinical risk inference."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import Settings
from backend.app.config import settings as default_settings
from backend.app.schemas import HealthResponse, PatientInput, PredictionResponse
from backend.app.service import HeartRiskService


def create_app(app_settings: Settings | None = None) -> FastAPI:
    cfg = app_settings or default_settings

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        service = HeartRiskService(cfg.artifacts_dir)
        service.load()
        application.state.risk_service = service
        yield

    application = FastAPI(
        title=cfg.app_name,
        version="1.0.0",
        description=(
            "Calibrated cardiovascular risk assessment API with per-patient SHAP "
            "explanations, trained on the UCI Cleveland Heart Disease dataset."
        ),
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    def _get_service(request: Request) -> HeartRiskService:
        service: HeartRiskService | None = getattr(request.app.state, "risk_service", None)
        if service is None or not service.is_loaded:
            raise HTTPException(status_code=503, detail="Model service is unavailable.")
        return service

    @application.get("/", tags=["meta"])
    def root() -> dict[str, str]:
        return {
            "service": cfg.app_name,
            "docs": "/docs",
            "health": f"{cfg.api_prefix}/health",
        }

    @application.get(
        f"{cfg.api_prefix}/health",
        response_model=HealthResponse,
        tags=["health"],
    )
    def health(request: Request) -> HealthResponse:
        service: HeartRiskService | None = getattr(request.app.state, "risk_service", None)
        if service is None or not service.is_loaded:
            return HealthResponse(status="degraded", model_loaded=False)
        return HealthResponse(
            status="healthy",
            model_loaded=True,
            model_name=service.model_name,
            model_version=service.model_version,
        )

    @application.get(f"{cfg.api_prefix}/model-info", tags=["model"])
    def model_info(request: Request) -> dict[str, Any]:
        return _get_service(request).get_model_info()

    @application.post(
        f"{cfg.api_prefix}/predict",
        response_model=PredictionResponse,
        tags=["inference"],
    )
    def predict(payload: PatientInput, request: Request) -> PredictionResponse:
        return _get_service(request).predict(payload)

    return application


app = create_app()
