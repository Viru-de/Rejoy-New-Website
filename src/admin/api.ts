import type { AdminUser } from '../types/cms';

let csrfTokenInMemory: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfTokenInMemory = token;
}

export function getCsrfToken(): string | null {
  return csrfTokenInMemory;
}

export async function adminFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && method !== 'GET') {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD' && csrfTokenInMemory) {
    headers.set('X-CSRF-Token', csrfTokenInMemory);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    const contentType = res.headers.get('content-type') || 'unknown';
    const err = new Error(
      res.ok
        ? `Server returned a non-JSON response (${res.status}, ${contentType}) for an API endpoint. Ensure the Node.js server (dist/server.cjs) is running and /api/* is not rewritten to index.html.`
        : `Server API error (${res.status}, ${contentType}).`
    ) as Error & { status?: number; data?: any };
    err.status = res.ok ? 502 : res.status;
    throw err;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & { status?: number; data?: any };
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data as T;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  needsBootstrap: boolean;
  canProvision?: boolean;
  hasSuperAdmin?: boolean;
  envConfigured?: boolean;
  user: AdminUser | null;
  csrfToken: string | null;
}

export interface ProvisionStatusResponse {
  canProvision: boolean;
  hasSuperAdmin: boolean;
  envConfigured: boolean;
  csrfToken: string | null;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const data = await adminFetch<AuthStatusResponse>('/api/admin/auth/status');
  setCsrfToken(data.csrfToken || null);
  return data;
}

export async function fetchProvisionStatus(): Promise<ProvisionStatusResponse> {
  const data = await adminFetch<ProvisionStatusResponse>('/api/admin/auth/provision-status');
  setCsrfToken(data.csrfToken || null);
  return data;
}

export async function optimizeImageForUpload(
  file: File
): Promise<{ webpBlob: Blob | null; width: number | null; height: number | null }> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return { webpBlob: null, width: null, height: null };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || null;
      const height = img.naturalHeight || null;
      try {
        const maxDim = 1920;
        let targetW = img.naturalWidth;
        let targetH = img.naturalHeight;
        if (targetW > maxDim || targetH > maxDim) {
          const ratio = Math.min(maxDim / targetW, maxDim / targetH);
          targetW = Math.round(targetW * ratio);
          targetH = Math.round(targetH * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ webpBlob: null, width, height });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            resolve({ webpBlob: blob, width, height });
          },
          'image/webp',
          0.85
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ webpBlob: null, width, height });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ webpBlob: null, width: null, height: null });
    };
    img.src = objectUrl;
  });
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
