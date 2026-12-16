"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { useApi } from "@/lib/api";
import { addDays, istToday, startOfDay } from "@/lib/dates";
import { dateTime, money } from "@/lib/format";
import { Loader } from "@/components/ui";

interface Data {
  orders: Row[];
  hasMore: boolean;
  byStatus: Record<Status, { count: number; value: number }>;
}
interface Row {
  id: number; order_number: string; order_date: string; approval_status: string; grand_total: number;
  customer: { business_name: string };
}

type Status = "all" | "pending" | "approved" | "rejected" | "cancelled";
type Period = "all" | "today" | "7d" | "30d";

const STATUS: Record<string, { label: string; tone: "ok" | "warn" | "danger" }> = {
  pending: { label: "Waiting", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

const SAVED_KEY = "salesOrdersFilters";

function Orders() {
  const urlParams = useSearchParams();
  // Filters come from the address, or else from the last visit (bottom tab, back link), so the list looks the same when you come back.
  const [params] = useState(() => {
    if (urlParams.toString()) return new URLSearchParams(urlParams.toString());
    try { return new URLSearchParams(sessionStorage.getItem(SAVED_KEY) ?? ""); } catch { return new URLSearchParams(); }
  });
  const initial = (["pending", "approved", "rejected", "cancelled"].includes(params.get("filter") ?? "") ? params.get("filter") : "all") as Status;
  const [status, setStatus] = useState<Status>(initial);
  const initialPeriod = (["all", "today", "7d", "30d"].includes(params.get("period") ?? "") ? params.get("period") : "today") as Period;
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [limit, setLimit] = useState(50);
  // Wait until typing pauses before asking the server, instead of one request per key press.
  const [query, setQuery] = useState(search.trim());
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  // Keep the filters in the address, so coming back from an order shows the same list.
  useEffect(() => {
    const q = new URLSearchParams();
    if (status !== "all") q.set("filter", status);
    q.set("period", period);
    if (query) q.set("q", query);
    window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
    try { sessionStorage.setItem(SAVED_KEY, q.toString()); } catch {}
  }, [status, period, query]);

  const today = istToday();
  const since = period === "today" ? today : period === "7d" ? addDays(today, -6) : period === "30d" ? addDays(today, -29) : null;
  // Search, period and status are applied by the server; it returns one page of rows plus counts and totals.
  const { data, loading } = useApi<Data>("orders", {
    view: "list",
    search: query || undefined,
    from: since ? startOfDay(since) : undefined,
    status: status === "all" ? undefined : status,
    limit,
  }, 30000);

  const rows = data?.orders ?? [];
  // Counts on the status chips follow the period and search, so they match what you will see.
  const count = (s: Status) => data?.byStatus[s].count ?? 0;
  const total = data?.byStatus[status].value ?? 0;
  const matching = data?.byStatus[status].count ?? 0;

  const statuses: [Status, string][] = [["all", "All"], ["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"], ["cancelled", "Cancelled"]];
  const periods: [Period, string][] = [["all", "Any time"], ["today", "Today"], ["7d", "7 days"], ["30d", "30 days"]];

  return (
    <>
      <div className="sa-search">
        <Icon name="search" />
        <input value={search} onChange={(e) => { setSearch(e.target.value); setLimit(50); }} placeholder="Search customer or order no." aria-label="Search orders" />
      </div>
      <div className="sa-chips">
        {statuses.map(([id, label]) => <button key={id} className={status === id ? "on" : ""} onClick={() => { setStatus(id); setLimit(50); }}>{label} ({count(id)})</button>)}
      </div>
      <div className="sa-chips light">
        {periods.map(([id, label]) => <button key={id} className={period === id ? "on" : ""} onClick={() => { setPeriod(id); setLimit(50); }}>{label}</button>)}
      </div>
      {matching > 0 && <div className="sa-summary">{matching} order{matching > 1 ? "s" : ""} &middot; {money(total)}</div>}

      {rows.map((o) => {
        const s = STATUS[o.approval_status] ?? { label: o.approval_status, tone: "warn" as const };
        return (
          <Link key={o.id} href={`/sales/orders/${o.id}`} className="sa-card compact sa-link-row">
            <div className="sa-grow">
              <div className="sa-title">{o.customer.business_name}</div>
              <div className="sa-sub sa-oneline">{o.order_number} &middot; {dateTime(o.order_date)}</div>
            </div>
            <div className="sa-right">
              <strong>{money(o.grand_total)}</strong>
              <span className={`sa-tag ${s.tone}`}>{s.label}</span>
            </div>
            <Icon name="chevron" />
          </Link>
        );
      })}
      {data?.hasMore && (
        <button type="button" className="secondary" style={{ width: "100%", margin: "8px 0" }} onClick={() => setLimit(limit + 50)}>
          Show more ({rows.length} of {matching})
        </button>
      )}
      {data && rows.length === 0 && <div className="sa-empty">No orders match.</div>}
      {loading && !data && <Loader label="Loading your orders" />}

      <Link href="/sales/orders/new" className="sa-fab" aria-label="New order"><Icon name="plus" /></Link>
    </>
  );
}

export default function SalesOrders() {
  return <Suspense><Orders /></Suspense>;
}
