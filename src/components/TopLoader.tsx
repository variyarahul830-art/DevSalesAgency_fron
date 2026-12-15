"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getLoadingCount, subscribeToLoading } from "@/lib/api";

/** Requests faster than this never show the bar, so quick clicks don't flicker. */
const SHOW_DELAY_MS = 150;

/**
 * Thin animated progress bar fixed to the top of the window.
 * Visible while any (non-silent) backend request from lib/api is running.
 */
export function TopLoader() {
  const busy = useSyncExternalStore(subscribeToLoading, () => getLoadingCount() > 0, () => false);
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);

  useEffect(() => {
    if (busy) {
      // Start after a short delay, then creep towards 90% while waiting for the response.
      const show = setTimeout(() => {
        visibleRef.current = true;
        setVisible(true);
        setProgress((p) => (p < 8 ? 8 : p));
      }, SHOW_DELAY_MS);
      const trickle = setInterval(() => setProgress((p) => (visibleRef.current ? p + (90 - p) * 0.07 : p)), 180);
      return () => {
        clearTimeout(show);
        clearInterval(trickle);
      };
    }
    if (!visibleRef.current) return;
    // Done: jump to 100%, then fade out and reset.
    setProgress(100);
    const hide = setTimeout(() => {
      visibleRef.current = false;
      setVisible(false);
      setProgress(0);
    }, 450);
    return () => clearTimeout(hide);
  }, [busy]);

  return (
    <div className={`top-loader${visible ? " on" : ""}${progress >= 100 ? " done" : ""}`} aria-hidden="true">
      <div className="top-loader-bar" style={{ transform: `scaleX(${progress / 100})` }}>
        <span className="top-loader-glow" />
      </div>
    </div>
  );
}
