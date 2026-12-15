"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Icon } from "@/components/icons";
import { useApi } from "@/lib/api";
import { addDays, istDay, istToday } from "@/lib/dates";
import { dateTime, money } from "@/lib/format";
import { Loader } from "@/components/ui";

interface Row {
  id: number; order_number: string; order_date: string; approval_status: string; grand_total: number;
  customer: { business_name: string };
}

type Status = "all" | "pending" | "approved" | "rejected";
type Period = "all" | "today" | "7d" | "30d";

const STATUS: Record<string, { label: string; tone: "ok" | "warn" | "danger" }> = {
  pending: { label: "Waiting", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
};

function Orders() {
  const params = useSearchParams();
  const initial = (["pending", "approved", "rejected"].includes(params.get("filter") ?? "") ? params.get("filter") : "all") as Status;
  const [status, setStatus] = useState<Status>(initial);
  const [period, setPeriod] = useState<Period>("all");
  const [search, setSearch] = useState("");
  const { data, loading } = useApi<{ orders: Row[] }>("orders", undefined, 30000);

  const today = istToday();
  const since = period === "today" ? today : period === "7d" ? addDays(today, -6) : period === "30d" ? addDays(today, -29) : null;
  const text = search.trim().toLowerCase();

  const all = data?.orders ?? [];
  // Counts on the status chips follow the period and search, so they match what you will see.
  const inScope = all.filter((o) => (!since || istDay(o.order_date) >= since) && (!text || `${o.customer.business_name} ${o.order_number}`.toLowerCase().includes(text)));
  const rows = inScope.filter((o) => status === "all" || o.approval_status === status);
  const count = (s: Status) => inScope.filter((o) => s === "all" || o.approval_status === s).length;
  const total = rows.reduce((t, o) => t + Number(o.grand_total), 0);

  const statuses: [Status, string][] = [["all", "All"], ["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"]];
  const periods: [Period, string][] = [["all", "Any time"], ["today", "Today"], ["7d", "7 days"], ["30d", "30 days"]];

  return (
    <>
      <div className="sa-search">
        <Icon name="search" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer or order no." aria-label="Search orders" />
      </div>
      <div className="sa-chips">
        {statuses.map(([id, label]) => <button key={id} className={status === id ? "on" : ""} onClick={() => setStatus(id)}>{label} ({count(id)})</button>)}
      </div>
      <div className="sa-chips light">
        {periods.map(([id, label]) => <button key={id} className={period === id ? "on" : ""} onClick={() => setPeriod(id)}>{label}</button>)}
      </div>
      {rows.length > 0 && <div className="sa-summary">{rows.length} order{rows.length > 1 ? "s" : ""} &middot; {money(total)}</div>}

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
      {data && rows.length === 0 && <div className="sa-empty">No orders match.</div>}
      {loading && !data && <Loader label="Loading your orders" />}

      <Link href="/sales/orders/new" className="sa-fab" aria-label="New order"><Icon name="plus" /></Link>
    </>
  );
}

export default function SalesOrders() {
  return <Suspense><Orders /></Suspense>;
}
