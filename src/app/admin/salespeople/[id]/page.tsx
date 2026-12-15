"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ColumnChart, HBars, type Point } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Badge, Stat, State } from "@/components/ui";
import { useApi } from "@/lib/api";
import { addDays, daysBetween, eachDay, endOfDay, istToday, shortDate, startOfDay } from "@/lib/dates";
import { dateTime, money } from "@/lib/format";
import { checkInVerdict, colorFor, formatDistance, timeAgo } from "@/lib/geo";

interface OrderRow {
  order_id: number; order_number: string; order_date: string; approval_status: string; invoice_number: string | null;
  customer_id: number; customer_name: string; grand_total: number;
}
interface VisitRow {
  id: number; checked_in_at: string; checked_out_at: string | null; distance_from_customer_m: number | null; notes: string | null;
  customer_id: number; customer: { business_name: string };
}
interface Data {
  users_by_pk: {
    id: number; name: string; phone: string; email: string | null; is_active: boolean; created_at: string;
    last_location: { recorded_at: string; is_online: boolean; battery_percent: number | null } | null;
    assigned_customers: { id: number; business_name: string; city: string | null; phone: string; is_active: boolean }[];
  } | null;
  /** Totals, charts and top lists computed by the backend in SQL. */
  summary: {
    byStatus: Record<"approved" | "pending" | "rejected", { count: number; value: number }>;
    visits: { count: number; customers: number };
    sessions: { count: number; hours: number };
    firstDay: string | null;
    salesByDay: { day: string; value: number }[];
    visitsByDay: { day: string; value: number }[];
    topCustomers: { name: string; value: number; orders: number }[];
    topProducts: { name: string; unit: string; value: number; qty: number }[];
    perCustomer: Record<number, { orders: number; sales: number; visits: number; lastVisit: string | null }>;
    listLimit: number;
  };
  /** Newest orders/visits only (up to listLimit); "Show more" raises the limit. */
  orderPage: OrderRow[];
  visitPage: VisitRow[];
  salesperson_tracking_sessions: { id: number; started_at: string; ended_at: string | null; status: string }[];
}

// Money received is recorded against customers (the admin collects it), so payments are not part of a salesperson's record.
type Preset = "today" | "7" | "30" | "month" | "all" | "custom";
type Tab = "orders" | "visits" | "customers" | "sessions";
type StatusFilter = "all" | "approved" | "pending" | "rejected";

const PRESETS: [Preset, string][] = [["today", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["month", "This month"], ["all", "All time"]];
const ALL_TIME_FROM = "2000-01-01";

function rangeFor(preset: Preset, today: string): { from: string; to: string } {
  if (preset === "today") return { from: today, to: today };
  if (preset === "7") return { from: addDays(today, -6), to: today };
  if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  if (preset === "all") return { from: ALL_TIME_FROM, to: today };
  return { from: addDays(today, -29), to: today };
}

/** Daily columns for short ranges, monthly columns for long ones. */
function makeBuckets(from: string, to: string) {
  const days = eachDay(from, to);
  const monthly = days.length > 62;
  const keyOf = (day: string) => (monthly ? day.slice(0, 7) : day);
  const keys = [...new Set(days.map(keyOf))];
  const label = (k: string) => (monthly
    ? new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short", year: "2-digit" })
    : shortDate(k));
  return {
    monthly,
    series: (items: { day: string; value: number }[]): Point[] => {
      const sums = new Map<string, number>();
      for (const i of items) sums.set(keyOf(i.day), (sums.get(keyOf(i.day)) ?? 0) + i.value);
      return keys.map((k) => ({ label: label(k), value: sums.get(k) ?? 0 }));
    },
  };
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const count = (n: number) => String(n);

export default function SalespersonDetailPage() {
  const { id } = useParams<{ id: string }>();
  const today = istToday();
  const [preset, setPreset] = useState<Preset>("30");
  const [from, setFrom] = useState(rangeFor("30", today).from);
  const [to, setTo] = useState(today);
  const [customer, setCustomer] = useState("");
  const [tab, setTab] = useState<Tab>("orders");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [limit, setLimit] = useState(100);

  function choose(p: Preset) {
    setPreset(p);
    const r = rangeFor(p, today);
    setFrom(r.from);
    setTo(r.to);
  }

  const salespersonId = Number(id);
  const { data, error, loading } = useApi<Data>(`salespeople/${salespersonId}`, {
    from: startOfDay(from),
    to: endOfDay(to),
    customer: customer || undefined,
    status: status === "all" ? undefined : status,
    limit,
  }, 30000);

  const person = data?.users_by_pk ?? null;
  const sm = data?.summary;
  const visits = data?.visitPage ?? [];
  const sessions = data?.salesperson_tracking_sessions ?? [];
  const assigned = person?.assigned_customers ?? [];

  const zero = { count: 0, value: 0 };
  const approved = sm?.byStatus.approved ?? zero;
  const pending = sm?.byStatus.pending ?? zero;
  const rejected = sm?.byStatus.rejected ?? zero;
  const orderCount = approved.count + pending.count + rejected.count;
  const salesValue = approved.value;
  const pendingValue = pending.value;
  const visitCount = sm?.visits.count ?? 0;
  const visitedCount = sm?.visits.customers ?? 0;
  const decided = approved.count + rejected.count;
  const onlineHours = sm?.sessions.hours ?? 0;

  // For "All time" the charts start at the first record instead of the year 2000.
  const chartFrom = from === ALL_TIME_FROM ? sm?.firstDay ?? to : from;
  const buckets = makeBuckets(chartFrom, to);
  const per = buckets.monthly ? "per month" : "per day";
  const salesSeries = buckets.series(sm?.salesByDay ?? []);
  const visitSeries = buckets.series(sm?.visitsByDay ?? []);
  const topCustomers = sm?.topCustomers ?? [];
  const topProducts = sm?.topProducts ?? [];

  const state = !person ? "offline" : !person.is_active ? "disabled" : person.last_location?.is_online ? "online" : "offline";
  const shownOrders = data?.orderPage ?? [];
  const shownTotals = status === "all" ? { count: orderCount, value: approved.value + pending.value + rejected.value } : sm?.byStatus[status] ?? zero;
  const listLimit = sm?.listLimit ?? limit;

  // Per-customer summary for the Customers tab, using the same date range.
  const customerRows = assigned.filter((c) => !customer || String(c.id) === customer).map((c) => {
    const pc = sm?.perCustomer[c.id];
    return { c, orders: pc?.orders ?? 0, sales: pc?.sales ?? 0, visits: pc?.visits ?? 0, lastVisit: pc?.lastVisit ?? null };
  });

  const tabs: [Tab, string][] = [
    ["orders", `Orders (${orderCount})`], ["visits", `Visits (${visitCount})`],
    ["customers", `Customers (${customerRows.length})`], ["sessions", `Tracking sessions (${sessions.length})`],
  ];

  if (data && !person) {
    return <><p><Link href="/admin/salespeople">&larr; Salespeople</Link></p><div className="card empty">Salesperson not found.</div></>;
  }

  return (
    <>
      <p><Link href="/admin/salespeople">&larr; Salespeople</Link></p>

      <div className="card sp-detail-head">
        {person && (
          <>
            <span className="sp-avatar big" style={{ background: colorFor(person.id) }}>{initials(person.name)}<i className={`sp-dot ${state}`} /></span>
            <div className="sp-id">
              <h1 style={{ margin: 0 }}>{person.name} <span className={`sp-chip ${state}`}>{state}</span></h1>
              <div className="muted">{person.phone}{person.email && <> &middot; {person.email}</>} &middot; Joined {new Date(person.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</div>
              <div className="muted">
                {person.last_location
                  ? <>Last seen {timeAgo(person.last_location.recorded_at)}{person.last_location.battery_percent != null && <> &middot; battery {person.last_location.battery_percent}%</>}</>
                  : "Never tracked"}
                {" "}&middot; {assigned.length} assigned customers
              </div>
            </div>
            <div className="sp-detail-actions">
              <Link className="button" href={`/admin/tracking/${person.id}`}>Location history</Link>
              <Link className="button secondary" href="/admin/tracking">Live map</Link>
            </div>
          </>
        )}
        {!person && <div className="muted">Loading...</div>}
      </div>

      <div className="filters">
        <div className="chips">
          {PRESETS.map(([p, label]) => <button key={p} className={preset === p ? "on" : ""} onClick={() => choose(p)}>{label}</button>)}
        </div>
        <label className="field">From<input type="date" value={from === ALL_TIME_FROM ? "" : from} max={to} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setPreset("custom"); } }} /></label>
        <label className="field">To<input type="date" value={to} min={from === ALL_TIME_FROM ? undefined : from} max={today} onChange={(e) => { if (e.target.value) { setTo(e.target.value); setPreset("custom"); } }} /></label>
        <label className="field">Customer
          <select value={customer} onChange={(e) => setCustomer(e.target.value)}>
            <option value="">All customers</option>
            {assigned.map((c) => <option key={c.id} value={c.id}>{c.business_name}</option>)}
          </select>
        </label>
        <button type="button" className="icon-btn" aria-label="Reset filters" title="Reset filters" onClick={() => { choose("30"); setCustomer(""); setStatus("all"); }}><Icon name="refresh" /></button>
      </div>
      <p className="muted" style={{ margin: "-6px 0 12px" }}>
        {from === ALL_TIME_FROM ? "All time" : `${shortDate(from)} to ${shortDate(to)} (${daysBetween(from, to) + 1} days)`}
        {customer && <> &middot; only {assigned.find((c) => String(c.id) === customer)?.business_name}</>}
      </p>
      <State loading={loading && !data} error={error} label="Loading salesperson" />

      {data && (
        <>
          <div className="grid">
            <Stat bubble icon="orders" label="Orders placed" value={orderCount} hint={`${approved.count} approved, ${pending.count} pending, ${rejected.count} rejected`} />
            <Stat bubble icon="wallet" tone="ok" label="Approved sales" value={money(salesValue)} hint={`${approved.count} approved orders`} />
            <Stat bubble icon="cart" label="Average order value" value={money(approved.count ? salesValue / approved.count : 0)} hint="approved orders" />
            <Stat bubble icon="clock" tone={pending.count ? "warn" : undefined} label="Waiting for approval" value={money(pendingValue)} hint={`${pending.count} pending orders`} />
            <Stat bubble icon="customers" label="Customer visits" value={visitCount} hint={`${visitedCount} different customers`} />
            <Stat bubble icon="check" label="Customer coverage" value={assigned.length ? `${Math.round((visitedCount / assigned.length) * 100)}%` : "-"} hint={`${visitedCount} of ${assigned.length} assigned visited`} />
            <Stat bubble icon="percent" label="Approval rate" value={decided ? `${Math.round((approved.count / decided) * 100)}%` : "-"} hint={decided ? `${approved.count} of ${decided} decided orders` : "no decided orders"} />
            <Stat bubble icon="map" label="Online time" value={`${onlineHours.toFixed(1)} h`} hint={`${sm?.sessions.count ?? 0} tracking sessions`} />
          </div>
          <p className="muted" style={{ margin: "-4px 0 12px" }}>Payments are recorded against customers, not salespeople. See <Link href="/admin/payments">Payments</Link> or the customer&apos;s page.</p>

          <div className="cols">
            <div className="card"><h2>Approved sales {per}</h2><ColumnChart data={salesSeries} format={money} /></div>
            <div className="card"><h2>Customer visits {per}</h2><ColumnChart data={visitSeries} format={count} /></div>
            <div className="card">
              <h2>Top customers by sales</h2>
              {topCustomers.length ? <HBars rows={topCustomers.map((c) => ({ label: c.name, value: c.value, sub: `${c.orders} order${c.orders === 1 ? "" : "s"}` }))} format={money} /> : <div className="empty">No approved sales in this range</div>}
            </div>
            <div className="card">
              <h2>Top products sold</h2>
              {topProducts.length ? <HBars rows={topProducts.map((p) => ({ label: p.name, value: p.value, sub: `${p.qty} ${p.unit}` }))} format={money} /> : <div className="empty">No products sold in this range</div>}
            </div>
            <div className="card">
              <h2>Orders by status</h2>
              <HBars rows={[{ label: "Approved", value: approved.count, tone: "ok" }, { label: "Pending", value: pending.count, tone: "warn" }, { label: "Rejected", value: rejected.count, tone: "danger" }]} format={count} />
            </div>
          </div>

          <div className="filters" style={{ marginBottom: 8 }}>
            <div className="chips">
              {tabs.map(([t, label]) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{label}</button>)}
            </div>
            {tab === "orders" && (
              <div className="chips">
                {(["all", "approved", "pending", "rejected"] as StatusFilter[]).map((s) => <button key={s} className={status === s ? "on" : ""} onClick={() => { setStatus(s); setLimit(100); }}>{s === "all" ? "Any status" : s}</button>)}
              </div>
            )}
          </div>

          <div className="card table-wrap">
            {tab === "orders" && (
              <table>
                <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Status</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {shownOrders.map((o) => (
                    <tr key={o.order_id}>
                      <td><Link href={`/admin/orders/${o.order_id}`}>{o.invoice_number ?? o.order_number}</Link></td>
                      <td>{dateTime(o.order_date)}</td>
                      <td><Link href={`/admin/customers/${o.customer_id}`}>{o.customer_name}</Link></td>
                      <td><Badge value={o.approval_status} /></td>
                      <td className="num">{money(o.grand_total)}</td>
                    </tr>
                  ))}
                  {shownOrders.length === 0 && <tr><td colSpan={5} className="muted">No orders</td></tr>}
                  {shownOrders.length >= listLimit && shownTotals.count > shownOrders.length && (
                    <tr><td colSpan={5}><button type="button" className="secondary" onClick={() => setLimit(limit + 100)}>Show more ({shownOrders.length} of {shownTotals.count})</button></td></tr>
                  )}
                </tbody>
                {shownOrders.length > 0 && (
                  <tfoot><tr><th colSpan={4}>Total ({shownTotals.count} orders)</th><th className="num">{money(shownTotals.value)}</th></tr></tfoot>
                )}
              </table>
            )}

            {tab === "visits" && (
              <table>
                <thead><tr><th>Visited at</th><th>Customer</th><th className="num">Distance from shop</th><th>Result</th><th>Notes</th></tr></thead>
                <tbody>
                  {visits.map((v) => {
                    const verdict = checkInVerdict(v.distance_from_customer_m == null ? null : Number(v.distance_from_customer_m));
                    return (
                      <tr key={v.id}>
                        <td>{dateTime(v.checked_in_at)}</td>
                        <td><Link href={`/admin/customers/${v.customer_id}`}>{v.customer.business_name}</Link></td>
                        <td className="num">{v.distance_from_customer_m != null ? formatDistance(Number(v.distance_from_customer_m)) : "-"}</td>
                        <td><span className={`badge ${verdict.tone}`}>{verdict.label}</span></td>
                        <td>{v.notes ?? "-"}</td>
                      </tr>
                    );
                  })}
                  {visits.length === 0 && <tr><td colSpan={5} className="muted">No visits</td></tr>}
                  {visits.length >= listLimit && visitCount > visits.length && (
                    <tr><td colSpan={5}><button type="button" className="secondary" onClick={() => setLimit(limit + 100)}>Show more ({visits.length} of {visitCount})</button></td></tr>
                  )}
                </tbody>
              </table>
            )}

            {tab === "customers" && (
              <table>
                <thead><tr><th>Customer</th><th>Town</th><th>Phone</th><th className="num">Orders</th><th className="num">Sales</th><th className="num">Visits</th><th>Last visit</th></tr></thead>
                <tbody>
                  {customerRows.map(({ c, orders: n, sales, visits: v, lastVisit }) => (
                    <tr key={c.id} style={c.is_active ? undefined : { opacity: 0.5 }}>
                      <td><Link href={`/admin/customers/${c.id}`}>{c.business_name}</Link></td>
                      <td>{c.city ?? "-"}</td>
                      <td>{c.phone}</td>
                      <td className="num">{n}</td>
                      <td className="num">{money(sales)}</td>
                      <td className="num">{v}</td>
                      <td>{lastVisit ? dateTime(lastVisit) : <span className="muted">not in range</span>}</td>
                    </tr>
                  ))}
                  {customerRows.length === 0 && <tr><td colSpan={7} className="muted">No assigned customers</td></tr>}
                </tbody>
              </table>
            )}

            {tab === "sessions" && (
              <table>
                <thead><tr><th>Started</th><th>Ended</th><th className="num">Duration</th><th>Status</th></tr></thead>
                <tbody>
                  {sessions.map((s) => {
                    const hours = ((s.ended_at ? new Date(s.ended_at).getTime() : Date.now()) - new Date(s.started_at).getTime()) / 3_600_000;
                    return (
                      <tr key={s.id}>
                        <td>{dateTime(s.started_at)}</td>
                        <td>{s.ended_at ? dateTime(s.ended_at) : "-"}</td>
                        <td className="num">{hours.toFixed(1)} h</td>
                        <td><Badge value={s.status === "active" ? "approved" : "completed"} /></td>
                      </tr>
                    );
                  })}
                  {sessions.length === 0 && <tr><td colSpan={4} className="muted">No tracking sessions</td></tr>}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}
