const TOKEN_KEY = 'meterix.accessToken';

export class ApiError extends Error {
  status: number;
  code?: string;
  details: unknown;
  requestId?: string | null;

  constructor(status: number, message: string, details?: unknown, code?: string, requestId?: string | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export class NetworkError extends Error {
  url: string;
  cause?: unknown;

  constructor(message: string, url: string, cause?: unknown) {
    super(message);
    this.name = 'NetworkError';
    this.url = url;
    this.cause = cause;
  }
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export function getAccessToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAccessToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAccessToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

export function apiUrl(path: string) {
  const base = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function authHeaders(headers: Record<string, string> = {}) {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}`, ...headers } : headers;
}

function signalUnauthorized() {
  clearAccessToken();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('meterix:unauthorized'));
}

function networkError(path: string, cause: unknown) {
  const url = apiUrl(path);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const message = offline
    ? 'This device is offline. Reconnect to the network and try again.'
    : 'Meterix could not reach its API. Keep START_METERIX.bat running, wait until the API reports that it is ready, then try again.';
  return new NetworkError(message, url, cause);
}

async function safeFetch(path: string, init: RequestInit) {
  try {
    return await fetch(apiUrl(path), init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw networkError(path, error);
  }
}

export async function apiRequest<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const hadToken = Boolean(getAccessToken());
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const response = await safeFetch(path, {
    method: options.method ?? 'GET',
    headers: authHeaders({
      ...(options.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    }),
    body: options.body === undefined ? undefined : isForm ? options.body as FormData : JSON.stringify(options.body),
    signal: options.signal,
  });

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => '');

  if (!response.ok) {
    const body = (payload && typeof payload === 'object') ? payload as Record<string, any> : null;
    const rawMessage = body?.message ?? body?.error ?? payload ?? `HTTP ${response.status}`;
    const message = Array.isArray(rawMessage) ? rawMessage.join(' ') : String(rawMessage || `HTTP ${response.status}`);
    if (response.status === 401 && hadToken) signalUnauthorized();
    throw new ApiError(response.status, message, body?.details, body?.code, body?.requestId ?? response.headers.get('x-request-id'));
  }

  return payload as T;
}

export async function uploadFile<T = any>(path: string, file: File, fields: Record<string, string | number | undefined> = {}): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  Object.entries(fields).forEach(([key, value]) => { if (value !== undefined && value !== '') form.append(key, String(value)); });
  return apiRequest<T>(path, { method: 'POST', body: form });
}

export async function openAuthenticatedResource(path: string, filename?: string) {
  const hadToken = Boolean(getAccessToken());
  const response = await safeFetch(path, { headers: authHeaders() });
  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '');
    if (response.status === 401 && hadToken) signalUnauthorized();
    const body = payload && typeof payload === 'object' ? payload as Record<string, any> : null;
    const rawMessage = body?.message ?? body?.error ?? payload ?? `HTTP ${response.status}`;
    const message = Array.isArray(rawMessage) ? rawMessage.join(' ') : String(rawMessage || `HTTP ${response.status}`);
    throw new ApiError(response.status, message, body?.details, body?.code, body?.requestId ?? response.headers.get('x-request-id'));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  if (filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
