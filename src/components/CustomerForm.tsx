"use client";

import dynamic from "next/dynamic";
import { FormEvent, useRef, useState } from "react";
import { api } from "@/lib/api";

const LocationPicker = dynamic(() => import("@/components/LocationPicker"), { ssr: false });

export interface CustomerRow {
  id?: number;
  business_name?: string;
  contact_person?: string | null;
  phone?: string;
  whatsapp_phone?: string | null;
  gst_number?: string | null;
  address_line1?: string;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  assigned_salesperson_id?: number | null;
}

interface Props {
  customer?: CustomerRow;
  /** Admin passes the salesperson list so a customer can be assigned; a salesperson does not. */
  salespeople?: { id: number; name: string }[];
  onDone: () => void;
}

/** Add or edit a customer. Used by the admin and by salespeople for their own customers. */
export default function CustomerForm({ customer, salespeople, onDone }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: customer?.latitude ?? null, lng: customer?.longitude ?? null });
  const [mapLink, setMapLink] = useState("");
  const [resolving, setResolving] = useState(false);
  const businessNameRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<HTMLInputElement>(null);
  const pincodeRef = useRef<HTMLInputElement>(null);

  // Only fills a field if it's still empty, so it never overwrites what the user already typed.
  const fillIfEmpty = (ref: React.RefObject<HTMLInputElement | null>, value?: string) => {
    if (value && ref.current && !ref.current.value.trim()) ref.current.value = value;
  };

  function useMyLocation() {
    navigator.geolocation?.getCurrentPosition(
      (p) => setCoords({ lat: Number(p.coords.latitude.toFixed(7)), lng: Number(p.coords.longitude.toFixed(7)) }),
      () => setError("Could not get your location. Allow location access and try again."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function useMapLink() {
    if (!mapLink.trim()) return;
    setResolving(true);
    setError(null);
    try {
      const res = await api<{ lat: number; lng: number; placeName?: string; address?: { line1?: string; city?: string; state?: string; pincode?: string } }>(
        "maps/resolve", { method: "POST", body: JSON.stringify({ url: mapLink.trim() }) },
      );
      setCoords({ lat: res.lat, lng: res.lng });
      fillIfEmpty(businessNameRef, res.placeName);
      fillIfEmpty(addressRef, res.address?.line1);
      fillIfEmpty(cityRef, res.address?.city);
      fillIfEmpty(stateRef, res.address?.state);
      fillIfEmpty(pincodeRef, res.address?.pincode);
      setMapLink("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setResolving(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const value = (k: string) => String(f.get(k) ?? "").trim();
    const body: Record<string, unknown> = {
      businessName: value("businessName"), contactPerson: value("contactPerson"), phone: value("phone"),
      whatsappPhone: value("whatsappPhone"), gstNumber: value("gstNumber"), addressLine1: value("addressLine1"),
      city: value("city"), state: value("state"), pincode: value("pincode"),
      latitude: coords.lat ?? "", longitude: coords.lng ?? "",
    };
    if (salespeople) body.salespersonId = value("salespersonId") ? Number(value("salespersonId")) : null;

    setBusy(true);
    setError(null);
    try {
      await api(customer?.id ? `customers/${customer.id}` : "customers", { method: customer?.id ? "PATCH" : "POST", body: JSON.stringify(body) });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="row">
        <label className="field">Business name *<input name="businessName" required defaultValue={customer?.business_name} ref={businessNameRef} /></label>
        <label className="field">Contact person<input name="contactPerson" defaultValue={customer?.contact_person ?? ""} /></label>
        <label className="field">Phone *<input name="phone" required defaultValue={customer?.phone} /></label>
        <label className="field">WhatsApp number<input name="whatsappPhone" defaultValue={customer?.whatsapp_phone ?? ""} placeholder="Same as phone if empty" /></label>
        <label className="field">GST number<input name="gstNumber" defaultValue={customer?.gst_number ?? ""} /></label>
      </div>
      <div className="row">
        <div className="field" style={{ flex: "1 1 100%" }}>
          <span>Location (tap the map or drag the pin — no coordinates to type)</span>
          <div style={{ height: 240, borderRadius: 8, overflow: "hidden", border: "1px solid var(--border)" }}>
            <LocationPicker lat={coords.lat} lng={coords.lng} onChange={(lat, lng) => setCoords({ lat, lng })} />
          </div>
          <div className="muted" style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {coords.lat != null && coords.lng != null ? `Pinned at ${coords.lat}, ${coords.lng}` : "No location set yet"}
            <button type="button" className="secondary" onClick={useMyLocation}>Use my current location</button>
          </div>
          <div className="muted" style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <input value={mapLink} onChange={(e) => setMapLink(e.target.value)} placeholder="Or paste a Google Maps link" style={{ flex: "1 1 260px" }} />
            <button type="button" className="secondary" disabled={resolving || !mapLink.trim()} onClick={useMapLink}>{resolving ? "Finding..." : "Use link"}</button>
            <span style={{ flexBasis: "100%" }}>Also fills in business name and address below, if they're still empty.</span>
          </div>
        </div>
      </div>
      <div className="row">
        <label className="field" style={{ flex: 1, minWidth: 220 }}>Address *<input name="addressLine1" required defaultValue={customer?.address_line1} ref={addressRef} /></label>
        <label className="field">City<input name="city" defaultValue={customer?.city ?? ""} ref={cityRef} /></label>
        <label className="field">State<input name="state" defaultValue={customer?.state ?? ""} ref={stateRef} /></label>
        <label className="field">Pincode<input name="pincode" defaultValue={customer?.pincode ?? ""} style={{ width: 100 }} ref={pincodeRef} /></label>
      </div>
      <div className="row">
        {salespeople && (
          <label className="field">Assigned salesperson
            <select name="salespersonId" defaultValue={customer?.assigned_salesperson_id ?? ""}>
              <option value="">Not assigned</option>
              {salespeople.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
        <button disabled={busy}>{customer?.id ? "Save changes" : "Add customer"}</button>
      </div>
      {error && <div className="error">{error}</div>}
    </form>
  );
}
