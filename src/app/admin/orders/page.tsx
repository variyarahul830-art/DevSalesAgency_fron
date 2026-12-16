"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { addDays, istToday } from "@/lib/dates";
import { money, dateTime } from "@/lib/format";
import { useApi } from "@/lib/api";
import { Badge, PageHead, Pagination, SkeletonRows, Stat, State } from "@/components/ui";

interface Row {
  order_id: number; order_number: string; order_date: string; customer_name: string; salesperson_name: string;
  approval_status: string; computed_payment_status: string | null; grand_total: number; amount_paid: number; amount_remaining: number;
}
interface StatusTotals { pending: number; approved: number; rejected: number; cancelled?: number }
interface Data {
  order_balances: Row[];
  page: number;
  totalPages: number;
  total: number;
  totalsByStatus: { grandTotal: StatusTotals; amountPaid: StatusTotals; amountRemaining: StatusTotals };
}

type Period = "all" | "today" | "yesterday" | "7d" | "custom";
const PERIODS: [Period, string][] = [["all", "All time"], ["today", "Today"], ["yesterday", "Yesterday"], ["7d", "Last 7 days"], ["custom", "Custom"]];
const SAVED_KEY = "adminOrdersFilters";

function rangeFor(period: Period, today: string): { from: string; to: string } {
  if (period === "today") return { from: today, to: today };
  if (period === "yesterday") return { from: addDays(today, -1), to: addDays(today, -1) };
  if (period === "7d") return { from: addDays(today, -6), to: today };
  return { from: "", to: "" };
}

function Orders() {
  const urlParams = useSearchParams();
  // Filters come from the address, or else from the last visit, so coming back from an order shows the same list.
  const [params] = useState(() => {
    if (urlParams.toString()) return new URLSearchParams(urlParams.toString());
    try { return new URLSearchParams(sessionStorage.getItem(SAVED_KEY) ?? ""); } catch { return new URLSearchParams(); }
  });
  const today = istToday();
  const [approval, setApproval] = useState(params.get("approval") ?? "");
  const [payment, setPayment] = useState(params.get("payment") ?? "");
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [period, setPeriodState] = useState<Period>(PERIODS.some(([p]) => p === params.get("period")) ? params.get("period") as Period : "all");
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const [page, setPage] = useState(Math.max(1, Number(params.get("page")) || 1));

  // Today / Yesterday / Last 7 days are worked out from today's date each visit; Custom keeps its own dates.
  const range = period === "custom" ? { from, to } : rangeFor(period, today);
  const setPeriod = (p: Period) => {
    setPeriodState(p);
    setPage(1);
    if (p === "custom" && !from && !to) { setFrom(today); setTo(today); }
  };

  useEffect(() => {
    const q = new URLSearchParams();
    if (approval) q.set("approval", approval);
    if (payment) q.set("payment", payment);
    if (search.trim()) q.set("q", search.trim());
    if (period !== "all") q.set("period", period);
    if (period === "custom" && from) q.set("from", from);
    if (period === "custom" && to) q.set("to", to);
    if (page > 1) q.set("page", String(page));
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    try { sessionStorage.setItem(SAVED_KEY, qs); } catch {}
  }, [approval, payment, search, period, from, to, page]);

  const { data, error, loading } = useApi<Data>("orders", {
    page,
    approval: approval || undefined,
    payment: payment || undefined,
    search: search.trim() || undefined,
    from: range.from ? `${range.from}T00:00:00+05:30` : undefined,
    to: range.to ? `${range.to}T23:59:59+05:30` : undefined,
  });
  const rows = data?.order_balances ?? [];
  const t = data?.totalsByStatus;
  const approvedTotal = t?.grandTotal.approved ?? 0;
  const approvedPaid = t?.amountPaid.approved ?? 0;
  const approvedRemaining = t?.amountRemaining.approved ?? 0;
  const waitingTotal = t?.grandTotal.pending ?? 0;
  const rejectedTotal = t?.grandTotal.rejected ?? 0;
  const grandTotalAll = (t?.grandTotal.pending ?? 0) + (t?.grandTotal.approved ?? 0) + (t?.grandTotal.rejected ?? 0);
  const paidTotalAll = (t?.amountPaid.pending ?? 0) + (t?.amountPaid.approved ?? 0) + (t?.amountPaid.rejected ?? 0);

  const changePage = (next: number) => setPage(next);
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  const setApprovalReset = resetPage(setApproval);
  const setPaymentReset = resetPage(setPayment);
  const setSearchReset = resetPage(setSearch);
  const setFromReset = (v: string) => { setFrom(v); setPeriodState("custom"); setPage(1); };
  const setToReset = (v: string) => { setTo(v); setPeriodState("custom"); setPage(1); };

  return (
    <>
      <PageHead title="Orders" subtitle="Search, filter and open any order to approve it or record payments." />
      <div className="filters">
        <label className="field grow">Search<input value={search} onChange={(e) => setSearchReset(e.target.value)} placeholder="Order no, invoice, customer" /></label>
        <label className="field">Approval
          <select value={approval} onChange={(e) => setApprovalReset(e.target.value)}>
            <option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
          </select>
        </label>
        <label className="field">Payment
          <select value={payment} onChange={(e) => setPaymentReset(e.target.value)}>
            <option value="">All</option><option value="pending">Unpaid</option><option value="partial">Partial</option><option value="paid">Paid</option>
          </select>
        </label>
        {period === "custom" && (
          <>
            <label className="field">From<input type="date" value={from} max={to || today} onChange={(e) => setFromReset(e.target.value)} /></label>
            <label className="field">To<input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setToReset(e.target.value)} /></label>
          </>
        )}
        <button className="secondary" onClick={() => { setApproval(""); setPayment(""); setSearch(""); setPeriodState("all"); setFrom(""); setTo(""); setPage(1); }}>Clear</button>
      </div>
      <div className="chips" style={{ marginBottom: 8 }}>
        {PERIODS.map(([p, label]) => <button key={p} className={period === p ? "on" : ""} onClick={() => setPeriod(p)}>{label}</button>)}
      </div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {[["", "All"], ["pending", "Waiting approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["cancelled", "Cancelled"]].map(([v, l]) => (
          <button key={v} className={approval === v ? "on" : ""} onClick={() => setApprovalReset(v)}>{l}</button>
        ))}
      </div>
      <div className="grid">
        <Stat loading={!data} icon="orders" label="Orders" value={data?.total ?? 0} />
        <Stat loading={!data} icon="trend" label="Approved order value" value={money(approvedTotal)} />
        <Stat loading={!data} icon="check" tone="warn" label="Waiting approval (not counted)" value={money(waitingTotal)} hint={rejectedTotal > 0 ? `Rejected ${money(rejectedTotal)} excluded` : undefined} />
        <Stat loading={!data} icon="wallet" tone="ok" label="Paid (approved)" value={money(approvedPaid)} />
        <Stat loading={!data} icon="alert" tone="danger" label="Remaining (approved)" value={money(approvedRemaining)} hint="Approved value - Paid" />
      </div>
      <State loading={loading} error={error} label="Loading orders" compact />
      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th>Order</th><th>Date</th><th>Customer</th><th>Salesperson</th><th>Approval</th><th>Payment</th><th className="num">Total</th><th className="num">Paid</th><th className="num">Remaining</th></tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.order_id}>
                <td><Link href={`/admin/orders/${o.order_id}`}>{o.order_number}</Link></td>
                <td>{dateTime(o.order_date)}</td>
                <td>{o.customer_name}</td>
                <td>{o.salesperson_name}</td>
                <td><Badge value={o.approval_status} /></td>
                <td><Badge value={o.computed_payment_status} /></td>
                <td className="num">{money(o.grand_total)}</td>
                <td className="num">{money(o.amount_paid)}</td>
                <td className="num">{money(o.amount_remaining)}</td>
              </tr>
            ))}
            {!data && !error && <SkeletonRows cols={9} />}
            {rows.length === 0 && !loading && <tr><td colSpan={9} className="muted">No orders found</td></tr>}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr><th colSpan={6}>Totals ({data?.total ?? 0} orders)</th><th className="num">{money(grandTotalAll)}</th><th className="num">{money(paidTotalAll)}</th><th className="num">{money(approvedRemaining)}</th></tr>
            </tfoot>
          )}
        </table>
      </div>
      <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={changePage} />
    </>
  );
}

export default function OrdersPage() {
  return <Suspense><Orders /></Suspense>;
}
