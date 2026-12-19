import i18n from 'i18next';

import { currentLang } from '../i18n';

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
      .map(({ loc, msg, type, ctx }) => {
        const name = String(loc?.[loc.length - 1] ?? 'input');
        const field = i18n.t(`errors.fields.${name}`, { defaultValue: name.replace(/_/g, ' ') });
        const problem = i18n.t(`errors.types.${type}`, { ...ctx, defaultValue: i18n.t('errors.types.other', { msg }) });
        return `${field}: ${problem}`;
      })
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
    'Accept-Language': currentLang(),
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
      i18n.t('client.unableToConnectToThreatshieldAi')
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
        errorDetail = i18n.t('client.backendServiceUnavailableHttpPleaseEnsure', { status: response.status });
      } else if (response.status === 401) {
        errorDetail = i18n.t('client.invalidCredentialsOrExpiredSessionPlease');
      } else if (response.status === 403) {
        errorDetail = i18n.t('client.accessRestrictedYourAccountRoleDoes');
      } else if (response.status === 404) {
        errorDetail = i18n.t('client.theRequestedSecurityResourceOrEndpoint');
      } else {
        errorDetail = i18n.t('client.requestFailedWithStatusCode', { status: response.status });
      }
    }
    throw new Error(errorDetail);
  }

  return response.json();
}
