"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { State } from "@/components/ui";
import { useApi } from "@/lib/api";
import { colorFor, timeAgo } from "@/lib/geo";
import type { LivePoint } from "@/components/MapView";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });

interface Row {
  salesperson_id: number; salesperson_name: string; latitude: number; longitude: number;
  accuracy_meters: number | null; battery_percent: number | null; recorded_at: string; is_online: boolean;
}

export default function TrackingPage() {
  const { data, error, loading } = useApi<{ salesperson_last_location: Row[]; users: { id: number; name: string }[] }>("tracking", undefined, 60000);
  const located = new Map(data?.salesperson_last_location.map((r) => [r.salesperson_id, r]));

  const live: LivePoint[] = (data?.salesperson_last_location ?? []).map((r) => ({
    id: r.salesperson_id, name: r.salesperson_name, lat: r.latitude, lng: r.longitude, online: r.is_online,
    color: colorFor(r.salesperson_id), seen: r.recorded_at, battery: r.battery_percent, accuracy: r.accuracy_meters,
  }));

  return (
    <>
      <h1>Live tracking</h1>
      <p className="muted">Updates every 1 minute. A salesperson counts as online if they tapped Go online and their phone reported a location in the last 3 minutes.</p>
      <State loading={loading && !data} error={error} label="Loading live locations" />
      <div className="two tracking-layout">
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Salesperson</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data?.users.map((u) => {
                const r = located.get(u.id);
                return (
                  <tr key={u.id}>
                    <td><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: colorFor(u.id), marginRight: 6 }} />{u.name}</td>
                    <td>
                      {r ? (<><span className={`badge ${r.is_online ? "approved" : ""}`}>{r.is_online ? "online" : "offline"}</span><div className="muted">{timeAgo(r.recorded_at)}{r.battery_percent != null ? `, ${r.battery_percent}%` : ""}</div></>) : <span className="muted">no location yet</span>}
                    </td>
                    <td className="row-actions"><Link href={`/admin/tracking/${u.id}`} className="icon-btn" aria-label={`View history for ${u.name}`} title="History"><Icon name="clock" /></Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card map-card">
          <MapView live={live} focusKey={`live-${live.length}`} />
        </div>
      </div>
    </>
  );
}
