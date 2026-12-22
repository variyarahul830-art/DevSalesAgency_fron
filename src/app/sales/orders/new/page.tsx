"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/CustomerCard";
import { Icon } from "@/components/icons";
import { Sheet, useToast } from "@/components/sales";
import { api, useApi } from "@/lib/api";
import { money } from "@/lib/format";
import { orderTotals } from "@/lib/pricing";
import { isInterState } from "@/lib/gst";
import { Loader } from "@/components/ui";

interface EditOrder {
  orders_by_pk: {
    id: number; customer_id: number; order_number: string; approval_status: string; notes: string | null;
    order_items: { product_id: number; quantity: number; free_qty: number }[];
  } | null;
}

interface Data {
  customers: { id: number; business_name: string; city: string | null; phone: string; state: string | null; gst_number: string | null }[];
  products: { id: number; sku: string; product_name: string; unit: string; selling_price: number; mrp: number; discount_percent: number; cgst_rate: number; sgst_rate: number; stock_quantity: number }[];
}

function NewOrder() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { data, loading } = useApi<Data>("sales/order-form");
  const [customerId, setCustomerId] = useState<number | null>(params.get("customer") ? Number(params.get("customer")) : null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [customerSearch, setCustomerSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [notes, setNotes] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);

  // Edit mode (?edit=<orderId>): the same screen, prefilled with a pending order; saving updates it.
  const editId = params.get("edit") ? Number(params.get("edit")) : null;
  const { data: editing } = useApi<EditOrder>(editId ? `orders/${editId}` : null);
  const editOrder = editing?.orders_by_pk ?? null;
  const freeQty = useRef<Record<number, number>>({});
  const prefilled = useRef(false);
  useEffect(() => {
    if (!editOrder || prefilled.current) return;
    prefilled.current = true;
    const q: Record<number, number> = {};
    for (const i of editOrder.order_items) {
      q[i.product_id] = (q[i.product_id] ?? 0) + Number(i.quantity);
      freeQty.current[i.product_id] = (freeQty.current[i.product_id] ?? 0) + Number(i.free_qty ?? 0);
    }
    /* eslint-disable react-hooks/set-state-in-effect -- one-time prefill from the loaded order */
    setQty(q);
    setCustomerId(editOrder.customer_id);
    setNotes(editOrder.notes ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [editOrder]);

  // Ids come from the API as text ("5"), the ?customer= link gives a number: compare as numbers.
  const customer = customerId === null ? undefined : data?.customers.find((c) => Number(c.id) === Number(customerId));
  const chosen = (data?.products ?? []).filter((p) => (qty[p.id] ?? 0) > 0);
  const totals = orderTotals(
    chosen.map((p) => ({ quantity: qty[p.id], unitPrice: Number(p.selling_price), discountPercent: Number(p.discount_percent), cgstRate: Number(p.cgst_rate), sgstRate: Number(p.sgst_rate) })),
    isInterState(customer?.gst_number, customer?.state),
  );
  const itemCount = chosen.reduce((t, p) => t + qty[p.id], 0);

  // A salesperson can order at most what is in stock.
  const stockOf = (id: number) => Math.max(0, Number(data?.products.find((p) => p.id === id)?.stock_quantity ?? 0));
  const setQuantity = (id: number, value: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(stockOf(id), Number.isFinite(value) ? value : 0)) }));
  // Text being typed in a quantity box. Lets the box be empty (placeholder 0) without dropping the product.
  const [draft, setDraft] = useState<Record<number, string>>({});
  const clearDraft = (id: number) => setDraft((d) => { const next = { ...d }; delete next[id]; return next; });
  const stepQuantity = (id: number, value: number) => { clearDraft(id); setQuantity(id, value); };
  const typeQuantity = (id: number, raw: string) => {
    const clean = raw.replace(/[^\d.]/g, "");
    const n = clean === "" ? 0 : Number(clean);
    const stock = stockOf(id);
    const shown = Number.isFinite(n) && n > stock ? String(stock) : clean;
    setDraft((d) => ({ ...d, [id]: shown }));
    setQuantity(id, Number.isFinite(n) ? n : 0);
  };

  const customers = (data?.customers ?? []).filter((c) => !customerSearch.trim() || `${c.business_name} ${c.city ?? ""} ${c.phone}`.toLowerCase().includes(customerSearch.trim().toLowerCase()));
  const products = (data?.products ?? []).filter((p) => !productSearch.trim() || `${p.product_name} ${p.sku}`.toLowerCase().includes(productSearch.trim().toLowerCase()));

  async function placeOrder() {
    if (!customerId || chosen.length === 0) return;
    setBusy(true);
    try {
      const items = chosen.map((p) => ({ productId: p.id, quantity: qty[p.id], freeQty: freeQty.current[p.id] ?? 0 }));
      if (editId) {
        await api(`orders/${editId}`, { method: "PATCH", body: JSON.stringify({ items, notes }) });
        router.replace(`/sales/orders/${editId}?edited=1`);
        return;
      }
      const res = await api<{ order: { id: number } }>("orders", {
        method: "POST",
        body: JSON.stringify({ customerId, items, notes }),
      });
      router.replace(`/sales/orders/${res.order.id}?placed=1`);
    } catch (e) {
      toast.fail((e as Error).message);
      setBusy(false);
      setReview(false);
    }
  }

  if (editId && editing && (!editOrder || editOrder.approval_status !== "pending")) {
    return <div className="sa-empty">{editOrder ? `This order is ${editOrder.approval_status} and can no longer be edited.` : "Order not found."}</div>;
  }
  if (editId && !customer) return <Loader label="Loading order" />;

  // Step 1: choose the customer.
  if (!customer) {
    return (
      <>
        {toast.node}
        <div className="sa-step"><span>1</span>Who is this order for?</div>
        <div className="sa-search"><Icon name="search" /><input value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} placeholder="Search customer" autoFocus /></div>
        {customers.map((c) => (
          <button key={c.id} className="sa-card sa-pick" onClick={() => setCustomerId(c.id)}>
            <Avatar name={c.business_name} id={c.id} />
            <div className="sa-grow"><div className="sa-title">{c.business_name}</div><div className="sa-sub">{c.city ?? c.phone}</div></div>
            <Icon name="chevron" />
          </button>
        ))}
        {data && customers.length === 0 && <div className="sa-empty">{data.customers.length === 0 ? "You have no customers yet. Add one from the Customers screen." : "No customer found."}</div>}
        {loading && !data && <Loader label="Loading products and customers" />}
      </>
    );
  }

  // Step 2: add products.
  return (
    <>
      {toast.node}
      <div className="sa-card sa-row sa-sticky-customer">
        <Avatar name={customer.business_name} id={customer.id} />
        <div className="sa-grow"><div className="sa-sub">{editOrder ? `Editing ${editOrder.order_number} for` : "Order for"}</div><div className="sa-title">{customer.business_name}</div></div>
        {!editId && <button className="sa-link-btn" onClick={() => setCustomerId(null)}>Change</button>}
      </div>

      <div className="sa-step"><span>2</span>Add products</div>
      <div className="sa-search"><Icon name="search" /><input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search product" /></div>

      {products.map((p) => {
        const q = qty[p.id] ?? 0;
        const stock = Number(p.stock_quantity);
        const atMax = q > 0 && q >= stock;
        return (
          <div key={p.id} className={`sa-card sa-product${q > 0 ? " picked" : ""}`}>
            <div className="sa-grow">
              <div className="sa-title">{p.product_name}</div>
              <div className="sa-sub">{money(p.selling_price)} / {p.unit}{Number(p.mrp) > 0 ? ` (MRP ${money(p.mrp)})` : ""}{Number(p.discount_percent) > 0 ? ` (${p.discount_percent}% off)` : ""} + GST {Number(p.cgst_rate) + Number(p.sgst_rate)}%</div>
              <div className="sa-tags">
                <span className={`sa-tag${Number(p.stock_quantity) <= 0 ? " danger" : ""}`}>{Number(p.stock_quantity) <= 0 ? "Out of stock" : `${p.stock_quantity} in stock`}</span>
                {atMax && <span className="sa-tag warn">Max {stock} in stock</span>}
              </div>
            </div>
            {q > 0 || draft[p.id] !== undefined ? (
              <div className="sa-stepper">
                <button onClick={() => stepQuantity(p.id, q - 1)} aria-label="Less"><Icon name="minus" /></button>
                <input inputMode="decimal" placeholder="0" value={draft[p.id] ?? String(q)} onChange={(e) => typeQuantity(p.id, e.target.value)} aria-label={`Quantity of ${p.product_name}`} />
                <button onClick={() => stepQuantity(p.id, q + 1)} disabled={atMax} aria-label="More"><Icon name="plus" /></button>
              </div>
            ) : (
              <button className="sa-add" disabled={stock <= 0} onClick={() => stepQuantity(p.id, Math.min(1, stock))}><Icon name="plus" />Add</button>
            )}
          </div>
        );
      })}
      {data && products.length === 0 && <div className="sa-empty">No products found.</div>}

      {chosen.length > 0 && (
        <div className="sa-checkout">
          <div><div className="sa-sub">{chosen.length} product{chosen.length > 1 ? "s" : ""}, {itemCount} units</div><strong>{money(totals.total)}</strong></div>
          <button onClick={() => setReview(true)}>Review order</button>
        </div>
      )}

      <Sheet open={review} title="Review order" onClose={() => setReview(false)}>
        <div className="sa-review">
          <div className="sa-sub">For {customer.business_name}</div>
          {chosen.map((p) => (
            <div key={p.id} className="sa-line"><span>{p.product_name} <span className="sa-sub">x {qty[p.id]} {p.unit}</span></span><span>{money(qty[p.id] * Number(p.selling_price) * (1 - Number(p.discount_percent) / 100))}</span></div>
          ))}
          <hr />
          <div className="sa-line"><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>
          {totals.discount > 0 && <div className="sa-line"><span>Discount</span><span>- {money(totals.discount)}</span></div>}
          {totals.igst > 0 ? <div className="sa-line"><span>IGST</span><span>{money(totals.igst)}</span></div> : (
            <>
              <div className="sa-line"><span>CGST</span><span>{money(totals.cgst)}</span></div>
              <div className="sa-line"><span>SGST</span><span>{money(totals.sgst)}</span></div>
            </>
          )}
          {totals.roundOff !== 0 && <div className="sa-line"><span>Round off</span><span>{money(totals.roundOff)}</span></div>}
          <div className="sa-line total"><span>Total</span><span>{money(totals.total)}</span></div>
          <label className="field" style={{ marginTop: 12 }}>Note for the office (optional)<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <p className="sa-hint">Stock is checked again when the office approves. The customer gets the order on WhatsApp.</p>
          <button className="sa-wide" disabled={busy} onClick={placeOrder}>{busy ? (editId ? "Saving..." : "Placing order...") : editId ? "Save changes" : "Place order"}</button>
        </div>
      </Sheet>
    </>
  );
}

export default function NewOrderPage() {
  return <Suspense><NewOrder /></Suspense>;
}
