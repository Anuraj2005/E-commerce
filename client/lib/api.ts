const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || '/api/v1';

const LEGACY_AUTH_TOKEN_KEY = 'af_auth_token';

/**
 * Purges any legacy JWT stored in window.localStorage.
 * Authentication now relies strictly on the same-origin HttpOnly; SameSite=Lax; Secure
 * cookie so session tokens are inaccessible to client-side scripts (XSS mitigation).
 */
export function clearLegacyStoredToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage access errors in restricted privacy modes
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  clearLegacyStoredToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message || `Request failed with status ${res.status}`);
  }

  return data as T;
}

export { API_BASE_URL };
