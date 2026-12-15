"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import AddPaymentForm from "@/components/AddPaymentForm";
import { HBars } from "@/components/charts";
import CustomerForm from "@/components/CustomerForm";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { dateTime, money } from "@/lib/format";
import { api, useApi } from "@/lib/api";
import { checkInVerdict, colorFor, formatDistance } from "@/lib/geo";
import { addDays, daysBetween, endOfDay, istToday, shortDate, startOfDay } from "@/lib/dates";
import { Badge, Stat, State } from "@/components/ui";

interface Data {
  customers_by_pk: {
    business_name: string; contact_person: string | null; phone: string; whatsapp_phone: string | null; gst_number: string | null;
    address_line1: string; city: string | null; state: string | null; pincode: string | null; latitude: number | null; longitude: number | null;
    is_active: boolean; created_at: string; assigned_salesperson: { id: number; name: string; phone: string } | null;
  } | null;
  customer_balances: { total_billed: number; total_paid: number; total_outstanding: number; open_orders: number }[];
  /** Totals and top products computed by the backend in SQL. */
  summary: {
    orders: { count: number; approvedCount: number; approvedValue: number };
    payments: { count: number; total: number; last: { amount: number; date: string } | null };
    visits: { count: number; last: string | null };
    topProducts: { name: string; unit: string; value: number; qty: number }[];
    listLimit: number;
  };
  /** Newest rows only (up to listLimit); "Show more" raises the limit. The ledger page is shown oldest first. */
  ledgerPage: Data["customer_ledger"];
  orderPage: Data["order_balances"];
  paymentPage: Data["payment_history"];
  visitPage: Data["visits"];
  customer_ledger: { entry_date: string; entry_type: string; order_id: number; reference: string; debit: number; credit: number; running_balance: number }[];
  order_balances: { order_id: number; order_number: string; order_date: string; approval_status: string; computed_payment_status: string | null; grand_total: number; amount_paid: number; amount_remaining: number }[];
  payment_history: { payment_id: number; payment_date: string; amount: number; payment_method: string; transaction_reference: string | null; notes: string | null; order_id: number; order_number: string; invoice_number: string | null; received_by_name: string | null }[];
  visits: { id: number; checked_in_at: string; distance_from_customer_m: number | null; notes: string | null; salesperson_id: number; salesperson: { name: string } }[];
  users: { id: number; name: string; is_active: boolean }[];
}

type Preset = "today" | "7" | "30" | "month" | "all" | "custom";
const PRESETS: [Preset, string][] = [["today", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["month", "This month"], ["all", "All time"]];
const ALL_TIME_FROM = "2000-01-01";

function rangeFor(preset: Preset, today: string): { from: string; to: string } {
  if (preset === "today") return { from: today, to: today };
  if (preset === "7") return { from: addDays(today, -6), to: today };
  if (preset === "30") return { from: addDays(today, -29), to: today };
  if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  return { from: ALL_TIME_FROM, to: today };
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const today = istToday();
  const [preset, setPreset] = useState<Preset>("all");
  const [from, setFrom] = useState(ALL_TIME_FROM);
  const [to, setTo] = useState(today);
  const [orderStatus, setOrderStatus] = useState("");
  const [method, setMethod] = useState("");
  const [limit, setLimit] = useState(100);

  function choose(p: Preset) {
    setPreset(p);
    const r = rangeFor(p, today);
    setFrom(r.from);
    setTo(r.to);
  }

  const customerId = Number(id);
  const range = (a: string, b: string) => ({ from: startOfDay(a), to: endOfDay(b) });
  const { data, error, loading, reload } = useApi<Data>(`customers/${customerId}`, {
    ...range(from, to),
    orderStatus: orderStatus || undefined,
    method: method || undefined,
    limit,
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const c = data?.customers_by_pk;
  const bal = data?.customer_balances[0];
  const sm = data?.summary;
  const payments = data?.paymentPage ?? [];
  const visits = data?.visitPage ?? [];
  const orders = data?.orderPage ?? [];
  const ledger = data?.ledgerPage ?? [];
  const lastPayment = sm?.payments.last ?? null;
  const billedInRange = sm?.orders.approvedValue ?? 0;
  const paidInRange = sm?.payments.total ?? 0;
  const paymentCount = sm?.payments.count ?? 0;
  const visitCount = sm?.visits.count ?? 0;
  const lastVisit = sm?.visits.last ?? null;
  const filtered = preset !== "all" || !!orderStatus || !!method;
  const topProducts = sm?.topProducts ?? [];
  const listLimit = sm?.listLimit ?? limit;
  const showMore = (shown: number, total: number, cols: number) =>
    shown >= listLimit && total > shown ? (
      <tr><td colSpan={cols}><button type="button" className="secondary" onClick={() => setLimit(limit + 100)}>Show more ({shown} of {total})</button></td></tr>
    ) : null;

  async function toggleActive() {
    if (!c) return;
    setActionError(null);
    try {
      await api(`customers/${id}`, { method: "PATCH", body: JSON.stringify({ isActive: !c.is_active }) });
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  const mapUrl = c && c.latitude != null && c.longitude != null
    ? `https://www.google.com/maps?q=${c.latitude},${c.longitude}`
    : c ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.business_name, c.address_line1, c.city].filter(Boolean).join(" "))}` : "#";

  return (
    <>
      <p><Link href="/admin/customers">&larr; Customers</Link></p>
      <State loading={loading && !data} error={error} label="Loading customer" />
      {c && (
        <>
          <div className="card sp-detail-head">
            <span className="sp-avatar big" style={{ background: colorFor(Number(id)) }}>{initials(c.business_name)}</span>
            <div className="sp-id">
              <h1 style={{ margin: 0 }}>{c.business_name} {!c.is_active && <span className="sp-chip disabled">hidden</span>}</h1>
              <div className="muted">
                {c.contact_person ? `${c.contact_person} · ` : ""}{c.phone}{c.whatsapp_phone && c.whatsapp_phone !== c.phone ? ` (WhatsApp ${c.whatsapp_phone})` : ""}
                {c.gst_number && <> &middot; GST {c.gst_number}</>}
              </div>
              <div className="muted">{[c.address_line1, c.city, c.state, c.pincode].filter(Boolean).join(", ")} &middot; <a href={mapUrl} target="_blank" rel="noreferrer">Open in Maps</a></div>
              <div className="muted">
                Salesperson: {c.assigned_salesperson ? <Link href={`/admin/salespeople/${c.assigned_salesperson.id}`}>{c.assigned_salesperson.name}</Link> : <strong style={{ color: "var(--warn)" }}>Not assigned</strong>}
                {" "}&middot; Customer since {new Date(c.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
              </div>
            </div>
            <div className="sp-detail-actions">
              {bal && bal.total_outstanding > 0 && <button onClick={() => { setAdding(!adding); setMessage(null); }}>{adding ? "Close" : "+ Add payment"}</button>}
              <button type="button" className="icon-btn" aria-label="Edit customer" title="Edit" onClick={() => setEditing(true)}><Icon name="edit" /></button>
              <button className="secondary" onClick={toggleActive}>{c.is_active ? "Hide" : "Show"}</button>
            </div>
          </div>
          {actionError && <div className="error">{actionError}</div>}
          {message && <div className="success">{message}</div>}
          {adding && <AddPaymentForm customerId={Number(id)} onCancel={() => setAdding(false)} onDone={(m) => { setAdding(false); setMessage(m); reload(); }} />}
          <div className="filters">
            <div className="chips">
              {PRESETS.map(([p, label]) => <button key={p} className={preset === p ? "on" : ""} onClick={() => choose(p)}>{label}</button>)}
            </div>
            <label className="field">From<input type="date" value={from === ALL_TIME_FROM ? "" : from} max={to} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setPreset("custom"); } }} /></label>
            <label className="field">To<input type="date" value={to} min={from === ALL_TIME_FROM ? undefined : from} max={today} onChange={(e) => { if (e.target.value) { setTo(e.target.value); setPreset("custom"); } }} /></label>
            <label className="field">Order status
              <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>
                <option value="">Any</option><option value="approved">Approved</option><option value="pending">Pending</option><option value="rejected">Rejected</option>
              </select>
            </label>
            <label className="field">Payment method
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">Any</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option><option value="other">Other</option>
              </select>
            </label>
            <button type="button" className="icon-btn" aria-label="Reset filters" title="Reset filters" onClick={() => { choose("all"); setOrderStatus(""); setMethod(""); }}><Icon name="refresh" /></button>
          </div>
          <p className="muted" style={{ margin: "-6px 0 12px" }}>
            {from === ALL_TIME_FROM ? "All time" : `${shortDate(from)} to ${shortDate(to)} (${daysBetween(from, to) + 1} days)`}
            {orderStatus && <> &middot; {orderStatus} orders only</>}
            {method && <> &middot; {method.replace("_", " ")} payments only</>}
            {filtered && <> &middot; the outstanding card always shows the current balance</>}
          </p>

          {bal && (
            <div className="grid">
              <Stat bubble icon="bill" label={filtered ? "Billed in range" : "Total billed"} value={money(filtered ? billedInRange : bal.total_billed)} hint={`${sm?.orders.approvedCount ?? 0} approved of ${sm?.orders.count ?? 0} orders`} />
              <Stat bubble icon="check" tone="ok" label={filtered ? "Paid in range" : "Total paid"} value={money(filtered ? paidInRange : bal.total_paid)} hint={`${paymentCount} payments`} />
              <Stat bubble icon="alert" tone={bal.total_outstanding > 0 ? "danger" : "ok"} label="Outstanding now" value={money(bal.total_outstanding)} hint={bal.total_outstanding > 0 ? `${bal.open_orders} open orders, still to collect` : "nothing due"} />
              <Stat bubble icon="customers" label="Visits" value={visitCount} hint={lastVisit ? `last ${dateTime(lastVisit)}` : "none in this range"} />
              <Stat bubble icon="clock" label="Last payment" value={lastPayment ? money(lastPayment.amount) : "-"} hint={lastPayment ? dateTime(lastPayment.date) : "none in this range"} />
            </div>
          )}

          <div className="card table-wrap">
            <div className="card-title"><h2>Payments received</h2><span className="muted">{paymentCount} payments, {money(paidInRange)}</span></div>
            <table>
              <thead><tr><th>Date</th><th>Bill</th><th>Method</th><th>Reference</th><th>Recorded by</th><th>Notes</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td>{dateTime(p.payment_date)}</td>
                    <td><Link href={`/admin/orders/${p.order_id}`}>{p.invoice_number ?? p.order_number}</Link></td>
                    <td>{p.payment_method.replace("_", " ")}</td>
                    <td>{p.transaction_reference ?? "-"}</td>
                    <td>{p.received_by_name ?? "-"}</td>
                    <td>{p.notes ?? "-"}</td>
                    <td className="num"><strong>{money(p.amount)}</strong></td>
                  </tr>
                ))}
                {payments.length === 0 && <tr><td colSpan={7} className="muted">No payments found</td></tr>}
                {showMore(payments.length, paymentCount, 7)}
              </tbody>
            </table>
          </div>

          <div className="card table-wrap">
            <h2>Orders</h2>
            <table>
              <thead><tr><th>Order</th><th>Date</th><th>Approval</th><th>Payment</th><th className="num">Total</th><th className="num">Paid</th><th className="num">Remaining</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.order_id}>
                    <td><Link href={`/admin/orders/${o.order_id}`}>{o.order_number}</Link></td>
                    <td>{dateTime(o.order_date)}</td>
                    <td><Badge value={o.approval_status} /></td>
                    <td><Badge value={o.computed_payment_status} /></td>
                    <td className="num">{money(o.grand_total)}</td><td className="num">{money(o.amount_paid)}</td><td className="num">{money(o.amount_remaining)}</td>
                  </tr>
                ))}
                {orders.length === 0 && <tr><td colSpan={7} className="muted">No orders found</td></tr>}
                {showMore(orders.length, sm?.orders.count ?? 0, 7)}
              </tbody>
            </table>
          </div>

          <div className="card table-wrap">
            <div className="card-title"><h2>Visits by salespeople</h2><span className="muted">{visitCount} visits{lastVisit ? `, last ${dateTime(lastVisit)}` : ""}</span></div>
            <table>
              <thead><tr><th>Visited at</th><th>Salesperson</th><th className="num">Distance from shop</th><th>Result</th><th>Notes</th></tr></thead>
              <tbody>
                {visits.map((v) => {
                  const verdict = checkInVerdict(v.distance_from_customer_m == null ? null : Number(v.distance_from_customer_m));
                  return (
                    <tr key={v.id}>
                      <td>{dateTime(v.checked_in_at)}</td>
                      <td><Link href={`/admin/salespeople/${v.salesperson_id}`}>{v.salesperson.name}</Link></td>
                      <td className="num">{v.distance_from_customer_m != null ? formatDistance(Number(v.distance_from_customer_m)) : "-"}</td>
                      <td><span className={`badge ${verdict.tone}`}>{verdict.label}</span></td>
                      <td>{v.notes ?? "-"}</td>
                    </tr>
                  );
                })}
                {visits.length === 0 && <tr><td colSpan={5} className="muted">No visits found</td></tr>}
                {showMore(visits.length, visitCount, 5)}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2>What this customer buys</h2>
            {topProducts.length ? <HBars rows={topProducts.map((p) => ({ label: p.name, value: p.value, sub: `${p.qty} ${p.unit}` }))} format={money} /> : <div className="empty">No approved orders in this range</div>}
          </div>

          <div className="card table-wrap">
            <h2>Ledger</h2>
            <table>
              <thead><tr><th>Date</th><th>Entry</th><th>Reference</th><th className="num">Invoiced</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {ledger.length >= listLimit && (
                  <tr><td colSpan={6}><button type="button" className="secondary" onClick={() => setLimit(limit + 100)}>Show older entries</button></td></tr>
                )}
                {ledger.map((l, i) => (
                  <tr key={i}>
                    <td>{dateTime(l.entry_date)}</td>
                    <td><Link href={`/admin/orders/${l.order_id}`}>{l.entry_type}</Link></td>
                    <td>{l.reference}</td>
                    <td className="num">{l.debit > 0 ? money(l.debit) : ""}</td>
                    <td className="num">{l.credit > 0 ? money(l.credit) : ""}</td>
                    <td className="num"><strong>{money(l.running_balance)}</strong></td>
                  </tr>
                ))}
                {ledger.length === 0 && <tr><td colSpan={6} className="muted">No entries found</td></tr>}
              </tbody>
            </table>
          </div>

          <Modal open={editing} wide title={`Edit ${c.business_name}`} onClose={() => setEditing(false)}>
            <CustomerForm
              customer={{ id: Number(id), ...c, assigned_salesperson_id: c.assigned_salesperson?.id ?? null }}
              salespeople={data.users.filter((u) => u.is_active)}
              onDone={() => { setEditing(false); setMessage("Customer saved"); reload(); }}
            />
          </Modal>
        </>
      )}
    </>
  );
}
