"use client";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { Marker, MapContainer, TileLayer, useMapEvents } from "react-leaflet";

interface Props {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
}

const INDIA: [number, number] = [20.5937, 78.9629];

const pinIcon = L.divIcon({
  className: "",
  html: `<svg width="30" height="30" viewBox="0 0 24 24" fill="#2563eb" stroke="#fff" stroke-width="1" style="filter:drop-shadow(0 1px 3px rgba(0,0,0,.5))"><path d="M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/></svg>`,
  iconSize: [30, 30],
  iconAnchor: [15, 28],
});

const round = (n: number) => Number(n.toFixed(7));

function ClickToPlace({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onChange(round(e.latlng.lat), round(e.latlng.lng)) });
  return null;
}

/** Tap or drag the pin to set a customer's location; no manual lat/lng entry needed. */
export default function LocationPicker({ lat, lng, onChange }: Props) {
  const placed = lat != null && lng != null;
  const center: [number, number] = placed ? [lat, lng] : INDIA;

  return (
    <MapContainer center={center} zoom={placed ? 16 : 5} style={{ height: "100%", width: "100%" }}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      <ClickToPlace onChange={onChange} />
      {placed && (
        <Marker
          position={[lat, lng]}
          icon={pinIcon}
          draggable
          eventHandlers={{ dragend: (e) => { const m = e.target.getLatLng(); onChange(round(m.lat), round(m.lng)); } }}
        />
      )}
    </MapContainer>
  );
}
