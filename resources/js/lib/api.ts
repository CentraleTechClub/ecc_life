function readCsrfToken(): string {
  return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
}

function setCsrfToken(token: string) {
  const meta = document.querySelector('meta[name="csrf-token"]');
  if (meta && token) meta.setAttribute('content', token);
}

async function refreshCsrfToken(): Promise<string> {
  const res = await fetch('/api/auth/csrf', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return readCsrfToken();
  const data = await res.json().catch(() => ({}));
  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
    return data.csrfToken;
  }
  return readCsrfToken();
}

function buildErrorMessage(data: any, fallback: string): string {
  if (data?.errors && typeof data.errors === 'object') {
    const firstList = Object.values(data.errors).find((v) => Array.isArray(v) && v.length > 0) as string[] | undefined;
    if (firstList?.[0]) return firstList[0];
  }
  if (typeof data?.message === 'string' && data.message.trim() !== '') {
    return data.message;
  }
  if (typeof data?.error === 'string' && data.error.trim() !== '') {
    return data.error;
  }
  return fallback;
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {},
  _token?: string | null
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const url = endpoint.startsWith('/api') ? endpoint : `/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const makeHeaders = (csrf: string): HeadersInit => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (method !== 'GET' && method !== 'HEAD' && csrf) {
      headers['X-CSRF-TOKEN'] = csrf;
    }
    return headers;
  };

  let response = await fetch(url, {
    ...options,
    method,
    credentials: 'same-origin',
    headers: makeHeaders(readCsrfToken()),
  });

  if (response.status === 419 && method !== 'GET' && method !== 'HEAD') {
    const freshCsrf = await refreshCsrfToken();
    response = await fetch(url, {
      ...options,
      method,
      credentials: 'same-origin',
      headers: makeHeaders(freshCsrf),
    });
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(buildErrorMessage(data, `Erreur serveur (${response.status}).`));
  }

  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }

  return data as T;
}
