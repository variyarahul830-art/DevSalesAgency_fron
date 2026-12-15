"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Stat, State } from "@/components/ui";
import { useApi } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { checkInVerdict, colorFor, formatDistance, routeLength } from "@/lib/geo";
import type { PinPoint, RoutePoint } from "@/components/MapView";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });

const COLOR_SHOP = "#22c55e";
const COLOR_VISITED = "#2563eb";
const COLOR_ONLINE = "#16a34a";
const COLOR_OFFLINE = "#dc2626";
const COLOR_FAR_CHECKIN = "#f97316";

function Dot({ color, label }: { color: string; label: string }) {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginRight: 16 }}><span style={{ width: 12, height: 12, borderRadius: 6, background: color, border: "2px solid #fff", boxShadow: "0 0 0 1px #9ca3af" }} />{label}</span>;
}

interface Data {
  users_by_pk: { name: string; phone: string; is_active: boolean } | null;
  salesperson_locations: { latitude: number; longitude: number; accuracy_meters: number | null; battery_percent: number | null; recorded_at: string }[];
  visits: { id: number; customer_id: number; checked_in_at: string; checked_out_at: string | null; latitude: number | null; longitude: number | null; distance_from_customer_m: number | null; notes: string | null; customer: { business_name: string; latitude: number | null; longitude: number | null } }[];
  salesperson_tracking_sessions: { id: number; started_at: string; ended_at: string | null; status: string }[];
  orders: { id: number; order_number: string; grand_total: number; approval_status: string; customer: { business_name: string } }[];
  salesperson_last_location: { is_online: boolean; latitude: number; longitude: number; accuracy_meters: number | null; recorded_at: string }[];
  customers: { id: number; business_name: string; latitude: number | null; longitude: number | null }[];
}

// Matches LOCATION_RETENTION_DAYS in project_backend/src/lib/retention.ts; older data has been deleted.
const HISTORY_DAYS = 15;
const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const nextDay = (ymd: string) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
const previousDay = (ymd: string) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
const oldestDay = (ymd: string) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() - HISTORY_DAYS * 86400000).toISOString().slice(0, 10);

export default function SalespersonHistoryPage() {
  const { id } = useParams<{ id: string }>();
  const [day, setDay] = useState(istToday());
  const isToday = day === istToday();
  const minDay = oldestDay(istToday());

  const { data, error, loading } = useApi<Data>(
    `tracking/${id}`,
    { from: `${day}T00:00:00+05:30`, to: `${nextDay(day)}T00:00:00+05:30` },
    isToday ? 10000 : undefined,
  );

  // Weak GPS fixes (over 100 m off) are left out so they do not zigzag the route.
  const good = (data?.salesperson_locations ?? []).filter((p) => p.accuracy_meters == null || p.accuracy_meters <= 100);
  const route: RoutePoint[] = good.map((p) => ({ lat: p.latitude, lng: p.longitude, time: p.recorded_at }));
  // For each visit: the shop's saved location, where the salesperson checked in, and a dashed line between them.
  const visits = data?.visits ?? [];
  const verdictOf = (v: Data["visits"][number]) => checkInVerdict(v.distance_from_customer_m == null ? null : Number(v.distance_from_customer_m));
  const hasShop = (v: Data["visits"][number]) => v.customer.latitude != null && v.customer.longitude != null;
  const hasCheckIn = (v: Data["visits"][number]) => v.latitude != null && v.longitude != null;
  const pins: PinPoint[] = [];
  // Every customer of this salesperson is a blue circle; the ones visited that day are purple.
  const visitedIds = new Set(visits.map((v) => v.customer_id));
  const shops = new Map<number, { name: string; lat: number; lng: number }>();
  for (const c of data?.customers ?? []) {
    if (c.latitude != null && c.longitude != null) shops.set(c.id, { name: c.business_name, lat: Number(c.latitude), lng: Number(c.longitude) });
  }
  for (const v of visits) {
    if (hasShop(v)) shops.set(v.customer_id, { name: v.customer.business_name, lat: Number(v.customer.latitude), lng: Number(v.customer.longitude) });
  }
  for (const [cid, s] of shops) {
    const visited = visitedIds.has(cid);
    pins.push({ lat: s.lat, lng: s.lng, label: s.name, detail: visited ? "Visited on this day" : "Customer location, not visited", color: visited ? COLOR_VISITED : COLOR_SHOP });
  }
  // A check-in far from the shop is also drawn (orange, so it is not confused with the red offline circle), joined to the shop by a dashed line.
  const farVisits = visits.filter((v) => verdictOf(v).tone === "rejected" && hasCheckIn(v));
  for (const v of farVisits) {
    pins.push({ lat: Number(v.latitude), lng: Number(v.longitude), label: `Visit at ${v.customer.business_name} (far from shop)`, detail: `${dateTime(v.checked_in_at)} - ${verdictOf(v).label}${v.distance_from_customer_m != null ? ` (${formatDistance(Number(v.distance_from_customer_m))} from shop)` : ""}`, color: COLOR_FAR_CHECKIN });
  }
  const links = farVisits.filter(hasShop).map((v) => ({
    from: [Number(v.customer.latitude), Number(v.customer.longitude)] as [number, number],
    to: [Number(v.latitude), Number(v.longitude)] as [number, number],
    color: COLOR_FAR_CHECKIN,
  }));
  const flagged = visits.filter((v) => verdictOf(v).tone === "rejected").length;
  // Green only while the salesperson is online now; otherwise the last known location is red.
  const lastLoc = data?.salesperson_last_location[0];
  const online = isToday && !!lastLoc?.is_online;
  // Today the circle uses the newest point the phone sent, even a rough one (laptops often report 300-1000 m),
  // so it matches the online status. Rough points stay out of the route line itself.
  const endPoint = isToday && lastLoc ? { lat: Number(lastLoc.latitude), lng: Number(lastLoc.longitude), time: lastLoc.recorded_at } : undefined;
  const endAccuracy = isToday && lastLoc?.accuracy_meters != null ? ` (GPS accuracy about ${Math.round(Number(lastLoc.accuracy_meters))} m)` : "";

  const first = good[0]?.recorded_at;
  const last = good[good.length - 1]?.recorded_at;
  const orderTotal = (data?.orders ?? []).reduce((t, o) => t + Number(o.grand_total), 0);

  return (
    <>
      <p><Link href="/admin/salespeople">&larr; Salespeople</Link> | <Link href="/admin/tracking">Live map</Link></p>
      <h1>{data?.users_by_pk?.name ?? "Salesperson"} <span className="muted" style={{ fontSize: 14 }}>{isToday ? "(live, refreshes every 10 s)" : ""}</span></h1>
      <div className="row">
        <label className="field">Date<input type="date" value={day} min={minDay} max={istToday()} onChange={(e) => setDay(e.target.value)} /></label>
        <button className="secondary icon-btn" onClick={() => setDay(previousDay(day))} disabled={day <= minDay} aria-label="Previous day" title="Previous day"><Icon name="chevron" style={{ transform: "scaleX(-1)" }} /></button>
        <button className="secondary icon-btn" onClick={() => setDay(nextDay(day))} disabled={isToday} aria-label="Next day" title="Next day"><Icon name="chevron" /></button>
      </div>
      <p className="muted" style={{ margin: "-4px 0 8px" }}>History is kept for the last {HISTORY_DAYS} days.</p>
      <State loading={loading && !data} error={error} label="Loading route" />

      {data && (
        <>
          <div className="grid">
            <Stat label="Distance travelled" value={formatDistance(routeLength(route))} />
            <Stat label="Location points" value={good.length} />
            <Stat label="First / last seen" value={first ? `${dateTime(first).split(", ").pop()} - ${dateTime(last).split(", ").pop()}` : "-"} />
            <Stat label="Customer visits" value={data.visits.length} hint={flagged ? `${flagged} far from the shop` : data.visits.length ? "all near the shop" : undefined} tone={flagged ? "danger" : undefined} />
            <Stat label="Orders / value" value={`${data.orders.length} / ${money(orderTotal)}`} />
          </div>

          <p className="muted" style={{ margin: "4px 0 8px" }}>
            <Dot color={online ? COLOR_ONLINE : COLOR_OFFLINE} label={online ? "Salesperson now (online)" : "Last location (offline)"} />
            <Dot color={COLOR_SHOP} label="Customer not visited" />
            <Dot color={COLOR_VISITED} label="Customer visited" />
            <Dot color={COLOR_FAR_CHECKIN} label="Visit far from shop" />
          </p>
          <div className="card map-card history">
            <MapView route={route} routeColor={colorFor(Number(id))} pins={pins} links={links} endPoint={endPoint} endColor={online ? COLOR_ONLINE : COLOR_OFFLINE} endLabel={`${online ? "Online now" : "Last location"}${endAccuracy}`} focusKey={`${id}-${day}-${route.length > 0}`} />
          </div>
          {good.length === 0 && <p className="muted">No location points recorded on this day.</p>}

          <div className="two">
            <div className="card table-wrap" style={{ gridColumn: "1 / -1" }}>
              <h2>Visits: was the salesperson at the shop?</h2>
              <p className="muted" style={{ marginTop: -6 }}>Each visit records the salesperson's location and time when they tap Mark visited. On the map, blue = customer, purple = customer visited, green = salesperson online now, red = last location when offline, orange = a visit marked far from the shop (with a dashed line to the shop).</p>
              <table>
                <thead><tr><th>Customer</th><th>Visited at</th><th>Their location</th><th>Shop location</th><th className="num">Distance</th><th>Result</th></tr></thead>
                <tbody>
                  {visits.map((v) => {
                    const verdict = verdictOf(v);
                    const maps = (lat: number | null, lng: number | null) => (lat != null && lng != null
                      ? <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">{Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}</a>
                      : <span className="muted">not recorded</span>);
                    return (
                      <tr key={v.id}>
                        <td>{v.customer.business_name}{v.notes && <div className="muted">{v.notes}</div>}</td>
                        <td>{dateTime(v.checked_in_at)}</td>
                        <td>{maps(v.latitude, v.longitude)}</td>
                        <td>{maps(v.customer.latitude, v.customer.longitude)}</td>
                        <td className="num">{v.distance_from_customer_m != null ? formatDistance(Number(v.distance_from_customer_m)) : "-"}</td>
                        <td><span className={`badge ${verdict.tone}`}>{verdict.label}</span></td>
                      </tr>
                    );
                  })}
                  {visits.length === 0 && <tr><td colSpan={6} className="muted">No visits</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="card table-wrap">
              <h2>Tracking sessions</h2>
              <table>
                <thead><tr><th>Started</th><th>Ended</th><th>Status</th></tr></thead>
                <tbody>
                  {data.salesperson_tracking_sessions.map((s) => (
                    <tr key={s.id}><td>{dateTime(s.started_at)}</td><td>{s.ended_at ? dateTime(s.ended_at) : "-"}</td><td><Badge value={s.status === "active" ? "approved" : "completed"} /></td></tr>
                  ))}
                  {data.salesperson_tracking_sessions.length === 0 && <tr><td colSpan={3} className="muted">No sessions</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card table-wrap">
            <h2>Orders taken</h2>
            <table>
              <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th className="num">Total</th></tr></thead>
              <tbody>
                {data.orders.map((o) => (
                  <tr key={o.id}><td><Link href={`/admin/orders/${o.id}`}>{o.order_number}</Link></td><td>{o.customer.business_name}</td><td><Badge value={o.approval_status} /></td><td className="num">{money(o.grand_total)}</td></tr>
                ))}
                {data.orders.length === 0 && <tr><td colSpan={4} className="muted">No orders</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
