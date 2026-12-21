"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { api, useApi } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { Badge, Stat, State } from "@/components/ui";
import { Modal } from "@/components/Modal";
import OrderEditor from "@/components/OrderEditor";
import { WhatsAppShare } from "@/components/WhatsAppShare";

interface OrderData {
  orders_by_pk: {
    id: number; order_number: string; order_date: string; approval_status: string; approved_at: string | null;
    rejection_reason: string | null; cancelled_at: string | null; cancel_reason: string | null; edited_at: string | null;
    refund_status: "refunded" | "not_refunded" | null; refund_amount: number | null; cancelled_by_user: { name: string } | null;
    invoice_number: string | null; invoice_date: string | null; notes: string | null;
    subtotal: number; discount_amount: number; cgst_amount: number; sgst_amount: number; igst_amount: number; round_off: number; grand_total: number;
    customer: { id: number; business_name: string; contact_person: string | null; phone: string; gst_number: string | null; address_line1: string; city: string | null; state: string | null };
    salesperson: { name: string; phone: string };
    approved_by_user: { name: string } | null;
    order_items: { id: number; product_id: number; sku: string; hsn_code: string | null; product_name: string; unit: string; quantity: number; free_qty: number; unit_price: number; discount_percent: number; discount_amount: number; taxable_amount: number; cgst_rate: number; cgst_amount: number; sgst_rate: number; sgst_amount: number; igst_rate: number; igst_amount: number }[];
    payments: { id: number; amount: number; payment_method: string; transaction_reference: string | null; payment_date: string; notes: string | null; received_by_user: { name: string } | null }[];
    whatsapp_messages: { id: number; kind: string; status: string; error: string | null; created_at: string }[];
  } | null;
  order_balances: { amount_paid: number; amount_remaining: number; computed_payment_status: string | null; days_outstanding: number }[];
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<OrderData>(`orders/${id}`);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  // Set when cancelling an approved order that has payments: the admin says what happened to the money.
  const [refundAsk, setRefundAsk] = useState<{ paid: number; reason: string } | null>(null);

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    setActionError(null);
    setMessage(null);
    try {
      await work();
      setMessage(done);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const approve = () => run(() => api(`orders/${id}/approve`, { method: "POST" }), "Order approved, stock updated and invoice created");
  const reject = () => {
    const reason = window.prompt("Reason for rejecting (optional)");
    if (reason === null) return;
    return run(() => api(`orders/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }), "Order rejected");
  };
  async function cancelOrder() {
    const approved = data?.orders_by_pk?.approval_status === "approved";
    const reason = window.prompt(
      approved ? "Cancel this approved order? Its stock will be put back.\n\nReason (optional):" : "Cancel this order?\n\nReason (optional):",
      "",
    );
    if (reason === null) return;
    await sendCancel(reason, null);
  }

  async function sendCancel(reason: string, refund: "refunded" | "not_refunded" | null) {
    setBusy(true);
    setActionError(null);
    setMessage(null);
    try {
      const res = await api<{ ok?: boolean; stockRestored?: boolean; needsRefundChoice?: boolean; paid?: number }>(
        `orders/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason, refund }) },
      );
      if (res.needsRefundChoice) {
        setRefundAsk({ paid: Number(res.paid), reason });
      } else {
        setRefundAsk(null);
        setMessage(res.stockRestored ? "Order cancelled and its stock put back" : "Order cancelled");
        reload();
      }
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const resend = (kind: "order_details" | "invoice") =>
    run(() => api(`orders/${id}/resend`, { method: "POST", body: JSON.stringify({ kind }) }), "WhatsApp message queued (see the log below)");

  function recordPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void run(async () => {
      await api("payments", {
        method: "POST",
        body: JSON.stringify({ orderId: Number(id), amount: Number(f.get("amount")), method: f.get("method"), reference: f.get("reference"), notes: f.get("notes") }),
      });
      form.reset();
    }, "Payment recorded");
  }

  const o = data?.orders_by_pk;
  const bal = data?.order_balances[0];

  return (
    <>
      <p><Link href="/admin/orders">&larr; Orders</Link></p>
      <State loading={loading && !data} error={error} label="Loading order" />
      {data && !o && <div className="error">Order not found</div>}
      {o && (
        <>
          <h1>
            {o.order_number} <Badge value={o.approval_status} /> {bal?.computed_payment_status && <Badge value={bal.computed_payment_status} />}
          </h1>
          {message && <div style={{ color: "var(--ok)" }}>{message}</div>}
          {actionError && <div className="error">{actionError}</div>}

          <div className="row">
            <a className="button secondary" href={`/backend/orders/${id}/pdf`} target="_blank">Order PDF</a>
            {o.approval_status === "approved" && <a className="button secondary" href={`/backend/orders/${id}/pdf?type=invoice`} target="_blank">Invoice PDF</a>}
            {o.approval_status !== "cancelled" && <WhatsAppShare orderId={id} className="button wa-open" />}
            <button className="secondary" disabled={busy} onClick={() => resend("order_details")}>Resend order on WhatsApp</button>
            {o.approval_status === "approved" && <button className="secondary" disabled={busy} onClick={() => resend("invoice")}>Resend invoice on WhatsApp</button>}
            {o.approval_status === "pending" && (
              <>
                <button disabled={busy} onClick={approve}>Approve order</button>
                <button className="secondary" disabled={busy} onClick={() => setEditing(true)}>Edit order</button>
                <button className="danger" disabled={busy} onClick={reject}>Reject</button>
              </>
            )}
            {(o.approval_status === "pending" || o.approval_status === "approved") && (
              <button className="danger" disabled={busy} onClick={cancelOrder}>Cancel order</button>
            )}
          </div>

          {o.approval_status === "approved" && bal && (
            <div className="grid">
              <Stat label="Order total" value={money(o.grand_total)} />
              <Stat label="Paid so far" value={money(bal.amount_paid)} />
              <Stat label="Money remaining" value={money(bal.amount_remaining)} danger={bal.amount_remaining > 0} />
              <Stat label="Days outstanding" value={bal.amount_remaining > 0 ? bal.days_outstanding : "-"} />
            </div>
          )}

          <div className="two">
            <div className="card">
              <h2>Customer</h2>
              <dl className="kv">
                <dt>Business</dt><dd><Link href={`/admin/customers/${o.customer.id}`}>{o.customer.business_name}</Link></dd>
                <dt>Contact</dt><dd>{o.customer.contact_person ?? "-"}</dd>
                <dt>Phone</dt><dd>{o.customer.phone}</dd>
                <dt>GST no.</dt><dd>{o.customer.gst_number ?? "-"}</dd>
                <dt>Address</dt><dd>{[o.customer.address_line1, o.customer.city, o.customer.state].filter(Boolean).join(", ")}</dd>
              </dl>
            </div>
            <div className="card">
              <h2>Order</h2>
              <dl className="kv">
                <dt>Created</dt><dd>{dateTime(o.order_date)}</dd>
                <dt>Salesperson</dt><dd>{o.salesperson.name} ({o.salesperson.phone})</dd>
                <dt>Approved by</dt><dd>{o.approved_by_user ? `${o.approved_by_user.name} on ${dateTime(o.approved_at)}` : "-"}</dd>
                <dt>Invoice no.</dt><dd>{o.invoice_number ?? "-"}</dd>
                {o.edited_at && (<><dt>Last edited</dt><dd>{dateTime(o.edited_at)}</dd></>)}
                {o.rejection_reason && (<><dt>Rejected because</dt><dd>{o.rejection_reason}</dd></>)}
                {o.approval_status === "cancelled" && (
                  <>
                    <dt>Cancelled</dt>
                    <dd>{dateTime(o.cancelled_at)}{o.cancelled_by_user ? ` by ${o.cancelled_by_user.name}` : ""}{o.cancel_reason ? ` - ${o.cancel_reason}` : ""}</dd>
                    {o.refund_status && (<><dt>Payment</dt><dd>{money(o.refund_amount)} {o.refund_status === "refunded" ? "refunded to the customer" : "not refunded (kept by the agency)"}</dd></>)}
                  </>
                )}
                {o.notes && (<><dt>Notes</dt><dd>{o.notes}</dd></>)}
              </dl>
            </div>
          </div>

          <div className="card table-wrap">
            <h2>Items</h2>
            <table>
              <thead><tr><th>SKU</th><th>Product</th><th>HSN</th><th className="num">Qty</th><th className="num">Free</th><th className="num">Rate</th><th className="num">Discount</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th></tr></thead>
              <tbody>
                {o.order_items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.sku}</td><td>{i.product_name}</td><td>{i.hsn_code ?? "-"}</td>
                    <td className="num">{i.quantity} {i.unit}</td>
                    <td className="num">{Number(i.free_qty) > 0 ? i.free_qty : "-"}</td>
                    <td className="num">{money(i.unit_price)}</td>
                    <td className="num">{i.discount_amount > 0 ? `${money(i.discount_amount)} (${i.discount_percent}%)` : "-"}</td>
                    <td className="num">{money(i.taxable_amount)}</td>
                    <td className="num">{Number(i.cgst_rate) > 0 ? `${money(i.cgst_amount)} (${i.cgst_rate}%)` : "-"}</td>
                    <td className="num">{Number(i.sgst_rate) > 0 ? `${money(i.sgst_amount)} (${i.sgst_rate}%)` : "-"}</td>
                    <td className="num">{Number(i.igst_rate) > 0 ? `${money(i.igst_amount)} (${i.igst_rate}%)` : "-"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={10} className="num">Subtotal</td><td className="num">{money(o.subtotal)}</td></tr>
                <tr><td colSpan={10} className="num">Discount</td><td className="num">- {money(o.discount_amount)}</td></tr>
                <tr><td colSpan={10} className="num">CGST</td><td className="num">{money(o.cgst_amount)}</td></tr>
                <tr><td colSpan={10} className="num">SGST</td><td className="num">{money(o.sgst_amount)}</td></tr>
                <tr><td colSpan={10} className="num">IGST</td><td className="num">{money(o.igst_amount)}</td></tr>
                <tr><td colSpan={10} className="num">Round off</td><td className="num">{money(o.round_off)}</td></tr>
                <tr><th colSpan={10} className="num">Grand total</th><th className="num">{money(o.grand_total)}</th></tr>
              </tfoot>
            </table>
          </div>

          <div className="card table-wrap">
            <h2>Payments</h2>
            <table>
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Received by</th><th>Notes</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {o.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{dateTime(p.payment_date)}</td><td>{p.payment_method.replace("_", " ")}</td><td>{p.transaction_reference ?? "-"}</td>
                    <td>{p.received_by_user?.name ?? "-"}</td><td>{p.notes ?? ""}</td><td className="num">{money(p.amount)}</td>
                  </tr>
                ))}
                {o.payments.length === 0 && <tr><td colSpan={6} className="muted">No payments yet</td></tr>}
              </tbody>
            </table>

            {o.approval_status === "approved" && bal && bal.amount_remaining > 0 && (
              <form onSubmit={recordPayment} className="row" style={{ marginTop: 16 }}>
                <label className="field">Amount<input name="amount" type="number" step="0.01" min="0.01" max={bal.amount_remaining} defaultValue={bal.amount_remaining} required /></label>
                <label className="field">Method
                  <select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option><option value="other">Other</option></select>
                </label>
                <label className="field">Reference<input name="reference" placeholder="UPI / cheque no." /></label>
                <label className="field">Notes<input name="notes" /></label>
                <button disabled={busy}>Record payment</button>
              </form>
            )}
          </div>

          <Modal open={editing} wide title={`Edit ${o.order_number}`} onClose={() => setEditing(false)}>
            <OrderEditor
              orderId={o.id}
              notes={o.notes}
              initial={o.order_items.map((i) => ({ productId: i.product_id, name: i.product_name, unit: i.unit, quantity: Number(i.quantity), free: Number(i.free_qty) }))}
              onCancel={() => setEditing(false)}
              onDone={() => { setEditing(false); setMessage("Order updated; the customer gets the new order on WhatsApp"); reload(); }}
            />
          </Modal>

          <Modal open={!!refundAsk} title="Payment on this order" onClose={() => setRefundAsk(null)}>
            {refundAsk && (
              <>
                <p>{money(refundAsk.paid)} was already received for this order. What happened to that money?</p>
                <div className="row" style={{ gap: 10 }}>
                  <button disabled={busy} onClick={() => sendCancel(refundAsk.reason, "refunded")}>I refunded {money(refundAsk.paid)} to the customer</button>
                  <button className="secondary" disabled={busy} onClick={() => sendCancel(refundAsk.reason, "not_refunded")}>Not refunded</button>
                  <button className="secondary" disabled={busy} onClick={() => setRefundAsk(null)}>Don&apos;t cancel</button>
                </div>
              </>
            )}
          </Modal>

          <div className="card table-wrap">
            <h2>WhatsApp log</h2>
            <table>
              <thead><tr><th>When</th><th>Message</th><th>Status</th><th>Details</th></tr></thead>
              <tbody>
                {o.whatsapp_messages.map((m) => (
                  <tr key={m.id}><td>{dateTime(m.created_at)}</td><td>{m.kind.replace(/_/g, " ")}</td><td><Badge value={m.status} /></td><td className="muted">{m.error ?? ""}</td></tr>
                ))}
                {o.whatsapp_messages.length === 0 && <tr><td colSpan={4} className="muted">Nothing sent yet</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
