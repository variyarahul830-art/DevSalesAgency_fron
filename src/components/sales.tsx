"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";

/** Bottom sheet that slides up over the page (used for forms and order review on the phone). */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  // Stop the page behind from scrolling while the sheet is open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!open) return null;
  return (
    <div className="sa-sheet-wrap" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sa-scrim" onClick={onClose} />
      <div className="sa-sheet">
        <div className="sa-sheet-head">
          <strong>{title}</strong>
          <button className="sa-icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="sa-sheet-body">{children}</div>
      </div>
    </div>
  );
}

/** Small message that appears at the top and disappears by itself. */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; kind: "ok" | "error" } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const node = toast ? <div className={`sa-toast ${toast.kind}`} role="status">{toast.text}</div> : null;
  return { node, ok: (text: string) => setToast({ text, kind: "ok" }), fail: (text: string) => setToast({ text, kind: "error" }) };
}
