# CardioRisk — Clinical Risk Simulator & SHAP Explainability

A full-stack clinical decision-support demonstration featuring an interactive **React + TypeScript** What-If risk simulator, **per-patient SHAP feature attribution**, and a **FastAPI** inference service backed by a leak-free **scikit-learn** pipeline trained on the official **UCI Cleveland Heart Disease dataset**.

> **Medical Disclaimer:** This project is built strictly for software engineering and machine learning demonstration purposes using a historical 1988 cohort (303 records). It must **not** be used for medical diagnosis, triage, or clinical decision-making.

---

## Key Engineering Highlights

### Frontend Engineering (`frontend/`)
- **Interactive What-If Risk Simulator:** Synchronized range sliders and numeric inputs let users tweak clinical vitals (resting BP, cholesterol, max heart rate, ST depression) and observe live risk probability and SHAP updates.
- **Race-Condition-Free Async State:** Custom `usePrediction` hook combines debouncing with `AbortController` request cancellation and non-flickering revalidation states.
- **Per-Patient Explainability Visualization:** Diverging SHAP horizontal bar chart (Recharts) and custom animated SVG calibrated risk gauge with Low / Moderate / High bands.
- **Type-Safe Validation & Shareable Scenarios:** Strict TypeScript + React Hook Form + Zod schema aligned with backend Pydantic constraints, `localStorage` scenario history with baseline diffing, URL query-param sharing, and `@media print` report styles.
- **Accessibility & Resilience:** Semantic `<fieldset>`/`<legend>` sections, `aria-live="polite"` risk announcements, keyboard-accessible clinical tooltips, `prefers-reduced-motion` support, and a React Error Boundary.

### Backend & ML Engineering (`backend/` + `ml/`)
- **Real UCI Cleveland Dataset & Zero Data Leakage:** Downloads the official 303-record UCI Cleveland dataset, preserves real missing values (`ca`, `thal`), and performs all imputation, `OneHotEncoder` nominal encoding, and `StandardScaler` normalization strictly inside a `scikit-learn` `Pipeline` + `ColumnTransformer`.
- **Calibrated Probabilities & Exact SHAP Attribution:** Evaluates 5 candidate classifiers via 5-fold stratified CV (`ROC-AUC`), applies probability calibration (`CalibratedClassifierCV`), and aggregates SHAP values across one-hot columns back to the 13 original clinical features.
- **Self-Documenting REST Contract:** FastAPI + Pydantic v2 with strict semantic enums (eliminating ambiguous integer encodings), clinical range checks (`422` validation errors), automatic OpenAPI/Swagger UI at `/docs`, and dynamic model telemetry (`GET /api/v1/model-info`).

---

## Architecture

```text
aid/
├── ml/                       # Offline UCI data loader & leak-free training pipeline
│   ├── data.py               # Downloads & decodes UCI Cleveland dataset
│   └── train.py              # 5-fold CV benchmark, calibration, SHAP, artifact export
├── backend/                  # FastAPI JSON inference API
│   ├── app/
│   │   ├── main.py           # App factory, lifespan model loading, CORS, /api/v1 routes
│   │   ├── schemas.py        # Strict Pydantic v2 clinical schemas
│   │   ├── service.py        # Calibrated inference + per-patient SHAP service
│   │   └── config.py         # Environment-driven settings
│   ├── artifacts/            # Generated model_bundle.joblib + metrics.json
│   ├── tests/                # pytest API & pipeline unit tests
│   └── Dockerfile
├── frontend/                 # React 18 + TypeScript + Vite + Tailwind CSS
│   ├── src/
│   │   ├── features/
│   │   │   ├── assessment/   # ClinicalForm, RiskGauge, ShapChart, ComparisonCard
│   │   │   ├── insights/     # Live ROC curve, confusion matrix, model benchmarks
│   │   │   └── history/      # Local scenario bookmarks & baseline pinning
│   │   ├── hooks/            # usePrediction (AbortController), useModelInfo, useScenarioHistory
│   │   ├── schemas/          # Zod clinical validation, presets, URL serialization
│   │   └── lib/              # Typed fetch API client
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml        # One-command full-stack container setup
└── .github/workflows/ci.yml  # Ruff + pytest + ESLint + tsc + Vitest CI
```

---

## Quick Start

### Option 1: Local Development

**1. Train the ML model & start the FastAPI backend**
```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r ml/requirements.txt
python -m ml.train
uvicorn backend.app.main:app --reload --port 8000
```
Interactive OpenAPI docs will be available at `http://localhost:8000/docs`.

**2. Start the React + TypeScript frontend**
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests directly to the FastAPI backend.

### Option 2: Docker Compose
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API & Swagger docs: `http://localhost:8000/docs`

---

## Running Tests & Linting

```bash
# Backend & ML pipeline
ruff check ml backend
pytest

# Frontend
cd frontend
npm run lint
npm run build
npm test
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service & model readiness status |
| `GET` | `/api/v1/model-info` | Dynamic CV/test metrics, ROC curve, confusion matrix, global SHAP importance, and model benchmark table |
| `POST` | `/api/v1/predict` | Returns calibrated risk probability, risk tier (`low` / `moderate` / `high`), and 13 per-patient SHAP feature contributions |

---

## Dataset Limitations

- **Small Sample Size:** The UCI Cleveland Heart Disease dataset contains 303 patient records collected in 1988, so individual probability estimates have wide confidence intervals.
- **Demographic Skew:** The cohort skews male and middle-aged, which can affect subgroup calibration outside similar populations.
- **Clinical Scope:** Intended purely as a transparent ML + frontend engineering showcase, never as a medical device.
