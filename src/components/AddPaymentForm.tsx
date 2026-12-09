"use client";

import { FormEvent, useState } from "react";
import { api, useApi } from "@/lib/api";
import { dateOnly, money } from "@/lib/format";
import { istToday } from "@/lib/dates";
import { Stat } from "@/components/ui";

interface Owing { customer_id: number; business_name: string; total_outstanding: number }
interface Unpaid { order_id: number; order_number: string; order_date: string; invoice_number: string | null; grand_total: number; amount_paid: number; amount_remaining: number }

interface Props {
  /** Pre-select a customer (used when opened from a customer page). */
  customerId?: number;
  /** Hide the form's own title and Cancel button, for use inside a popup that already has them. */
  embedded?: boolean;
  onDone: (message: string) => void;
  onCancel: () => void;
}

/** Admin form: record money received from a customer and apply it to their unpaid bills. */
export default function AddPaymentForm({ customerId: initialCustomer, embedded, onDone, onCancel }: Props) {
  const { data: owing } = useApi<{ customer_balances: Owing[] }>("payments", { owing: 1 });
  const [customerId, setCustomerId] = useState(initialCustomer ? String(initialCustomer) : "");
  const { data: unpaidData } = useApi<{ order_balances: Unpaid[] }>("payments", { unpaidForCustomer: Number(customerId) || 0 });
  const [orderId, setOrderId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(istToday());
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unpaid = customerId ? unpaidData?.order_balances ?? [] : [];
  const target = orderId ? unpaid.filter((o) => String(o.order_id) === orderId) : unpaid;
  const due = target.reduce((t, o) => t + Number(o.amount_remaining), 0);
  const billTotal = target.reduce((t, o) => t + Number(o.grand_total), 0);
  const alreadyPaid = target.reduce((t, o) => t + Number(o.amount_paid), 0);
  const value = Number(amount || due);

  // Preview of how the money will be shared across bills, oldest first. Every bill is listed, with 0 for the ones not reached.
  let left = value;
  const preview = target.map((o) => {
    const pay = Math.max(Math.min(left, Number(o.amount_remaining)), 0);
    left -= pay;
    return { o, pay };
  });

  function chooseCustomer(v: string) {
    setCustomerId(v);
    setOrderId("");
    setAmount("");
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!customerId) return setError("Choose a customer");
    if (!(value > 0)) return setError("Enter the amount received");
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ payment: { allocations: { orderNumber: string; remaining: number }[]; customerRemaining: number } }>("payments/customer", {
        method: "POST",
        body: JSON.stringify({ customerId: Number(customerId), orderId: orderId ? Number(orderId) : undefined, amount: value, method, reference, notes, paymentDate: date }),
      });
      const p = res.payment;
      const bills = p.allocations.map((a) => {
        const bill = unpaid.find((o) => o.order_number === a.orderNumber);
        return `${a.orderNumber} (bill ${bill ? money(bill.grand_total) : "-"}, due now ${money(a.remaining)})`;
      }).join(", ");
      onDone(`Recorded ${money(value)} against ${bills}. Customer balance now ${money(p.customerRemaining)}.`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      {!embedded && <div className="card-title"><h2>Add payment</h2><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>}

      <div className="row">
        <label className="field" style={{ flex: "2 1 240px" }}>Customer
          <select value={customerId} onChange={(e) => chooseCustomer(e.target.value)} required>
            <option value="">Choose a customer who owes money...</option>
            {owing?.customer_balances.map((c) => <option key={c.customer_id} value={c.customer_id}>{c.business_name} (owes {money(c.total_outstanding)})</option>)}
          </select>
        </label>
        {customerId && (
          <label className="field" style={{ flex: "2 1 240px" }}>Apply to
            <select value={orderId} onChange={(e) => { setOrderId(e.target.value); setAmount(""); }}>
              <option value="">Oldest unpaid bills first ({money(unpaid.reduce((t, o) => t + Number(o.amount_remaining), 0))} due)</option>
              {unpaid.map((o) => <option key={o.order_id} value={o.order_id}>{o.invoice_number ?? o.order_number} - bill {money(o.grand_total)}, {money(o.amount_remaining)} due ({dateOnly(o.order_date)})</option>)}
            </select>
          </label>
        )}
      </div>

      {customerId && unpaid.length === 0 && unpaidData && <p className="muted">This customer has no unpaid approved orders.</p>}

      {customerId && unpaid.length > 0 && (
        <>
          <div className="grid">
            <Stat bubble icon="bill" label={orderId ? "Bill total" : `Total of ${target.length} unpaid bill${target.length === 1 ? "" : "s"}`} value={money(billTotal)} />
            <Stat bubble icon="check" tone="ok" label="Already paid" value={money(alreadyPaid)} />
            <Stat bubble icon="alert" tone={due > 0 ? "warn" : "ok"} label="Balance due" value={money(due)} />
            <Stat bubble icon="wallet" tone={value > due ? "danger" : "ok"} label="Due after this payment" value={money(Math.max(due - value, 0))} hint={value > 0 ? `${money(value)} being received` : undefined} />
          </div>
          <div className="row">
            <label className="field">Amount received
              <input type="number" step="0.01" min="0.01" max={due} value={amount} placeholder={String(due)} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <button type="button" className="secondary" onClick={() => setAmount(String(due))}>Full {money(due)}</button>
            <label className="field">Method
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option><option value="other">Other</option>
              </select>
            </label>
            <label className="field">Date received<input type="date" value={date} max={istToday()} onChange={(e) => setDate(e.target.value)} /></label>
          </div>
          <div className="row">
            <label className="field" style={{ flex: "1 1 200px" }}>Reference<input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UPI id / cheque no. / transaction id" /></label>
            <label className="field" style={{ flex: "1 1 200px" }}>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </div>

          {preview.length > 0 && (
            <div className="table-wrap" style={{ marginBottom: 12 }}>
              <table>
                <thead><tr><th>Bill</th><th>Date</th><th className="num">Bill total</th><th className="num">Paid so far</th><th className="num">Due</th><th className="num">This payment</th><th className="num">Left after</th></tr></thead>
                <tbody>
                  {preview.map(({ o, pay }) => (
                    <tr key={o.order_id}>
                      <td>{o.invoice_number ?? o.order_number}</td><td>{dateOnly(o.order_date)}</td>
                      <td className="num">{money(o.grand_total)}</td>
                      <td className="num">{money(o.amount_paid)}</td>
                      <td className="num">{money(o.amount_remaining)}</td>
                      <td className="num">{pay > 0 ? <strong>{money(pay)}</strong> : <span className="muted">-</span>}</td>
                      <td className="num">{money(Number(o.amount_remaining) - pay)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={2}>Total</th>
                    <th className="num">{money(billTotal)}</th>
                    <th className="num">{money(alreadyPaid)}</th>
                    <th className="num">{money(due)}</th>
                    <th className="num">{money(Math.min(value, due))}</th>
                    <th className="num">{money(Math.max(due - value, 0))}</th>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {value > due && <div className="error">The amount is more than the balance due ({money(due)}).</div>}
          {error && <div className="error">{error}</div>}
          <button disabled={busy || value > due}>{busy ? "Saving..." : `Record ${money(value)}`}</button>
        </>
      )}
      {!(customerId && unpaid.length > 0) && error && <div className="error">{error}</div>}
    </form>
  );
}
