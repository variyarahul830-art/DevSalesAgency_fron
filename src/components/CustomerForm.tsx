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
  const [linkNote, setLinkNote] = useState<string | null>(null);
  // Location problems (bad link, GPS refused) show right under the link box, not at the bottom of the form.
  const [linkError, setLinkError] = useState<string | null>(null);
  const businessNameRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<HTMLInputElement>(null);
  const pincodeRef = useRef<HTMLInputElement>(null);

  // Fills a field if it is empty or still holds what an earlier link filled in; never overwrites what the user typed.
  const autoFilled = useRef(new Map<HTMLInputElement, string>());
  const fillIfEmpty = (ref: React.RefObject<HTMLInputElement | null>, value?: string) => {
    const el = ref.current;
    if (!value || !el) return;
    const current = el.value.trim();
    if (!current || current === autoFilled.current.get(el)) {
      el.value = value;
      autoFilled.current.set(el, value);
    }
  };

  function useMyLocation() {
    setLinkError(null);
    setLinkNote(null);
    navigator.geolocation?.getCurrentPosition(
      (p) => setCoords({ lat: Number(p.coords.latitude.toFixed(7)), lng: Number(p.coords.longitude.toFixed(7)) }),
      () => setLinkError("Could not get your location. Allow location access and try again."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function useMapLink(link = mapLink) {
    if (!link.trim()) return;
    setResolving(true);
    setLinkError(null);
    setLinkNote(null);
    try {
      const res = await api<{ lat: number; lng: number; placeName?: string; approximate?: boolean; address?: { line1?: string; city?: string; state?: string; pincode?: string } }>(
        "maps/resolve", { method: "POST", body: JSON.stringify({ url: link.trim() }) },
      );
      setCoords({ lat: res.lat, lng: res.lng });
      // The business name is only filled if empty; the address fields always follow the pasted link.
      fillIfEmpty(businessNameRef, res.placeName);
      const filled: string[] = [];
      const missing: string[] = [];
      for (const [label, ref, value] of [
        ["address", addressRef, res.address?.line1],
        ["city", cityRef, res.address?.city],
        ["state", stateRef, res.address?.state],
        ["pincode", pincodeRef, res.address?.pincode],
      ] as const) {
        if (value && ref.current) { ref.current.value = value; autoFilled.current.set(ref.current, value); filled.push(label); }
        else missing.push(label);
      }
      setLinkNote(
        `Location pinned${filled.length ? `; filled ${filled.join(", ")}` : ""}.` +
        (res.approximate ? " The pin is approximate (near the road/area): drag it onto the shop, or tap \"Use my current location\" when you are there." : "") +
        (missing.length ? ` Not found on the map: ${missing.join(", ")}, please type ${missing.length > 1 ? "them" : "it"}.` : " Please check the address."),
      );
      setMapLink("");
    } catch (err) {
      setLinkError((err as Error).message);
    } finally {
      setResolving(false);
    }
  }

  function clearLink() {
    setMapLink("");
    setLinkNote(null);
    setLinkError(null);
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
    <form onSubmit={submit} className="cf">
      <div className="cf-section">
        <div className="cf-title">Business</div>
        <div className="cf-grid">
          <label className="field">Business name *<input name="businessName" required defaultValue={customer?.business_name} ref={businessNameRef} /></label>
          <label className="field">Contact name<input name="contactPerson" defaultValue={customer?.contact_person ?? ""} /></label>
          <label className="field">Phone *<input name="phone" required defaultValue={customer?.phone} inputMode="tel" /></label>
          <label className="field">WhatsApp number<input name="whatsappPhone" defaultValue={customer?.whatsapp_phone ?? ""} placeholder="Same as phone if empty" inputMode="tel" /></label>
          <label className="field">GST number<input name="gstNumber" defaultValue={customer?.gst_number ?? ""} /></label>
        </div>
      </div>

      <div className="cf-section">
        <div className="cf-title">Location</div>
        <div className="cf-link">
          <div className="cf-link-box">
            <input
              value={mapLink}
              onChange={(e) => { setMapLink(e.target.value); setLinkError(null); }}
              // Pasting a link fills the location and address straight away.
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text");
                if (/https?:\/\/|^\s*-?\d+\.\d+\s*,\s*-?\d+\.\d+\s*$/.test(pasted)) {
                  e.preventDefault();
                  setMapLink(pasted.trim());
                  void useMapLink(pasted);
                }
              }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void useMapLink(); } }}
              placeholder="Paste Google Maps link"
              inputMode="url"
              aria-invalid={!!linkError}
              className={linkError ? "bad" : undefined}
            />
            {mapLink && <button type="button" className="cf-clear" onClick={clearLink} aria-label="Clear link">×</button>}
          </div>
          <button type="button" className="secondary" disabled={resolving || !mapLink.trim()} onClick={() => useMapLink()}>{resolving ? "Finding..." : "Use link"}</button>
        </div>
        {linkError && <div className="error small cf-msg">{linkError}</div>}
        {linkNote && !linkError && <div className="cf-ok cf-msg">{linkNote}</div>}
        <p className="cf-help">In Google Maps: open the shop, tap Share, then Copy link, and paste it here. It fills the pin, business name and address.</p>

        <div className="cf-map">
          <LocationPicker lat={coords.lat} lng={coords.lng} onChange={(lat, lng) => setCoords({ lat, lng })} />
        </div>
        <div className="cf-pin">
          <span>{coords.lat != null && coords.lng != null ? `Pinned at ${coords.lat}, ${coords.lng}` : "No location set yet. Tap the map or drag the pin."}</span>
          <button type="button" className="secondary" onClick={useMyLocation}>Use my current location</button>
        </div>
      </div>

      <div className="cf-section">
        <div className="cf-title">Address</div>
        <div className="cf-grid">
          <label className="field cf-span">Address *<input name="addressLine1" required defaultValue={customer?.address_line1} ref={addressRef} placeholder="Shop no., road, area, village" /></label>
          <label className="field">City<input name="city" defaultValue={customer?.city ?? ""} ref={cityRef} /></label>
          <label className="field">State<input name="state" defaultValue={customer?.state ?? ""} ref={stateRef} /></label>
          <label className="field">Pincode<input name="pincode" defaultValue={customer?.pincode ?? ""} inputMode="numeric" maxLength={6} ref={pincodeRef} /></label>
          {salespeople && (
            <label className="field">Assigned salesperson
              <select name="salespersonId" defaultValue={customer?.assigned_salesperson_id ?? ""}>
                <option value="">Not assigned</option>
                {salespeople.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      <button disabled={busy} className="cf-submit">{busy ? "Saving..." : customer?.id ? "Save changes" : "Add customer"}</button>
    </form>
  );
}
