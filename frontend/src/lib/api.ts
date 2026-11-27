import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { TokenResponse } from "./types";

const API_BASE = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;

/** Access token lives only in memory; the refresh token is an httpOnly cookie set by the API. */
let accessToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

export const api = axios.create({ baseURL: API_BASE, withCredentials: true });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing: Promise<TokenResponse> | null = null;

export function refreshSession(): Promise<TokenResponse> {
  if (!refreshing) {
    refreshing = axios
      .post<TokenResponse>(`${API_BASE}/auth/refresh`, null, { withCredentials: true })
      .then((r) => {
        if (r.status === 204 || !r.data?.access_token) throw new Error("No active session");
        setAccessToken(r.data.access_token);
        return r.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;
    const url = original?.url ?? "";
    if (error.response?.status === 401 && original && !original._retry && !url.startsWith("/auth/")) {
      original._retry = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        setAccessToken(null);
        onSessionExpired?.();
      }
    }
    return Promise.reject(error);
  },
);

/** Turn any API error into a readable message. */
export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
    if (detail && typeof detail === "object" && "message" in detail) return String((detail as { message: string }).message);
    if (!err.response) return "Cannot reach the server. Check your connection and that the API is running.";
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/** Items returned by the API when an application cannot be submitted yet. */
export function missingItems(err: unknown): string[] {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: { missing?: string[] } } | undefined)?.detail;
    if (detail && typeof detail === "object" && Array.isArray(detail.missing)) return detail.missing;
  }
  return [];
}

async function fetchBlob(url: string) {
  const r = await api.get(url, { responseType: "blob" });
  return r.data as Blob;
}

/** Open a protected file (document preview) in a new tab. */
export async function openProtectedFile(url: string) {
  const win = window.open("", "_blank");
  try {
    const blob = await fetchBlob(url);
    const objectUrl = URL.createObjectURL(blob);
    if (win) win.location.href = objectUrl;
    else window.location.href = objectUrl;
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

/** Download a protected file (receipts, letters, CSV exports). */
export async function downloadProtectedFile(url: string, filename: string) {
  const blob = await fetchBlob(url);
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}
