import type { ApiResponse, HealthPayload } from '@jd/shared';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Array<{ field?: string; message: string }>;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    details?: Array<{ field?: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|; )${escaped}=([^;]*)`).exec(document.cookie);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export class JdApiClient {
  private readonly baseUrl: string;
  private csrfToken: string | null = null;
  private refreshInFlight: Promise<boolean> | null = null;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
  }

  public setCsrfToken(token: string | null): void {
    this.csrfToken = token;
  }

  private getCsrfToken(): string | null {
    return this.csrfToken ?? readCookie('jd_csrf_token');
  }

  private async ensureCsrfToken(): Promise<string | null> {
    const existing = this.getCsrfToken();
    if (existing) return existing;
    try {
      const data = await this.rawRequest<{ csrfToken: string }>('/auth/csrf', { method: 'GET' }, false);
      if (data?.csrfToken) {
        this.csrfToken = data.csrfToken;
      }
      return this.csrfToken;
    } catch {
      return null;
    }
  }

  private async attemptRefresh(): Promise<boolean> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = (async () => {
      try {
        const csrf = await this.ensureCsrfToken();
        const headers = new Headers({ 'Content-Type': 'application/json' });
        if (csrf) headers.set('X-CSRF-Token', csrf);

        const res = await fetch(`${this.baseUrl}/auth/refresh`, {
          method: 'POST',
          headers,
          credentials: 'include',
          body: '{}',
        });
        if (!res.ok) return false;
        const json = (await res.json().catch(() => null)) as ApiResponse<{ csrfToken?: string }> | null;
        if (json && json.success && json.data?.csrfToken) {
          this.csrfToken = json.data.csrfToken;
        }
        return true;
      } catch {
        return false;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private async rawRequest<T>(
    path: string,
    init: RequestInit = {},
    allowRefreshRetry = true,
  ): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);

    if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    if (MUTATING_METHODS.has(method) && !headers.has('X-CSRF-Token')) {
      const csrf = path === '/auth/csrf' ? null : await this.ensureCsrfToken();
      if (csrf) {
        headers.set('X-CSRF-Token', csrf);
      }
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });

    const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
    const errCode = payload && payload.success === false ? payload.error?.code : undefined;

    if (
      response.status === 401 &&
      errCode === 'INVALID_TOKEN' &&
      allowRefreshRetry &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/refresh') &&
      !path.startsWith('/auth/mfa/verify')
    ) {
      const refreshed = await this.attemptRefresh();
      if (refreshed) {
        return this.rawRequest<T>(path, init, false);
      }
    }

    if (!response.ok || !payload || payload.success === false) {
      const errorPayload = payload && payload.success === false ? payload.error : null;
      throw new ApiClientError(
        errorPayload?.message ?? `Request failed with status ${response.status}`,
        response.status,
        errorPayload?.code ?? 'HTTP_ERROR',
        errorPayload?.details,
      );
    }

    if (
      payload.data &&
      typeof payload.data === 'object' &&
      'csrfToken' in payload.data &&
      typeof (payload.data as { csrfToken?: unknown }).csrfToken === 'string'
    ) {
      this.csrfToken = (payload.data as { csrfToken: string }).csrfToken;
    }

    return payload.data;
  }

  request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return this.rawRequest<T>(path, init, true);
  }

  async requestPaginated<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<{ data: T; meta?: Record<string, unknown> }> {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    if (MUTATING_METHODS.has(method) && !headers.has('X-CSRF-Token')) {
      const csrf = await this.ensureCsrfToken();
      if (csrf) headers.set('X-CSRF-Token', csrf);
    }
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
    const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
    if (!response.ok || !payload || payload.success === false) {
      const errorPayload = payload && payload.success === false ? payload.error : null;
      throw new ApiClientError(
        errorPayload?.message ?? `Request failed with status ${response.status}`,
        response.status,
        errorPayload?.code ?? 'HTTP_ERROR',
        errorPayload?.details,
      );
    }
    return { data: payload.data, meta: payload.meta };
  }

  getHealth(): Promise<HealthPayload> {
    return this.request<HealthPayload>('/health', { cache: 'no-store' });
  }
}

let browserSingleton: JdApiClient | null = null;

export function createApiClient(
  baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
): JdApiClient {
  if (typeof window !== 'undefined' && baseUrl === (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1')) {
    if (!browserSingleton) {
      browserSingleton = new JdApiClient({ baseUrl });
    }
    return browserSingleton;
  }
  return new JdApiClient({ baseUrl });
}
