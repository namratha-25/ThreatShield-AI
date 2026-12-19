export const BACKEND_URL = (import.meta.env.VITE_API_URL as string) || (
  typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://127.0.0.1:8000'
    : ''
);

export const API_BASE = `${BACKEND_URL}/api`;

/** The message of an API error. Rejected input arrives as a list of fields, anything else as text. */
export function errorText(detail: unknown, fallback: string): string {
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map(({ loc, msg }) => `${String(loc?.[loc.length - 1] ?? 'input').replace(/_/g, ' ')}: ${String(msg).startsWith('String should match pattern') ? 'is not in the expected format' : msg}`)
      .join('. ');
  }
  return fallback;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('threatshield_token');

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };

  // If not FormData, default to application/json
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (err: any) {
    throw new Error(
      'Unable to connect to ThreatShield-AI backend. Please ensure the backend server is running on http://127.0.0.1:8000.'
    );
  }

  if (!response.ok) {
    let errorDetail = '';
    try {
      const data = await response.json();
      errorDetail = errorText(data.detail, data.message || '');
    } catch {
      // Non-JSON response (e.g. proxy 500/502/504 when backend is unreachable)
    }

    if (!errorDetail) {
      if (response.status === 500 || response.status === 502 || response.status === 503 || response.status === 504) {
        errorDetail = `Backend service unavailable (HTTP ${response.status}). Please ensure the backend is running on http://127.0.0.1:8000.`;
      } else if (response.status === 401) {
        errorDetail = 'Invalid credentials or expired session. Please check your email and password.';
      } else if (response.status === 403) {
        errorDetail = 'Access restricted: Your account role does not have authorization for this resource.';
      } else if (response.status === 404) {
        errorDetail = 'The requested security resource or endpoint was not found.';
      } else {
        errorDetail = `Request failed with status code ${response.status}.`;
      }
    }
    throw new Error(errorDetail);
  }

  return response.json();
}
