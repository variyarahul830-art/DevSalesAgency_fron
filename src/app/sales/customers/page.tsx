"use client";

import { useState } from "react";
import CustomerCard from "@/components/CustomerCard";
import CustomerForm, { CustomerRow } from "@/components/CustomerForm";
import { Icon } from "@/components/icons";
import { Sheet, useToast } from "@/components/sales";
import { useTracker } from "@/components/TrackerProvider";
import { useVisitActions } from "@/components/useVisitActions";
import { useApi } from "@/lib/api";
import { distanceMeters } from "@/lib/geo";
import { Loader } from "@/components/ui";

interface Customer extends CustomerRow {
  id: number;
  business_name: string;
  phone: string;
  whatsapp_phone: string | null;
  city: string | null;
  address_line1: string;
}
interface Data {
  customers: Customer[];
  visits: { id: number; customer_id: number; checked_out_at: string | null }[];
}

type Filter = "all" | "visited" | "notVisited";

export default function SalesCustomers() {
  const tracker = useTracker();
  const toast = useToast();
  const ymd = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { data, loading, reload } = useApi<Data>("customers", { from: `${ymd}T00:00:00+05:30` });
  const { markVisited } = useVisitActions({ onDone: toast.ok, onError: toast.fail, reload });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sheet, setSheet] = useState<"add" | Customer | null>(null);

  const visited = new Set(data?.visits.map((v) => v.customer_id));

  const rows = (data?.customers ?? [])
    .filter((c) => !search.trim() || `${c.business_name} ${c.phone} ${c.city ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((c) => (filter === "visited" ? visited.has(c.id) : filter === "notVisited" ? !visited.has(c.id) : true))
    .map((c) => ({ c, d: tracker.fix && c.latitude != null && c.longitude != null ? distanceMeters(tracker.fix.lat, tracker.fix.lng, Number(c.latitude), Number(c.longitude)) : NaN }))
    .sort((a, b) => (Number.isNaN(a.d) ? 1e12 : a.d) - (Number.isNaN(b.d) ? 1e12 : b.d));

  const chips: [Filter, string][] = [["all", `All (${data?.customers.length ?? 0})`], ["notVisited", "Not visited today"], ["visited", "Visited today"]];

  return (
    <>
      {toast.node}
      <div className="sa-search">
        <Icon name="search" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or town" aria-label="Search customers" />
      </div>
      <div className="sa-chips">
        {chips.map(([id, label]) => <button key={id} className={filter === id ? "on" : ""} onClick={() => setFilter(id)}>{label}</button>)}
      </div>
      {!tracker.fix && <div className="sa-hint">Start your day on Home to sort customers by distance.</div>}

      {rows.map(({ c, d }) => (
        <CustomerCard key={c.id} customer={c} distance={d} visitedToday={visited.has(c.id)} onMarkVisited={() => markVisited(c)} onEdit={() => setSheet(c)} />
      ))}
      {data && rows.length === 0 && (
        <div className="sa-empty">{data.customers.length === 0 ? "No customers yet. Tap + to add your first customer." : "No customers match."}</div>
      )}
      {loading && !data && <Loader label="Loading your customers" />}

      <button className="sa-fab" onClick={() => setSheet("add")} aria-label="Add customer"><Icon name="plus" /></button>

      <Sheet open={sheet !== null} title={sheet === "add" ? "New customer" : "Edit customer"} onClose={() => setSheet(null)}>
        {sheet !== null && (
          <CustomerForm customer={sheet === "add" ? undefined : sheet} onDone={() => { setSheet(null); toast.ok(sheet === "add" ? "Customer added" : "Customer saved"); reload(); }} />
        )}
      </Sheet>
    </>
  );
}
