export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  requestId?: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta & Record<string, unknown>;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta?: {
    requestId?: string;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface HealthPayload {
  service: string;
  status: 'ok' | 'degraded';
  version: string;
  timestamp: string;
  database: {
    status: 'connected' | 'disconnected' | 'not_configured';
  };
}
