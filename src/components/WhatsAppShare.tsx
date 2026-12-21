"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { useApi } from "@/lib/api";
import { money } from "@/lib/format";

interface ShareInfo {
  phone: string | null;
  rawPhone: string;
  customerName: string;
  contactName: string | null;
  orderNumber: string;
  invoiceNumber: string | null;
  approvalStatus: string;
  total: number;
  orderToken: string;
  invoiceToken: string | null;
}

type Kind = "order" | "invoice";

/**
 * "WhatsApp" button for an order. Opens a popup with two ways to send the order / invoice PDF:
 *  1. Open the customer's WhatsApp chat with a ready message and a link to the PDF (one tap on Send).
 *  2. Share the PDF file itself (phone share sheet: pick WhatsApp, then the customer).
 */
export function WhatsAppShare({ orderId, className }: { orderId: number | string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { data, error, loading } = useApi<ShareInfo>(open ? `orders/${orderId}/share` : null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<Kind | null>(null);
  const files = useRef<Partial<Record<Kind, File>>>({});
  const canShareFiles = typeof navigator !== "undefined" && typeof navigator.canShare === "function";

  function linkFor(kind: Kind) {
    if (!data) return "";
    const token = kind === "invoice" ? data.invoiceToken : data.orderToken;
    return `${window.location.origin}/doc/${orderId}?k=${kind}&t=${encodeURIComponent(token ?? "")}`;
  }

  function message(kind: Kind) {
    if (!data) return "";
    const name = data.contactName || data.customerName;
    const what = kind === "invoice" ? `invoice ${data.invoiceNumber ?? ""}`.trim() : `order ${data.orderNumber}`;
    return `Hello ${name},\nHere is your ${what} from Dev Sales Agency (total ${money(data.total)}).\n\nDownload PDF: ${linkFor(kind)}\n\nThank you!`;
  }

  function openChat(kind: Kind) {
    if (!data?.phone) return;
    window.open(`https://wa.me/${data.phone}?text=${encodeURIComponent(message(kind))}`, "_blank", "noopener");
  }

  async function shareFile(kind: Kind) {
    if (!data) return;
    setStatus(null);
    setBusy(kind);
    try {
      let file = files.current[kind];
      if (!file) {
        const res = await fetch(`/backend/orders/${orderId}/pdf${kind === "invoice" ? "?type=invoice" : ""}`);
        if (!res.ok) throw new Error("Could not create the PDF");
        const name = `${(kind === "invoice" ? data.invoiceNumber : data.orderNumber) ?? "order"}`.replace(/[^A-Za-z0-9-]/g, "_");
        file = new File([await res.blob()], `${name}.pdf`, { type: "application/pdf" });
        files.current[kind] = file;
      }
      if (!navigator.canShare?.({ files: [file] })) {
        setStatus("This device cannot share files. Use \"Open chat\" instead.");
        return;
      }
      const name = data.contactName || data.customerName;
      await navigator.share({ files: [file], text: `Hello ${name}, here is your ${kind === "invoice" ? "invoice" : "order"} from Dev Sales Agency.` });
    } catch (err) {
      const e = err as Error;
      if (e.name === "AbortError") return; // closed the share sheet
      // The PDF took too long to make and the phone blocked the share: it is ready now, so one more tap works.
      if (e.name === "NotAllowedError") setStatus("PDF is ready. Tap \"Share PDF file\" again.");
      else setStatus(e.message || "Could not share the PDF");
    } finally {
      setBusy(null);
    }
  }

  const kinds: Kind[] = data?.invoiceToken ? ["order", "invoice"] : ["order"];

  return (
    <>
      <button type="button" className={className ?? "button secondary"} onClick={() => { setStatus(null); setOpen(true); }}>
        <Icon name="chat" />WhatsApp
      </button>
      <Modal open={open} title="Send on WhatsApp" onClose={() => setOpen(false)}>
        {loading && !data && <p className="muted">Loading...</p>}
        {error && <p className="wa-note bad">{error}</p>}
        {data && (
          <div className="wa-share">
            <div className="wa-to">
              <div className="wa-avatar"><Icon name="chat" /></div>
              <div>
                <div className="wa-name">{data.customerName}</div>
                <div className="muted">{data.phone ? `+${data.phone}` : data.rawPhone ? `${data.rawPhone} (not a valid WhatsApp number)` : "No phone number saved"}</div>
              </div>
            </div>
            {kinds.map((kind) => (
              <div key={kind} className="wa-doc">
                <div className="wa-doc-title">{kind === "invoice" ? `Invoice ${data.invoiceNumber ?? ""}` : `Order details ${data.orderNumber}`}</div>
                <div className="wa-doc-actions">
                  <button type="button" className="wa-btn" disabled={!data.phone} onClick={() => openChat(kind)}>
                    <Icon name="chat" />Open chat with PDF link
                  </button>
                  {canShareFiles && (
                    <button type="button" className="secondary" disabled={busy !== null} onClick={() => shareFile(kind)}>
                      <Icon name="pdf" />{busy === kind ? "Preparing PDF..." : "Share PDF file"}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {!data.invoiceToken && <p className="muted wa-small">The invoice can be sent after the order is approved.</p>}
            {status && <p className="wa-note">{status}</p>}
            <p className="muted wa-small">
              <b>Open chat</b> opens this customer&apos;s WhatsApp chat with the message ready; just press Send. The customer taps the link to open the PDF.
              {canShareFiles && <> <b>Share PDF file</b> sends the PDF itself: choose WhatsApp, then pick the customer.</>}
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
