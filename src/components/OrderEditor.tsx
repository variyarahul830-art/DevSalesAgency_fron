"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/api";
import { money } from "@/lib/format";

export interface EditableItem { productId: number; name: string; unit: string; quantity: number; free: number }

interface ProductRow { id: number; sku: string; product_name: string; unit: string; selling_price: number; stock_quantity: number; is_active: boolean }

/** Admin edits a pending order's items: change quantity / free units, remove lines, add products. Stock is checked by the server. */
export default function OrderEditor({ orderId, initial, notes: initialNotes, onDone, onCancel }: {
  orderId: number; initial: EditableItem[]; notes: string | null; onDone: () => void; onCancel: () => void;
}) {
  const [items, setItems] = useState<EditableItem[]>(initial);
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data } = useApi<{ products: ProductRow[] }>(search.trim().length >= 2 ? "products" : null, { search: search.trim(), pageSize: 20 });
  const matches = (data?.products ?? []).filter((p) => p.is_active && !items.some((i) => i.productId === p.id));

  const update = (productId: number, patch: Partial<EditableItem>) =>
    setItems((list) => list.map((i) => (i.productId === productId ? { ...i, ...patch } : i)));

  async function save() {
    const kept = items.filter((i) => i.quantity > 0);
    if (kept.length === 0) return setError("Keep at least one product, or cancel the order instead.");
    setBusy(true);
    setError(null);
    try {
      await api(`orders/${orderId}`, {
        method: "PATCH",
        body: JSON.stringify({ items: kept.map((i) => ({ productId: i.productId, quantity: i.quantity, freeQty: i.free })), notes }),
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Free</th><th /></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.productId}>
                <td>{i.name} <span className="muted">({i.unit})</span></td>
                <td className="num"><input type="number" min={0} step="any" style={{ width: 90 }} value={i.quantity} onChange={(e) => update(i.productId, { quantity: Math.max(0, Number(e.target.value) || 0) })} /></td>
                <td className="num"><input type="number" min={0} step="any" style={{ width: 80 }} value={i.free} onChange={(e) => update(i.productId, { free: Math.max(0, Number(e.target.value) || 0) })} /></td>
                <td><button type="button" className="secondary" onClick={() => setItems((list) => list.filter((x) => x.productId !== i.productId))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label className="field" style={{ marginTop: 12 }}>Add a product
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type 2+ letters of the name or SKU" />
      </label>
      {matches.slice(0, 8).map((p) => (
        <div key={p.id} className="row" style={{ alignItems: "center", gap: 10, margin: "6px 0" }}>
          <span style={{ flex: 1 }}>{p.product_name} <span className="muted">{p.sku} &middot; {money(p.selling_price)} &middot; {Number(p.stock_quantity)} in stock</span></span>
          <button type="button" className="secondary" disabled={Number(p.stock_quantity) <= 0}
            onClick={() => { setItems((list) => [...list, { productId: p.id, name: p.product_name, unit: p.unit, quantity: 1, free: 0 }]); setSearch(""); }}>
            {Number(p.stock_quantity) <= 0 ? "Out of stock" : "Add"}
          </button>
        </div>
      ))}
      <label className="field" style={{ marginTop: 12 }}>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <p className="muted">Prices are taken at today&apos;s rates and stock is checked. The customer gets the updated order on WhatsApp.</p>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ gap: 10 }}>
        <button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save changes"}</button>
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>Close</button>
      </div>
    </div>
  );
}
