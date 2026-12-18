import type {
  HealthResponse,
  ModelInfoResponse,
  PatientInput,
  PredictionResponse,
} from '../types/clinical';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const API_PREFIX = `${API_BASE}/api/v1`;

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_PREFIX}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let details: unknown;
    let message = `Request failed with status ${response.status}`;
    try {
      details = await response.json();
      if (details && typeof details === 'object' && 'detail' in details) {
        const detailValue = (details as { detail: unknown }).detail;
        message =
          typeof detailValue === 'string'
            ? detailValue
            : 'Validation error — please check clinical input ranges.';
      }
    } catch {
      // Non-JSON error body
    }
    throw new ApiError(message, response.status, details);
  }

  return (await response.json()) as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/health', { method: 'GET', signal });
}

export function fetchModelInfo(signal?: AbortSignal): Promise<ModelInfoResponse> {
  return requestJson<ModelInfoResponse>('/model-info', { method: 'GET', signal });
}

export function predictHeartRisk(
  payload: PatientInput,
  signal?: AbortSignal,
): Promise<PredictionResponse> {
  return requestJson<PredictionResponse>('/predict', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}
