"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Icon } from "@/components/icons";
import { api, useApi } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { Loader } from "@/components/ui";
import { WhatsAppShare } from "@/components/WhatsAppShare";

interface Data {
  orders_by_pk: {
    id: number; order_number: string; order_date: string; approval_status: string; approved_at: string | null; rejection_reason: string | null;
    cancelled_at: string | null; cancel_reason: string | null; edited_at: string | null;
    invoice_number: string | null; subtotal: number; discount_amount: number; cgst_amount: number; sgst_amount: number; igst_amount: number; round_off: number; grand_total: number; notes: string | null;
    customer: { business_name: string; phone: string };
    order_items: { id: number; product_name: string; unit: string; quantity: number; unit_price: number; taxable_amount: number }[];
  } | null;
}

function Detail() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const placed = search.get("placed") === "1";
  const edited = search.get("edited") === "1";
  const { data, loading, reload } = useApi<Data>(`orders/${id}`, undefined, 30000);
  const o = data?.orders_by_pk;
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function cancelOrder() {
    const reason = window.prompt("Cancel this order? It will not go to the office.\n\nReason (optional):", "");
    if (reason === null) return;
    setCancelling(true);
    setActionError(null);
    try {
      await api(`orders/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });
      router.replace(`/sales/orders/${id}`);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setCancelling(false);
    }
  }

  if (loading && !data) return <Loader label="Loading order" />;
  if (!o) return <div className="sa-empty">Order not found.</div>;

  const approved = o.approval_status === "approved";
  const rejected = o.approval_status === "rejected";
  const cancelled = o.approval_status === "cancelled";
  const pending = o.approval_status === "pending";
  const steps = [
    { label: "Order placed", sub: dateTime(o.order_date) + (o.edited_at ? ` (edited ${dateTime(o.edited_at)})` : ""), done: true, bad: false },
    cancelled
      ? { label: "Cancelled", sub: [dateTime(o.cancelled_at), o.cancel_reason].filter(Boolean).join(" - "), done: true, bad: true }
      : { label: rejected ? "Rejected by office" : "Approved by office", sub: rejected ? o.rejection_reason ?? "" : approved ? dateTime(o.approved_at) : "Waiting for the office", done: approved || rejected, bad: rejected },
  ];

  return (
    <>
      <Link href="/sales/orders" className="sa-back">&larr; All orders</Link>

      {edited && pending && <div className="sa-banner ok"><Icon name="check" /><div><strong>Order updated.</strong> The customer gets the new order on WhatsApp.</div></div>}
      {actionError && <div className="sa-banner danger"><div>{actionError}</div></div>}
      {placed && !cancelled && <div className="sa-banner ok"><Icon name="check" /><div><strong>Order placed.</strong> The office will approve it soon.</div></div>}

      <div className="sa-card">
        <div className="sa-row">
          <div className="sa-grow">
            <div className="sa-title">{o.customer.business_name}</div>
            <div className="sa-sub">{o.order_number}{o.invoice_number ? ` - Invoice ${o.invoice_number}` : ""}</div>
          </div>
          <div className="sa-total-big">{money(o.grand_total)}</div>
        </div>
        <ol className="sa-timeline">
          {steps.map((s) => (
            <li key={s.label} className={`${s.done ? "done" : ""}${s.bad ? " bad" : ""}`}>
              <span className="sa-tl-dot">{s.done && <Icon name={s.bad ? "close" : "check"} />}</span>
              <div><div className="sa-tl-title">{s.label}</div><div className="sa-sub">{s.sub}</div></div>
            </li>
          ))}
        </ol>
        <div className="sa-actions">
          <a className="sa-action" href={`tel:${o.customer.phone}`}><Icon name="phone" />Call</a>
          <a className="sa-action" href={`/backend/orders/${id}/pdf`} target="_blank" rel="noreferrer"><Icon name="pdf" />Order PDF</a>
          {approved && <a className="sa-action" href={`/backend/orders/${id}/pdf?type=invoice`} target="_blank" rel="noreferrer"><Icon name="pdf" />Invoice</a>}
          {!cancelled && <WhatsAppShare orderId={id} className="sa-action wa-open" />}
          {pending && <Link className="sa-action" href={`/sales/orders/new?edit=${id}`}><Icon name="edit" />Edit</Link>}
          {pending && <button type="button" className="sa-action danger" disabled={cancelling} onClick={cancelOrder}><Icon name="close" />{cancelling ? "Cancelling..." : "Cancel order"}</button>}
        </div>
      </div>

      <div className="sa-card">
        <h2>Items</h2>
        {o.order_items.map((i) => (
          <div key={i.id} className="sa-line"><span>{i.product_name} <span className="sa-sub">x {i.quantity} {i.unit}</span></span><span>{money(i.taxable_amount)}</span></div>
        ))}
        <hr />
        <div className="sa-line"><span>Subtotal</span><span>{money(o.subtotal)}</span></div>
        {Number(o.discount_amount) > 0 && <div className="sa-line"><span>Discount</span><span>- {money(o.discount_amount)}</span></div>}
        {Number(o.cgst_amount) > 0 && <div className="sa-line"><span>CGST</span><span>{money(o.cgst_amount)}</span></div>}
        {Number(o.sgst_amount) > 0 && <div className="sa-line"><span>SGST</span><span>{money(o.sgst_amount)}</span></div>}
        {Number(o.igst_amount) > 0 && <div className="sa-line"><span>IGST</span><span>{money(o.igst_amount)}</span></div>}
        {Number(o.round_off) !== 0 && <div className="sa-line"><span>Round off</span><span>{money(o.round_off)}</span></div>}
        <div className="sa-line total"><span>Total</span><span>{money(o.grand_total)}</span></div>
        {o.notes && <p className="sa-hint">Note: {o.notes}</p>}
      </div>
    </>
  );
}

export default function SalesOrderDetail() {
  return <Suspense><Detail /></Suspense>;
}
