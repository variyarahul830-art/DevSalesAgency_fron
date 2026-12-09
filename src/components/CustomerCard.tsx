"use client";

import Link from "next/link";
import { Icon } from "./icons";
import { formatDistance } from "@/lib/geo";

export interface CardCustomer {
  id: number;
  business_name: string;
  phone: string;
  whatsapp_phone?: string | null;
  city?: string | null;
  address_line1?: string;
  latitude?: number | null;
  longitude?: number | null;
}

interface Props {
  customer: CardCustomer;
  distance?: number;
  visitedToday?: boolean;
  onMarkVisited?: () => void;
  onEdit?: () => void;
}

const COLORS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#059669", "#0891b2", "#4f46e5", "#b45309"];

/** WhatsApp wants country code + number; assume India for 10-digit numbers. */
function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

function mapLink(c: CardCustomer) {
  if (c.latitude != null && c.longitude != null) return `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.business_name, c.address_line1, c.city].filter(Boolean).join(" "))}`;
}

export function Avatar({ name, id, small }: { name: string; id: number; small?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return <span className={`sa-avatar${small ? " small" : ""}`} style={{ background: COLORS[id % COLORS.length] }}>{initials}</span>;
}

/** Compact customer row. The call, WhatsApp and directions buttons are icon-only to save space. */
export default function CustomerCard({ customer: c, distance, visitedToday, onMarkVisited, onEdit }: Props) {
  const status = visitedToday ? "Visited today" : null;

  return (
    <div className="sa-card compact">
      <div className="sa-row">
        <Avatar name={c.business_name} id={c.id} small />
        <div className="sa-grow">
          <div className="sa-title">{c.business_name}</div>
          <div className="sa-sub sa-oneline">
            {[c.address_line1, c.city].filter(Boolean).join(", ") || c.phone}
            {distance != null && Number.isFinite(distance) && <> &middot; {formatDistance(distance)}</>}
          </div>
        </div>
        {status && <span className="sa-tag ok">{status}</span>}
        {onEdit && <button className="sa-icon-btn small" onClick={onEdit} aria-label={`Edit ${c.business_name}`}><Icon name="edit" /></button>}
      </div>

      <div className="sa-toolbar">
        <a className="sa-ic" href={`tel:${c.phone}`} title="Call" aria-label={`Call ${c.business_name}`}><Icon name="phone" /></a>
        <a className="sa-ic" href={whatsappLink(c.whatsapp_phone || c.phone)} target="_blank" rel="noreferrer" title="WhatsApp" aria-label="WhatsApp"><Icon name="chat" /></a>
        <a className="sa-ic" href={mapLink(c)} target="_blank" rel="noreferrer" title="Directions" aria-label="Directions"><Icon name="navigate" /></a>
        <span className="sa-grow" />
        {onMarkVisited && !visitedToday && <button className="sa-mini secondary" onClick={onMarkVisited}>Mark visited</button>}
        <Link className="sa-mini primary" href={`/sales/orders/new?customer=${c.id}`}><Icon name="plus" />Order</Link>
      </div>
    </div>
  );
}
