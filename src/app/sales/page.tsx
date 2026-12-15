"use client";

import Link from "next/link";
import { useState } from "react";
import CustomerCard from "@/components/CustomerCard";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/sales";
import { useTracker } from "@/components/TrackerProvider";
import { useVisitActions } from "@/components/useVisitActions";
import { useApi } from "@/lib/api";
import { money } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { Loader } from "@/components/ui";

interface Data {
  today: { aggregate: { count: number; sum: { grand_total: number | null } } };
  pending: { aggregate: { count: number } };
  approvedToday: { aggregate: { count: number } };
  customers: { id: number; business_name: string; phone: string; whatsapp_phone: string | null; city: string | null; address_line1: string; latitude: number | null; longitude: number | null }[];
  visits: { id: number; customer_id: number; checked_out_at: string | null }[];
}

export default function SalesHome() {
  const tracker = useTracker();
  const toast = useToast();
  const ymd = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { data, reload } = useApi<Data>("sales/home", { from: `${ymd}T00:00:00+05:30` }, 30000);
  const { markVisited } = useVisitActions({ onDone: toast.ok, onError: toast.fail, reload });
  const [switching, setSwitching] = useState(false);

  // One tap flips between online (sharing location with the office) and offline.
  async function togglePresence() {
    setSwitching(true);
    try {
      if (tracker.tracking) await tracker.stop();
      else await tracker.start();
    } finally {
      setSwitching(false);
    }
  }

  const visitedIds = new Set(data?.visits.map((v) => v.customer_id));
  const nearby = (data?.customers ?? [])
    .map((c) => ({ c, d: tracker.fix && c.latitude != null && c.longitude != null ? distanceMeters(tracker.fix.lat, tracker.fix.lng, Number(c.latitude), Number(c.longitude)) : NaN }))
    .sort((a, b) => (Number.isNaN(a.d) ? 1e12 : a.d) - (Number.isNaN(b.d) ? 1e12 : b.d))
    .slice(0, 3);

  const online = tracker.tracking;

  return (
    <>
      {toast.node}

      <section className={`sa-presence ${online ? "online" : "offline"}`}>
        <div className="sa-presence-info">
          <div className="sa-presence-state"><span className="sa-presence-dot" />{online ? "You are online" : "You are offline"}</div>
          <div className="sa-presence-sub">
            {online
              ? tracker.fix ? `The office can see you. GPS accuracy about ${tracker.fix.accuracyM} m.` : "Finding your location..."
              : "Go online so the office can see where you are."}
          </div>
          {tracker.error && <div className="sa-presence-error">{tracker.error}</div>}
          {online && tracker.queued > 0 && <div className="sa-presence-sub">{tracker.queued} locations waiting for network</div>}
        </div>
        <button className={`sa-power ${online ? "stop" : "go"}`} onClick={togglePresence} disabled={switching}>
          <Icon name={online ? "stop" : "play"} />
          {switching ? "Please wait..." : online ? "Go offline" : "Go online"}
        </button>
        {online && <div className="sa-presence-note">Keep this app open and the screen on. A locked phone pauses tracking.</div>}
      </section>

      {!data && <Loader label="Loading your day" lines={2} />}

      <section className="sa-kpis">
        <div className="sa-kpi"><span>Orders today</span><strong>{data?.today.aggregate.count ?? "-"}</strong></div>
        <div className="sa-kpi"><span>Order value today</span><strong>{data ? money(data.today.aggregate.sum.grand_total) : "-"}</strong></div>
        <div className="sa-kpi ok"><span>Approved today</span><strong>{data?.approvedToday.aggregate.count ?? "-"}</strong></div>
      </section>

      <section className="sa-quick">
        <Link href="/sales/orders/new" className="sa-quick-item primary"><Icon name="plus" /><span>New order</span></Link>
        <Link href="/sales/customers" className="sa-quick-item"><Icon name="customers" /><span>My customers</span></Link>
        <Link href="/sales/orders" className="sa-quick-item"><Icon name="orders" /><span>My orders</span></Link>
        <Link href="/sales/orders?filter=pending" className="sa-quick-item"><Icon name="clock" /><span>Waiting approval{data && data.pending.aggregate.count > 0 ? ` (${data.pending.aggregate.count})` : ""}</span></Link>
      </section>

      <section className="sa-section">
        <div className="sa-section-head"><h2>{tracker.fix ? "Nearest customers" : "Your customers"}</h2><Link href="/sales/customers">See all</Link></div>
        {nearby.map(({ c, d }) => (
          <CustomerCard key={c.id} customer={c} distance={d} visitedToday={visitedIds.has(c.id)} onMarkVisited={() => markVisited(c)} />
        ))}
        {data && data.customers.length === 0 && <div className="sa-empty">No customers yet. Add your first one from the Customers screen.</div>}
        <p className="sa-hint">Marking a customer as visited records your location so the office can confirm you were at the shop.</p>
      </section>
    </>
  );
}
