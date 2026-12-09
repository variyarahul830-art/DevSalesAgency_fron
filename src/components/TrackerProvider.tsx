"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

const INTERVAL_S = Number(process.env.NEXT_PUBLIC_TRACK_INTERVAL_S) || 120;
const QUEUE_KEY = "trackQueue";
const TRACKING_KEY = "trackingOn";
const MAX_QUEUE = 2000;

export interface Fix {
  lat: number;
  lng: number;
  accuracyM: number;
  speedMps?: number;
  timestamp: string;
}

interface TrackerState {
  tracking: boolean;
  fix: Fix | null;
  status: string;
  error: string;
  sent: number;
  queued: number;
  wakeLockOn: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** Current location for one-off needs such as check-in. Reuses a recent fix, so there is no extra prompt. */
  getPosition: (maxAgeMs?: number) => Promise<Fix>;
}

const Ctx = createContext<TrackerState | null>(null);
export const useTracker = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTracker must be used inside TrackerProvider");
  return ctx;
};

// localStorage can be unavailable (private mode); tracking still works without the offline queue.
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const loadQueue = (): Fix[] => {
  try { return JSON.parse(store.get(QUEUE_KEY) ?? "[]"); } catch { return []; }
};

/** Keeps GPS tracking alive while the salesperson moves between pages of the app. */
export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const [tracking, setTracking] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(0);
  const [queued, setQueued] = useState(0);
  const [wakeLockOn, setWakeLockOn] = useState(false);

  const watchId = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef<Fix | null>(null);
  const lastQueuedTs = useRef("");
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const flushing = useRef(false);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    const queue = loadQueue();
    setQueued(queue.length);
    if (!queue.length) return;
    flushing.current = true;
    try {
      const battery = await (navigator as Navigator & { getBattery?: () => Promise<{ level: number }> })
        .getBattery?.().then((b) => Math.round(b.level * 100)).catch(() => undefined);
      const batch = queue.slice(0, 500).map((f, i, all) => (i === all.length - 1 && battery !== undefined ? { ...f, battery } : f));
      await api("locations", { method: "POST", body: JSON.stringify(batch) });
      const rest = loadQueue().slice(batch.length);
      store.set(QUEUE_KEY, JSON.stringify(rest));
      setQueued(rest.length);
      setSent((n) => n + batch.length);
      setError("");
    } catch {
      setStatus("No connection. Locations are saved on the phone and will be sent later.");
    } finally {
      flushing.current = false;
    }
  }, []);

  const enqueue = useCallback((f: Fix) => {
    if (f.timestamp === lastQueuedTs.current) return;
    lastQueuedTs.current = f.timestamp;
    const queue = [...loadQueue(), f].slice(-MAX_QUEUE);
    store.set(QUEUE_KEY, JSON.stringify(queue));
    setQueued(queue.length);
    void flush();
  }, [flush]);

  const onPosition = useCallback((p: GeolocationPosition) => {
    const f: Fix = {
      lat: p.coords.latitude,
      lng: p.coords.longitude,
      accuracyM: Math.round(p.coords.accuracy),
      ...(p.coords.speed !== null && { speedMps: Math.round(p.coords.speed * 10) / 10 }),
      timestamp: new Date(p.timestamp).toISOString(),
    };
    const first = !latest.current;
    latest.current = f;
    setFix(f);
    setStatus("Tracking");
    setError("");
    if (first) enqueue(f);
  }, [enqueue]);

  const onGeoError = useCallback((e: GeolocationPositionError) => {
    if (e.code === e.PERMISSION_DENIED) setError("Location permission denied. Allow location for this site in the browser settings, then tap Start again.");
    else setStatus(e.code === e.TIMEOUT ? "Waiting for GPS signal..." : "Location unavailable, retrying...");
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      wakeLock.current = (await navigator.wakeLock?.request("screen")) ?? null;
      setWakeLockOn(!!wakeLock.current);
      wakeLock.current?.addEventListener("release", () => setWakeLockOn(false));
    } catch {
      setWakeLockOn(false);
    }
  }, []);

  const tick = useCallback(() => {
    const f = latest.current;
    if (f && Date.now() - new Date(f.timestamp).getTime() < INTERVAL_S * 1000) return enqueue(f);
    // Standing still, the phone may stop reporting; ask for a fresh position.
    // A still phone returns the same GPS timestamp; stamp the heartbeat with the current time so it is not dropped as a duplicate.
    navigator.geolocation.getCurrentPosition((p) => { onPosition(p); if (latest.current) enqueue({ ...latest.current, timestamp: new Date().toISOString() }); }, onGeoError,
      { enableHighAccuracy: true, maximumAge: (INTERVAL_S * 1000) / 2, timeout: 20_000 });
  }, [enqueue, onPosition, onGeoError]);

  const beginWatching = useCallback(() => {
    if (watchId.current !== null) return;
    setStatus("Getting your location (allow location when asked)...");
    watchId.current = navigator.geolocation.watchPosition(onPosition, onGeoError, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 });
    timer.current = setInterval(tick, INTERVAL_S * 1000);
    store.set(TRACKING_KEY, "1");
    setTracking(true);
    void requestWakeLock();
  }, [onPosition, onGeoError, tick, requestWakeLock]);

  const start = useCallback(async () => {
    if (!window.isSecureContext) return setError("Location needs HTTPS (or localhost).");
    if (!navigator.geolocation) return setError("This browser does not support location.");
    try {
      await api("tracking/start", { method: "POST" });
    } catch (e) {
      return setError((e as Error).message);
    }
    beginWatching();
  }, [beginWatching]);

  const stop = useCallback(async () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    if (timer.current) clearInterval(timer.current);
    watchId.current = null;
    timer.current = null;
    latest.current = null;
    wakeLock.current?.release().catch(() => {});
    store.set(TRACKING_KEY, "0");
    setTracking(false);
    setStatus("Stopped");
    await flush();
    await api("tracking/stop", { method: "POST" }).catch(() => {});
  }, [flush]);

  /** Returns the latest fix if it is recent, otherwise asks the phone once (no prompt when permission is already given). */
  const getPosition = useCallback((maxAgeMs = 60_000): Promise<Fix> => {
    const known = latest.current;
    if (known && Date.now() - new Date(known.timestamp).getTime() <= maxAgeMs) return Promise.resolve(known);
    return new Promise<Fix>((resolve, reject) => {
      if (!window.isSecureContext) return reject(new Error("Location needs HTTPS (or localhost)."));
      if (!navigator.geolocation) return reject(new Error("This phone or browser has no location support."));
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const fix: Fix = {
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracyM: Math.round(p.coords.accuracy),
            timestamp: new Date(p.timestamp).toISOString(),
          };
          setFix(fix);
          resolve(fix);
        },
        (e) => reject(new Error(e.code === e.PERMISSION_DENIED
          ? "Location is blocked. Allow location for this site in the browser settings and try again."
          : "Could not get your location. Go outside or near a window and try again.")),
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 15_000 },
      );
    });
  }, []);

  // Resume after a page reload if tracking was on.
  useEffect(() => {
    const t = setTimeout(() => {
      setQueued(loadQueue().length);
      if (store.get(TRACKING_KEY) === "1" && navigator.geolocation) beginWatching();
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void flush();
      if (watchId.current !== null) void requestWakeLock();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", flush);
    };
  }, [flush, requestWakeLock]);

  return <Ctx.Provider value={{ tracking, fix, status, error, sent, queued, wakeLockOn, start, stop, getPosition }}>{children}</Ctx.Provider>;
}
