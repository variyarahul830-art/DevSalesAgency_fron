"use client";

import Link from "next/link";
import { useState } from "react";
import { dateTime, money } from "@/lib/format";
import { useApi } from "@/lib/api";
import { PageHead, Pagination, SkeletonRows, Stat, State } from "@/components/ui";
import AddPaymentForm from "@/components/AddPaymentForm";

interface Row {
  payment_id: number; payment_date: string; amount: number; payment_method: string; transaction_reference: string | null;
  order_id: number; order_number: string; customer_name: string; salesperson_name: string; received_by_name: string | null;
}
interface Data {
  payment_history: Row[];
  page: number;
  totalPages: number;
  total: number;
  totalAmount: number;
  totalsByMethod: Record<string, number>;
}

export default function PaymentsPage() {
  const [method, setMethod] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const { data, error, loading, reload } = useApi<Data>("payments", {
    page,
    method: method || undefined,
    search: search.trim() || undefined,
    from: from ? `${from}T00:00:00+05:30` : undefined,
    to: to ? `${to}T23:59:59+05:30` : undefined,
  });
  const rows = data?.payment_history ?? [];
  const total = data?.totalAmount ?? 0;
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  const setMethodReset = resetPage(setMethod);
  const setSearchReset = resetPage(setSearch);
  const setFromReset = resetPage(setFrom);
  const setToReset = resetPage(setTo);

  return (
    <>
      <PageHead title="Payments" subtitle="Every payment received. Salespeople do not collect money, you record it here.">
        <button onClick={() => { setAdding(!adding); setMessage(null); }}>{adding ? "Close" : "Add payment"}</button>
      </PageHead>
      {message && <div className="success">{message}</div>}
      {adding && <AddPaymentForm onCancel={() => setAdding(false)} onDone={(m) => { setAdding(false); setMessage(m); reload(); }} />}
      <div className="filters">
        <label className="field grow">Customer<input value={search} onChange={(e) => setSearchReset(e.target.value)} /></label>
        <label className="field">Method
          <select value={method} onChange={(e) => setMethodReset(e.target.value)}>
            <option value="">All</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option><option value="other">Other</option>
          </select>
        </label>
        <label className="field">From<input type="date" value={from} onChange={(e) => setFromReset(e.target.value)} /></label>
        <label className="field">To<input type="date" value={to} onChange={(e) => setToReset(e.target.value)} /></label>
        <button className="secondary" onClick={() => { setMethod(""); setSearch(""); setFrom(""); setTo(""); setPage(1); }}>Clear</button>
      </div>
      <div className="grid">
        <Stat loading={!data} icon="wallet" tone="ok" label="Total collected" value={money(total)} hint={`${data?.total ?? 0} payments`} />
        <Stat loading={!data} icon="cart" label="Average payment" value={money(data?.total ? total / data.total : 0)} />
        {["cash", "upi", "bank_transfer", "cheque"].map((m) => (
          <Stat loading={!data} key={m} icon="payments" label={m.replace("_", " ")} value={money(data?.totalsByMethod[m] ?? 0)} />
        ))}
      </div>
      <State loading={loading} error={error} label="Loading payments" compact />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Order</th><th>Customer</th><th>Method</th><th>Reference</th><th>Received by</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.payment_id}>
                <td>{dateTime(p.payment_date)}</td>
                <td><Link href={`/admin/orders/${p.order_id}`}>{p.order_number}</Link></td>
                <td>{p.customer_name}</td>
                <td>{p.payment_method.replace("_", " ")}</td>
                <td>{p.transaction_reference ?? "-"}</td>
                <td>{p.received_by_name ?? "-"}</td>
                <td className="num">{money(p.amount)}</td>
              </tr>
            ))}
            {!data && !error && <SkeletonRows cols={7} />}
            {rows.length === 0 && !loading && <tr><td colSpan={7} className="muted">No payments found</td></tr>}
          </tbody>
          {rows.length > 0 && <tfoot><tr><th colSpan={6}>Total collected ({data?.total ?? 0} payments)</th><th className="num">{money(total)}</th></tr></tfoot>}
        </table>
      </div>
      <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}
