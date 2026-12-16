"use client";

import { useCallback, useEffect, useState } from "react";

// ---- Global "requests in flight" counter, drives the top progress bar (components/TopLoader). ----
let inFlight = 0;
const loadingListeners = new Set<() => void>();

function changeInFlight(delta: number) {
  inFlight = Math.max(0, inFlight + delta);
  loadingListeners.forEach((notify) => notify());
}

/** For useSyncExternalStore: subscribe to changes of the in-flight request count. */
export function subscribeToLoading(notify: () => void): () => void {
  loadingListeners.add(notify);
  return () => loadingListeners.delete(notify);
}

/** Number of non-silent backend requests currently running. */
export function getLoadingCount(): number {
  return inFlight;
}

/**
 * Calls the backend through this app's /backend proxy.
 * `silent` requests (background polling) don't show the top progress bar.
 */
export async function api<T>(path: string, init: RequestInit = {}, { silent = false }: { silent?: boolean } = {}): Promise<T> {
  if (!silent) changeInFlight(1);
  try {
    const isForm = init.body instanceof FormData;
    const res = await fetch(`/backend/${path}`, {
      ...init,
      headers: isForm ? init.headers : { "content-type": "application/json", ...init.headers },
    });
    if (res.status === 401) {
      window.location.href = "/login";
      throw new Error("Please log in again");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
    return data as T;
  } finally {
    if (!silent) changeInFlight(-1);
  }
}

/** Builds a query string from params, skipping null/undefined/empty values. */
function toQuery(params?: Record<string, unknown>): string {
  if (!params) return "";
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

/** Loads a GET endpoint on mount, when `params` change, on reload(), and every `pollMs` if given. */
/** Loads `path` (with `params`), optionally polling. A `null` path loads nothing. */
export function useApi<T>(path: string | null, params?: Record<string, unknown>, pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const key = JSON.stringify(params ?? {});

  const load = useCallback(
    (showLoading: boolean) => {
      if (path === null) return;
      if (showLoading) setLoading(true);
      // Background refreshes (polling, reload after a save) stay silent: no top progress bar.
      api<T>(`${path}${toQuery(JSON.parse(key))}`, {}, { silent: !showLoading })
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoading(false));
    },
    [path, key],
  );

  useEffect(() => load(true), [load]);
  useEffect(() => {
    if (!pollMs) return;
    const timer = setInterval(() => load(false), pollMs);
    return () => clearInterval(timer);
  }, [load, pollMs]);

  return { data, error, loading, reload: () => load(false) };
}

