"use client";

import Link from "next/link";
import { useState } from "react";
import { ColumnChart, HBars } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Badge, Empty, PageHead, Skeleton, Stat, State } from "@/components/ui";
import { useApi } from "@/lib/api";
import { addDays, daysBetween, eachDay, endOfDay, istToday, shortDate, startOfDay } from "@/lib/dates";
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
  summary: Summary;
  prevSales: { aggregate: { sum: { grand_total: number | null } } };
  created: { aggregate: { count: number } };
  rejected: { aggregate: { count: number } };
  toApprove: { aggregate: { count: number; sum: { grand_total: number | null } } };
  prevPays: { aggregate: { sum: { amount: number | null } } };
  recent: { order_id: number; order_number: string; order_date: string; customer_name: string; salesperson_name: string; approval_status: string; computed_payment_status: string | null; grand_total: number; amount_remaining: number }[];
  recentPays: { payment_id: number; payment_date: string; amount: number; payment_method: string; order_id: number; order_number: string; customer_name: string }[];
  lowStockAgg: { aggregate: { count: number } };
  lowStock: { product_id: number; sku: string; product_name: string; unit: string; stock_quantity: number; low_stock_threshold: number }[];
  live: { salesperson_id: number; salesperson_name: string; recorded_at: string; is_online: boolean; battery_percent: number | null }[];
  people: { aggregate: { count: number } };
  newCust: { aggregate: { count: number } };
}

/** Totals, groupings and top lists, all computed by the backend in SQL. */
interface Group { label: string; value: number; count: number }
interface Summary {
  sales: { total: number; count: number };
  collected: { total: number; count: number };
  dues: { outstanding: number; overdue: number; debtors: number; aging: { d0_30: number; d31_60: number; d61_90: number; d90_plus: number } };
  salesByDay: { day: string; total: number }[];
  bySalesperson: Group[];
  byCustomer: Group[];
  byProduct: { label: string; value: number; quantity: number }[];
  byMethod: { method: string; value: number; count: number }[];
  topDebtors: Group[];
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
  const s = data?.summary;
  const salesTotal = s?.sales.total ?? 0;
  const salesPrev = Number(data?.prevSales.aggregate.sum.grand_total ?? 0);
  const orderCount = s?.sales.count ?? 0;
  const collected = s?.collected.total ?? 0;
  const collectedPrev = Number(data?.prevPays.aggregate.sum.amount ?? 0);
  const outstanding = s?.dues.outstanding ?? 0;
  const overdue = s?.dues.overdue ?? 0;
  const debtors = s?.dues.debtors ?? 0;
  const onlineCount = data?.live.filter((l) => l.is_online).length ?? 0;

  const perDay = new Map((s?.salesByDay ?? []).map((d) => [d.day, d.total]));
  const dayData = eachDay(from, to).map((d) => ({ label: shortDate(d), value: perDay.get(d) ?? 0 }));

  const bySales = s?.bySalesperson ?? [];
  const byCustomer = s?.byCustomer ?? [];
  const byProduct = s?.byProduct ?? [];
  const byMethod = (s?.byMethod ?? []).map((m) => ({ label: m.method.replace("_", " "), value: m.value, count: m.count }));
  const debtorRows = s?.topDebtors ?? [];
  const aging = s
    ? [
        { label: "0 - 30 days", value: s.dues.aging.d0_30 },
        { label: "31 - 60 days", value: s.dues.aging.d31_60, tone: "warn" as const },
        { label: "61 - 90 days", value: s.dues.aging.d61_90, tone: "danger" as const },
        { label: "Over 90 days", value: s.dues.aging.d90_plus, tone: "danger" as const },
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
            <Stat icon="wallet" tone="ok" label="Collected" value={money(collected)} delta={pct(collected, collectedPrev)} hint={`${s?.collected.count ?? 0} payments from customers`} />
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
              {byProduct.length ? <HBars rows={byProduct.slice(0, 6).map((r) => ({ label: r.label, value: r.value, sub: `${r.quantity} sold` }))} format={money} /> : <Empty>No items sold</Empty>}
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
