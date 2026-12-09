"use client";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";

export interface LivePoint {
  id: number;
  name: string;
  lat: number;
  lng: number;
  online: boolean;
  color: string;
  seen: string;
  battery?: number | null;
  accuracy?: number | null;
}
export interface RoutePoint {
  lat: number;
  lng: number;
  time: string;
}
export interface PinPoint {
  lat: number;
  lng: number;
  label: string;
  detail?: string;
  color?: string;
}

interface Props {
  live?: LivePoint[];
  route?: RoutePoint[];
  routeColor?: string;
  pins?: PinPoint[];
  /** Dashed lines, for example from a shop to where the salesperson checked in. */
  links?: { from: [number, number]; to: [number, number]; color: string }[];
  /** Markers for the last route point, so the page can show online (green) or offline (red). */
  endColor?: string;
  endLabel?: string;
  /** Overrides the last route point, for example the newest location even if it was too rough for the route line. */
  endPoint?: RoutePoint;
  /** Map re-fits only when this changes, so a live refresh does not move the map. */
  focusKey: string;
}

const INDIA: [number, number] = [20.5937, 78.9629];

function personIcon(p: LivePoint) {
  const color = p.online ? p.color : "#6b7280";
  return L.divIcon({
    className: "",
    html: `<svg width="34" height="34" viewBox="0 0 24 24" fill="${color}" stroke="#fff" stroke-width="1" style="filter:drop-shadow(0 1px 3px rgba(0,0,0,.5))"><path d="M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/></svg>`,
    iconSize: [34, 34],
    iconAnchor: [17, 32],
    popupAnchor: [0, -28],
  });
}

function FitBounds({ points, focusKey }: { points: [number, number][]; focusKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    // Re-fit only when the selection changes, not on each live refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, map]);
  return null;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });

export default function MapView({ live = [], route = [], routeColor = "#1f6feb", pins = [], links = [], endColor = "#c62828", endLabel = "Last point", endPoint, focusKey }: Props) {
  const end = endPoint ?? route[route.length - 1];
  const all: [number, number][] = [
    ...live.map((p) => [p.lat, p.lng] as [number, number]),
    ...route.map((p) => [p.lat, p.lng] as [number, number]),
    ...(endPoint ? [[endPoint.lat, endPoint.lng] as [number, number]] : []),
    ...pins.map((p) => [p.lat, p.lng] as [number, number]),
  ];

  return (
    <MapContainer center={INDIA} zoom={5} style={{ height: "100%", width: "100%", minHeight: 420 }}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      <FitBounds points={all} focusKey={focusKey} />

      {route.length > 1 && (
        <Polyline positions={route.map((p) => [p.lat, p.lng])} pathOptions={{ color: routeColor, weight: 4, opacity: 0.8 }}>
          <Tooltip sticky>{clock(route[0].time)} to {clock(route[route.length - 1].time)}</Tooltip>
        </Polyline>
      )}
      {route.length > 0 && (
        <CircleMarker center={[route[0].lat, route[0].lng]} radius={5} pathOptions={{ color: "#fff", weight: 2, fillColor: "#374151", fillOpacity: 1 }}>
          <Tooltip>Start {clock(route[0].time)}</Tooltip>
        </CircleMarker>
      )}

      {pins.map((p, i) => (
        <CircleMarker key={i} center={[p.lat, p.lng]} radius={12} pathOptions={{ color: "#fff", weight: 2, fillColor: p.color ?? "#f59f00", fillOpacity: 0.9 }}>
          <Tooltip sticky><strong>{p.label}</strong>{p.detail && <><br />{p.detail}</>}</Tooltip>
        </CircleMarker>
      ))}

      {links.map((l, i) => (
        <Polyline key={`link-${i}`} positions={[l.from, l.to]} pathOptions={{ color: l.color, weight: 3, dashArray: "6 6", opacity: 0.9 }} />
      ))}

      {/* Drawn after the shops so it stays visible when the salesperson stands at one. */}
      {end && (
        <CircleMarker center={[end.lat, end.lng]} radius={8} pathOptions={{ color: "#fff", weight: 3, fillColor: endColor, fillOpacity: 1 }}>
          <Tooltip>{endLabel} {clock(end.time)}</Tooltip>
        </CircleMarker>
      )}

      {live.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={personIcon(p)} zIndexOffset={1000}>
          <Tooltip sticky>
            <strong>{p.name}</strong> {p.online ? "(online)" : "(offline)"}<br />
            Last seen: {new Date(p.seen).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}<br />
            {p.accuracy != null && <>GPS accuracy: about {Math.round(p.accuracy)} m<br /></>}
            {p.battery != null && <>Battery: {p.battery}%</>}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
