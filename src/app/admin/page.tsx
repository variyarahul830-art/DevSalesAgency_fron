"use client";

import Link from "next/link";
import { useState } from "react";
import { ColumnChart, HBars } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Badge, Empty, PageHead, Skeleton, Stat, State } from "@/components/ui";
import { useApi } from "@/lib/api";
import { addDays, daysBetween, eachDay, endOfDay, istDay, istToday, shortDate, startOfDay } from "@/lib/dates";
import { dateTime, money } from "@/lib/format";
import { timeAgo } from "@/lib/geo";

type Preset = "today" | "7d" | "30d" | "month" | "custom";
const PRESETS: { id: Preset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom" },
];

interface Data {
  expenseTotal: number;
  salespeople: { id: number; name: string }[];
  sales: { approved_at: string; grand_total: number; salesperson_id: number; customer_id: number; salesperson: { name: string }; customer: { business_name: string } }[];
  prevSales: { aggregate: { sum: { grand_total: number | null } } };
  created: { aggregate: { count: number } };
  rejected: { aggregate: { count: number } };
  toApprove: { aggregate: { count: number; sum: { grand_total: number | null } } };
  pays: { amount: number; payment_method: string; payment_date: string }[];
  prevPays: { aggregate: { sum: { amount: number | null } } };
  items: { product_name: string; quantity: number; taxable_amount: number }[];
  dues: { customer_id: number; customer_name: string; amount_remaining: number; days_outstanding: number }[];
  recent: { order_id: number; order_number: string; order_date: string; customer_name: string; salesperson_name: string; approval_status: string; computed_payment_status: string | null; grand_total: number; amount_remaining: number }[];
  recentPays: { payment_id: number; payment_date: string; amount: number; payment_method: string; order_id: number; order_number: string; customer_name: string }[];
  lowStockAgg: { aggregate: { count: number } };
  lowStock: { product_id: number; sku: string; product_name: string; unit: string; stock_quantity: number; low_stock_threshold: number }[];
  live: { salesperson_id: number; salesperson_name: string; recorded_at: string; is_online: boolean; battery_percent: number | null }[];
  people: { aggregate: { count: number } };
  newCust: { aggregate: { count: number } };
}

const sum = <T,>(rows: T[], pick: (r: T) => number) => rows.reduce((t, r) => t + Number(pick(r) || 0), 0);

/** Adds up `value` per key and returns the groups largest first. */
function group<T>(rows: T[], key: (r: T) => string, value: (r: T) => number, extra?: (r: T) => number) {
  const map = new Map<string, { value: number; count: number; extra: number }>();
  for (const r of rows) {
    const g = map.get(key(r)) ?? { value: 0, count: 0, extra: 0 };
    g.value += Number(value(r) || 0);
    g.count += 1;
    g.extra += extra ? Number(extra(r) || 0) : 0;
    map.set(key(r), g);
  }
  return [...map.entries()].map(([label, g]) => ({ label, ...g })).sort((a, b) => b.value - a.value);
}

const pct = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

export default function DashboardPage() {
  const today = istToday();
  const [preset, setPreset] = useState<Preset>("30d");
  const [customFrom, setCustomFrom] = useState(addDays(today, -13));
  const [customTo, setCustomTo] = useState(today);
  const [salesperson, setSalesperson] = useState("");

  let from = today;
  let to = today;
  if (preset === "7d") from = addDays(today, -6);
  if (preset === "30d") from = addDays(today, -29);
  if (preset === "month") from = `${today.slice(0, 8)}01`;
  if (preset === "custom") {
    from = customFrom <= customTo ? customFrom : customTo;
    to = customFrom <= customTo ? customTo : customFrom;
  }
  const length = daysBetween(from, to) + 1;
  const pFrom = addDays(from, -length);
  const pTo = addDays(from, -1);

  const { data, error, loading, reload } = useApi<Data>("dashboard", {
    from: startOfDay(from),
    to: endOfDay(to),
    pFrom: startOfDay(pFrom),
    pTo: endOfDay(pTo),
    salesperson: salesperson || undefined,
  }, 30000);

  const periodLabel = from === to ? shortDate(from) : `${shortDate(from)} - ${shortDate(to)}`;

  // ----- numbers -----
  const salesTotal = data ? sum(data.sales, (s) => s.grand_total) : 0;
  const salesPrev = Number(data?.prevSales.aggregate.sum.grand_total ?? 0);
  const orderCount = data?.sales.length ?? 0;
  const collected = data ? sum(data.pays, (p) => p.amount) : 0;
  const collectedPrev = Number(data?.prevPays.aggregate.sum.amount ?? 0);
  const outstanding = data ? sum(data.dues, (d) => d.amount_remaining) : 0;
  const overdue = data ? sum(data.dues.filter((d) => d.days_outstanding > 30), (d) => d.amount_remaining) : 0;
  const debtors = new Set(data?.dues.map((d) => d.customer_id)).size;
  const onlineCount = data?.live.filter((l) => l.is_online).length ?? 0;

  const days = eachDay(from, to);
  const perDay = new Map<string, number>();
  data?.sales.forEach((s) => perDay.set(istDay(s.approved_at), (perDay.get(istDay(s.approved_at)) ?? 0) + Number(s.grand_total)));
  const dayData = days.map((d) => ({ label: shortDate(d), value: perDay.get(d) ?? 0 }));

  const bySales = data ? group(data.sales, (s) => s.salesperson.name, (s) => s.grand_total) : [];
  const byCustomer = data ? group(data.sales, (s) => s.customer.business_name, (s) => s.grand_total) : [];
  const byProduct = data ? group(data.items, (i) => i.product_name, (i) => i.taxable_amount, (i) => i.quantity) : [];
  const byMethod = data ? group(data.pays, (p) => p.payment_method.replace("_", " "), (p) => p.amount) : [];
  const debtorRows = data ? group(data.dues, (d) => d.customer_name, (d) => d.amount_remaining).slice(0, 6) : [];
  const aging = data
    ? [
        { label: "0 - 30 days", value: sum(data.dues.filter((d) => d.days_outstanding <= 30), (d) => d.amount_remaining) },
        { label: "31 - 60 days", value: sum(data.dues.filter((d) => d.days_outstanding > 30 && d.days_outstanding <= 60), (d) => d.amount_remaining), tone: "warn" as const },
        { label: "61 - 90 days", value: sum(data.dues.filter((d) => d.days_outstanding > 60 && d.days_outstanding <= 90), (d) => d.amount_remaining), tone: "danger" as const },
        { label: "Over 90 days", value: sum(data.dues.filter((d) => d.days_outstanding > 90), (d) => d.amount_remaining), tone: "danger" as const },
      ]
    : [];

  return (
    <>
      <PageHead title="Dashboard" subtitle={<>Showing <strong>{periodLabel}</strong>{salesperson && data ? <> for {data.salespeople.find((s) => String(s.id) === salesperson)?.name} (payments and dues always cover all customers)</> : " for the whole team"}. Updates every 30 seconds.</>} />

      <div className="filters">
        <div className="chips" role="group" aria-label="Period">
          {PRESETS.map((p) => <button key={p.id} className={preset === p.id ? "on" : ""} onClick={() => setPreset(p.id)}>{p.label}</button>)}
        </div>
        {preset === "custom" && (
          <>
            <label className="field">From<input type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} /></label>
            <label className="field">To<input type="date" value={customTo} max={today} onChange={(e) => setCustomTo(e.target.value)} /></label>
          </>
        )}
        <label className="field">Salesperson (sales and orders)
          <select value={salesperson} onChange={(e) => setSalesperson(e.target.value)}>
            <option value="">Whole team</option>
            {data?.salespeople.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <button type="button" className="icon-btn" aria-label="Refresh" title="Refresh" onClick={reload}><Icon name="refresh" /></button>
      </div>

      {error && <State loading={false} error={error} />}
      {!data && !error && (
        <div className="grid">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} />)}</div>
      )}

      {data && (
        <>
          <div className="grid">
            <Stat icon="trend" label="Sales" value={money(salesTotal)} delta={pct(salesTotal, salesPrev)} hint={`${orderCount} approved orders`} />
            <Stat icon="cart" label="Avg order value" value={money(orderCount ? salesTotal / orderCount : 0)} hint={`${data.created.aggregate.count} created, ${data.rejected.aggregate.count} rejected`} />
            <Stat icon="wallet" tone="ok" label="Collected" value={money(collected)} delta={pct(collected, collectedPrev)} hint={`${data.pays.length} payments from customers`} />
            <Stat icon="wallet" label="Total Expenses" value={money(data.expenseTotal)} hint="Business expenses in period" href={`/admin/expenses?from=${from}&to=${to}`} />
            <Stat icon="percent" label="Collection rate" value={salesTotal > 0 && !salesperson ? `${Math.round((collected / salesTotal) * 100)}%` : "-"} hint={salesperson ? "shown for the whole team only" : "collected / sales in period"} />
            <Stat icon="alert" tone="danger" label="Total outstanding" value={money(outstanding)} hint={`${debtors} customers owe money`} href="/admin/customers" />
            <Stat icon="clock" tone="danger" label="Overdue (over 30 days)" value={money(overdue)} hint="from customers, needs follow-up" />
            <Stat icon="check" tone="warn" label="Awaiting approval" value={data.toApprove.aggregate.count} hint={money(data.toApprove.aggregate.sum.grand_total)} href="/admin/orders?approval=pending" />
            <Stat icon="box" tone={data.lowStockAgg.aggregate.count ? "warn" : undefined} label="Low stock products" value={data.lowStockAgg.aggregate.count} href="/admin/products" />
            <Stat icon="people" label="Salespeople online" value={`${onlineCount} / ${data.people.aggregate.count}`} href="/admin/tracking" hint="reported in last 3 min" />
            <Stat icon="customers" label="New customers" value={data.newCust.aggregate.count} href="/admin/customers" />
          </div>

          <div className="cols">
            <div className="card">
              <div className="card-title"><h2>Sales by day</h2><span className="muted">{money(salesTotal)}</span></div>
              {orderCount ? <ColumnChart data={dayData} format={money} /> : <Empty>No approved orders in this period</Empty>}
            </div>
            <div className="card">
              <div className="card-title"><h2>Sales by salesperson</h2></div>
              {bySales.length ? <HBars rows={bySales.slice(0, 8).map((r) => ({ label: r.label, value: r.value, sub: `${r.count} orders` }))} format={money} /> : <Empty>No sales</Empty>}
            </div>
          </div>

          <div className="cols">
            <div className="card">
              <div className="card-title"><h2>Top products</h2></div>
              {byProduct.length ? <HBars rows={byProduct.slice(0, 6).map((r) => ({ label: r.label, value: r.value, sub: `${r.extra} sold` }))} format={money} /> : <Empty>No items sold</Empty>}
            </div>
            <div className="card">
              <div className="card-title"><h2>Top customers</h2></div>
              {byCustomer.length ? <HBars rows={byCustomer.slice(0, 6).map((r) => ({ label: r.label, value: r.value, sub: `${r.count} orders` }))} format={money} /> : <Empty>No sales</Empty>}
            </div>
            <div className="card">
              <div className="card-title"><h2>Payments by method</h2></div>
              {byMethod.length ? <HBars rows={byMethod.map((r) => ({ label: r.label, value: r.value, sub: `${r.count}`, tone: "ok" as const }))} format={money} /> : <Empty>No payments</Empty>}
            </div>
          </div>

          <div className="cols">
            <div className="card">
              <div className="card-title"><h2>Money to collect (by age)</h2><Link href="/admin/customers">All customers</Link></div>
              {outstanding > 0 ? <HBars rows={aging} format={money} /> : <Empty>Nothing outstanding</Empty>}
            </div>
            <div className="card">
              <div className="card-title"><h2>Customers who owe the most</h2><Link href="/admin/customers">Add payment</Link></div>
              {debtorRows.length ? (
                <HBars rows={debtorRows.map((r) => ({ label: r.label, value: r.value, sub: `${r.count} orders`, tone: "danger" as const }))} format={money} />
              ) : <Empty>No dues</Empty>}
            </div>
          </div>

          <div className="cols">
            <div className="card">
              <div className="card-title"><h2>Recent orders</h2><Link href="/admin/orders">View all</Link></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th className="num">Total</th><th className="num">Due</th></tr></thead>
                  <tbody>
                    {data.recent.map((o) => (
                      <tr key={o.order_id}>
                        <td><Link href={`/admin/orders/${o.order_id}`}>{o.order_number}</Link><div className="muted">{dateTime(o.order_date)}</div></td>
                        <td>{o.customer_name}<div className="muted">{o.salesperson_name}</div></td>
                        <td><Badge value={o.approval_status} /> <Badge value={o.computed_payment_status} /></td>
                        <td className="num">{money(o.grand_total)}</td>
                        <td className="num">{money(o.amount_remaining)}</td>
                      </tr>
                    ))}
                    {data.recent.length === 0 && <tr><td colSpan={5} className="muted">No orders</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <div className="card-title"><h2>Recent payments</h2><Link href="/admin/payments">View all</Link></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>When</th><th>Customer</th><th>Method</th><th className="num">Amount</th></tr></thead>
                  <tbody>
                    {data.recentPays.map((p) => (
                      <tr key={p.payment_id}>
                        <td>{dateTime(p.payment_date)}</td>
                        <td>{p.customer_name}<div className="muted"><Link href={`/admin/orders/${p.order_id}`}>{p.order_number}</Link></div></td>
                        <td>{p.payment_method.replace("_", " ")}</td>
                        <td className="num">{money(p.amount)}</td>
                      </tr>
                    ))}
                    {data.recentPays.length === 0 && <tr><td colSpan={4} className="muted">No payments in this period</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="cols">
            <div className="card">
              <div className="card-title"><h2>Low stock</h2><Link href="/admin/products">Products &amp; stock</Link></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Product</th><th className="num">In stock</th><th className="num">Alert at</th></tr></thead>
                  <tbody>
                    {data.lowStock.map((p) => (
                      <tr key={p.product_id}>
                        <td>{p.product_name}<div className="muted">{p.sku}</div></td>
                        <td className="num" style={{ color: "var(--danger)", fontWeight: 700 }}>{p.stock_quantity} {p.unit}</td>
                        <td className="num">{p.low_stock_threshold}</td>
                      </tr>
                    ))}
                    {data.lowStock.length === 0 && <tr><td colSpan={3} className="muted">All products have enough stock</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <div className="card-title"><h2>Team right now</h2><Link href="/admin/tracking">Live map</Link></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Salesperson</th><th>Status</th><th>Last seen</th></tr></thead>
                  <tbody>
                    {data.live.map((l) => (
                      <tr key={l.salesperson_id}>
                        <td><Link href={`/admin/tracking/${l.salesperson_id}`}>{l.salesperson_name}</Link></td>
                        <td><span className={`live-dot${l.is_online ? "" : " off"}`} />{l.is_online ? "online" : "offline"}{l.battery_percent != null ? ` (${l.battery_percent}%)` : ""}</td>
                        <td className="muted">{timeAgo(l.recorded_at)}</td>
                      </tr>
                    ))}
                    {data.live.length === 0 && <tr><td colSpan={3} className="muted">No location reported yet</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          {loading && <p className="muted">Refreshing...</p>}
        </>
      )}
    </>
  );
}
