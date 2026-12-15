"use client";

import { FormEvent, useState } from "react";
import { api, useApi } from "@/lib/api";
import { money } from "@/lib/format";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { PageHead, Pagination, Stat, State } from "@/components/ui";

interface Product {
  id: number; sku: string; hsn_code: string | null; product_name: string; unit: string; selling_price: number; mrp: number; weight_kg: number; discount_percent: number;
  cgst_rate: number; sgst_rate: number; stock_quantity: number; low_stock_threshold: number; is_active: boolean;
}
interface Data {
  products: Product[];
  page: number;
  totalPages: number;
  stats: { activeCount: number; lowCount: number; stockValue: number };
}

export default function ProductsPage() {
  const [pageError, setPageError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"all" | "low" | "hidden">("all");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Data>("products", { page, search: search.trim() || undefined, view: view === "all" ? undefined : view });
  const [stockEdit, setStockEdit] = useState<{ product: Product; mode: "add" | "set"; quantity: string; notes: string } | null>(null);
  const [stockBusy, setStockBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const products = data?.products ?? [];
  const changeFilter = (next: Partial<{ search: string; view: "all" | "low" | "hidden" }>) => {
    if (next.search !== undefined) setSearch(next.search);
    if (next.view !== undefined) setView(next.view);
    setPage(1);
  };

  async function addProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setAddError(null);
    try {
      await api("products", {
        method: "POST",
        body: JSON.stringify({
          sku: f.get("sku"), productName: f.get("productName"), unit: f.get("unit"),
          hsnCode: String(f.get("hsnCode") ?? "").trim() || undefined,
          description: String(f.get("description") ?? "").trim() || undefined,
          sellingPrice: Number(f.get("sellingPrice")), mrp: Number(f.get("mrp") || f.get("sellingPrice")), weightKg: Number(f.get("weightKg") || 0),
          discountPercent: Number(f.get("discountPercent") || 0),
          cgstRate: Number(f.get("cgstRate") || 0), sgstRate: Number(f.get("sgstRate") || 0),
          lowStockThreshold: Number(f.get("lowStockThreshold") || 10),
          openingStock: Number(f.get("openingStock") || 0),
        }),
      });
      setNotice(`Product ${String(f.get("productName"))} added`);
      setAddOpen(false);
      reload();
    } catch (err) {
      setAddError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function update(id: number, body: Record<string, unknown>) {
    setPageError(null);
    try {
      await api(`products/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      reload();
    } catch (err) {
      setPageError((err as Error).message);
    }
  }

  function editPrice(p: Product) {
    setEditError(null);
    setEditing(p);
  }

  async function saveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    setEditBusy(true);
    setEditError(null);
    try {
      await update(editing.id, {
        sellingPrice: Number(f.get("sellingPrice")),
        mrp: Number(f.get("mrp")),
        weightKg: Number(f.get("weightKg") || 0),
        discountPercent: Number(f.get("discountPercent") || 0),
        cgstRate: Number(f.get("cgstRate") || 0),
        sgstRate: Number(f.get("sgstRate") || 0),
      });
      setEditing(null);
    } catch (err) {
      setEditError((err as Error).message);
    } finally {
      setEditBusy(false);
    }
  }

  function openStock(p: Product) {
    setStockError(null);
    setNotice(null);
    setStockEdit({ product: p, mode: "add", quantity: "", notes: "" });
  }

  async function saveStock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stockEdit) return;
    const p = stockEdit.product;
    setStockBusy(true);
    setStockError(null);
    try {
      const r = await api<{ before: number; after: number; change: number }>(`products/${p.id}/stock`, {
        method: "POST",
        body: JSON.stringify({ mode: stockEdit.mode, quantity: Number(stockEdit.quantity), notes: stockEdit.notes.trim() || undefined }),
      });
      setNotice(`${p.product_name}: stock ${Number(r.before)} to ${Number(r.after)} ${p.unit} (${r.change > 0 ? "+" : ""}${r.change})`);
      setStockEdit(null);
      reload();
    } catch (err) {
      setStockError((err as Error).message);
    } finally {
      setStockBusy(false);
    }
  }

  const preview = stockEdit && stockEdit.quantity !== "" && Number.isFinite(Number(stockEdit.quantity))
    ? (stockEdit.mode === "add" ? Number(stockEdit.product.stock_quantity) + Number(stockEdit.quantity) : Number(stockEdit.quantity))
    : null;

  return (
    <>
      <PageHead title="Products & stock" subtitle="Stock goes up when you confirm a purchase bill and down when an order is approved. You can also add stock or correct the count by hand with Update stock. Each product has its own GST rate, added on every order.">
        <button onClick={() => { setAddError(null); setAddOpen(true); }}>+ Add product</button>
      </PageHead>
      <div className="grid">
        <Stat loading={!data} bubble icon="box" label="Active products" value={data?.stats.activeCount ?? 0} />
        <Stat loading={!data} bubble icon="alert" tone={(data?.stats.lowCount ?? 0) > 0 ? "warn" : "ok"} label="Low stock" value={data?.stats.lowCount ?? 0} hint={(data?.stats.lowCount ?? 0) > 0 ? "Needs restocking" : "All products well stocked"} />
        <Stat loading={!data} bubble icon="wallet" tone="ok" label="Stock value (at selling price)" value={money(data?.stats.stockValue ?? 0)} />
      </div>

      <Modal open={addOpen} title="Add product" onClose={() => setAddOpen(false)}>
        <form onSubmit={addProduct}>
          <div className="form-grid">
            <label className="field">SKU<input name="sku" required placeholder="UREA-45KG" maxLength={100} /></label>
            <label className="field">Product name<input name="productName" required maxLength={200} /></label>
            <label className="field">Unit<input name="unit" defaultValue="bag" required maxLength={30} /></label>
            <label className="field">HSN code (optional)<input name="hsnCode" maxLength={20} /></label>
            <label className="field">Selling price (Rs)<input name="sellingPrice" type="number" step="0.01" min="0" required /></label>
            <label className="field">MRP (Rs, printed on invoice)<input name="mrp" type="number" step="0.01" min="0" placeholder="Defaults to selling price" /></label>
            <label className="field">Weight per unit (kg)<input name="weightKg" type="number" step="0.0001" min="0" defaultValue="0" placeholder="0.014 for 14 g" /></label>
            <label className="field">Discount %<input name="discountPercent" type="number" step="0.01" min="0" max="100" defaultValue="0" /></label>
            <label className="field">CGST %<input name="cgstRate" type="number" step="0.01" min="0" max="50" defaultValue="2.5" /></label>
            <label className="field">SGST %<input name="sgstRate" type="number" step="0.01" min="0" max="50" defaultValue="2.5" /></label>
            <label className="field">Opening stock<input name="openingStock" type="number" step="0.001" min="0" defaultValue="0" /></label>
            <label className="field">Low stock alert at<input name="lowStockThreshold" type="number" min="0" defaultValue="10" /></label>
            <label className="field span-2">Description (optional)<input name="description" maxLength={1000} /></label>
          </div>
          {addError && <div className="error">{addError}</div>}
          <div className="modal-foot">
            <button type="button" className="secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button disabled={busy}>{busy ? "Saving..." : "Add product"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={editing !== null} title={editing ? `Edit ${editing.product_name}` : "Edit product"} onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={saveEdit}>
            <div className="form-grid">
              <label className="field">Selling price (Rs)<input name="sellingPrice" type="number" step="0.01" min="0" required defaultValue={editing.selling_price} /></label>
              <label className="field">MRP (Rs, printed on invoice)<input name="mrp" type="number" step="0.01" min="0" required defaultValue={editing.mrp} /></label>
              <label className="field">Weight per unit (kg)<input name="weightKg" type="number" step="0.0001" min="0" defaultValue={editing.weight_kg} /></label>
              <label className="field">Discount %<input name="discountPercent" type="number" step="0.01" min="0" max="100" defaultValue={editing.discount_percent} /></label>
              <label className="field">CGST %<input name="cgstRate" type="number" step="0.01" min="0" max="50" defaultValue={editing.cgst_rate} /></label>
              <label className="field">SGST %<input name="sgstRate" type="number" step="0.01" min="0" max="50" defaultValue={editing.sgst_rate} /></label>
            </div>
            {editError && <div className="error">{editError}</div>}
            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button disabled={editBusy}>{editBusy ? "Saving..." : "Save"}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={stockEdit !== null} title={stockEdit ? `Update stock: ${stockEdit.product.product_name}` : "Update stock"} onClose={() => setStockEdit(null)}>
        {stockEdit && (
          <form onSubmit={saveStock}>
            <p className="muted" style={{ marginTop: 0 }}>Current stock: <strong>{stockEdit.product.stock_quantity} {stockEdit.product.unit}</strong></p>
            <div className="form-grid">
              <label className="field span-2">Action
                <select value={stockEdit.mode} onChange={(e) => setStockEdit({ ...stockEdit, mode: e.target.value as "add" | "set" })}>
                  <option value="add">Add stock (received more)</option>
                  <option value="set">Set exact stock (after counting)</option>
                </select>
              </label>
              <label className="field span-2">{stockEdit.mode === "add" ? `Quantity to add (${stockEdit.product.unit})` : `New total stock (${stockEdit.product.unit})`}
                <input type="number" step="0.001" min={stockEdit.mode === "add" ? "0.001" : "0"} required value={stockEdit.quantity}
                  onChange={(e) => setStockEdit({ ...stockEdit, quantity: e.target.value })} />
                {preview !== null && <span className="form-hint">New stock will be {preview} {stockEdit.product.unit}</span>}
              </label>
              <label className="field span-2">Note (optional)
                <input value={stockEdit.notes} maxLength={300} placeholder="For example: stock count on Saturday" onChange={(e) => setStockEdit({ ...stockEdit, notes: e.target.value })} />
              </label>
            </div>
            {stockError && <div className="error">{stockError}</div>}
            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setStockEdit(null)}>Cancel</button>
              <button disabled={stockBusy}>{stockBusy ? "Saving..." : "Save stock"}</button>
            </div>
          </form>
        )}
      </Modal>

      <State loading={loading && !data} error={error} label="Loading products" />
      {pageError && <div className="error">{pageError}</div>}
      {notice && <div className="success">{notice}</div>}
      <div className="filters">
        <label className="field grow">Search<input value={search} onChange={(e) => changeFilter({ search: e.target.value })} placeholder="SKU or name" /></label>
        <div className="chips">
          {([["all", "All"], ["low", "Low stock"], ["hidden", "Hidden"]] as const).map(([v, l]) => <button key={v} className={view === v ? "on" : ""} onClick={() => changeFilter({ view: v })}>{l}</button>)}
        </div>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>SKU</th><th>Product</th><th>HSN</th><th className="num">MRP</th><th className="num">Price</th><th className="num">Discount</th><th className="num">GST</th><th className="num">Stock</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {products.map((p) => {
              const low = p.stock_quantity <= p.low_stock_threshold;
              return (
                <tr key={p.id} style={p.is_active ? undefined : { opacity: 0.5 }}>
                  <td>{p.sku}</td>
                  <td>{p.product_name}</td>
                  <td>{p.hsn_code ?? "-"}</td>
                  <td className="num">{money(p.mrp)}</td>
                  <td className="num">{money(p.selling_price)} / {p.unit}</td>
                  <td className="num">{p.discount_percent}%</td>
                  <td className="num">{(Number(p.cgst_rate) + Number(p.sgst_rate)).toFixed(1)}%</td>
                  <td className="num">
                    <span className="stock-cell">
                      <span style={low ? { color: "var(--danger)", fontWeight: 700 } : undefined}>{p.stock_quantity} {p.unit}{low ? " (low)" : ""}</span>
                      <button className="secondary pill-btn" onClick={() => openStock(p)} aria-label={`Update stock of ${p.product_name}`}>Update stock</button>
                    </span>
                  </td>
                  <td>{p.is_active ? "Active" : "Hidden"}</td>
                  <td className="row-actions">
                    <button type="button" className="icon-btn" aria-label={`Edit ${p.product_name}`} title="Edit" onClick={() => editPrice(p)}><Icon name="edit" /></button>
                    <button type="button" className="icon-btn" aria-label={p.is_active ? `Hide ${p.product_name}` : `Show ${p.product_name}`} title={p.is_active ? "Hide" : "Show"} onClick={() => update(p.id, { isActive: !p.is_active })}><Icon name={p.is_active ? "eye-off" : "eye"} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}
