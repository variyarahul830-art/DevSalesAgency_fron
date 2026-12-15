"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { State } from "@/components/ui";
import { api, useApi } from "@/lib/api";

interface Data {
  purchase_bills_by_pk: {
    id: number; status: string; supplier_id: number | null; bill_number: string | null; bill_date: string | null; file_path: string;
    items: { id: number; raw_text: string; product_id: number | null; quantity: number | null; match_source: string | null }[];
  } | null;
  suppliers: { id: number; name: string }[];
  products: { id: number; sku: string; product_name: string; unit: string }[];
}

interface Item { rawText: string; productId: number | null; quantity: string; matchSource: string | null }

export default function PurchaseReviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Data>(`purchases/${id}`);
  const bill = data?.purchase_bills_by_pk;
  const draft = bill?.status === "draft";

  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Copy the loaded bill into the editable form once.
  useEffect(() => {
    if (!bill) return;
    setSupplierId(bill.supplier_id ? String(bill.supplier_id) : "");
    setBillNumber(bill.bill_number ?? "");
    setBillDate(bill.bill_date ?? "");
    setItems(bill.items.map((i) => ({ rawText: i.raw_text, productId: i.product_id, quantity: i.quantity != null ? String(i.quantity) : "", matchSource: i.match_source })));
  }, [bill]);

  const setItem = (index: number, patch: Partial<Item>) => setItems(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  async function save(): Promise<boolean> {
    setActionError(null);
    try {
      await api(`purchases/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          supplierId: supplierId ? Number(supplierId) : undefined,
          supplierName: supplierId ? undefined : supplierName,
          billNumber, billDate,
          items: items.map((i) => ({ rawText: i.rawText, productId: i.productId, quantity: i.quantity })),
        }),
      });
      return true;
    } catch (e) {
      setActionError((e as Error).message);
      return false;
    }
  }

  async function saveDraft() {
    setBusy(true);
    setMessage(null);
    if (await save()) {
      setMessage("Saved");
      reload();
    }
    setBusy(false);
  }

  function attemptConfirm() {
    setShowErrors(true);
    const incomplete = items.length === 0 || items.some((it) => !it.productId || !it.quantity || Number(it.quantity) <= 0);
    if (incomplete) {
      setActionError("Pick a product and enter a quantity for every row.");
      return;
    }
    setActionError(null);
    setConfirmOpen(true);
  }

  async function confirmBill() {
    setConfirmOpen(false);
    setBusy(true);
    setMessage(null);
    if (await save()) {
      try {
        await api(`purchases/${id}/confirm`, { method: "POST" });
        router.push("/admin/purchases");
        return;
      } catch (e) {
        setActionError((e as Error).message);
      }
    }
    setBusy(false);
  }

  const isPdf = bill?.file_path.toLowerCase().endsWith(".pdf");
  const fileUrl = `/backend/purchases/${id}/file`;

  return (
    <>
      <p><Link href="/admin/purchases">&larr; Purchase Order</Link></p>
      <State loading={loading && !data} error={error} label="Loading purchase bill" />
      {bill && (
        <>
          <h1>Bill review {draft ? "" : "(confirmed)"}</h1>
          {message && <div style={{ color: "var(--ok)" }}>{message}</div>}
          {actionError && <div className="error">{actionError}</div>}

          <div className="two purchase-layout">
            <div className="card bill-preview">
              {isPdf ? <iframe src={fileUrl} style={{ width: "100%", height: "100%", border: 0 }} title="Bill" /> : <img src={fileUrl} alt="Bill" style={{ width: "100%" }} />}
            </div>

            <div className="card">
              <div className="row">
                <label className="field">Supplier
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} disabled={!draft}>
                    <option value="">New supplier...</option>
                    {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                {!supplierId && <label className="field">New supplier name<input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} /></label>}
                <label className="field">Bill number<input value={billNumber} onChange={(e) => setBillNumber(e.target.value)} disabled={!draft} /></label>
                <label className="field">Bill date<input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} disabled={!draft} /></label>
              </div>
              <p className="muted">Check every row and pick the matching product. The name on the bill is remembered for this supplier, so next time it is matched automatically.</p>

              <div className="table-wrap">
                <table className="purchase-items-table">
                  <colgroup><col style={{ width: "36%" }} /><col style={{ width: "44%" }} /><col style={{ width: "13%" }} /><col style={{ width: "7%" }} /></colgroup>
                  <thead><tr><th>Product name on the bill</th><th>Our product</th><th className="num">Quantity</th><th></th></tr></thead>
                  <tbody>
                    {items.map((it, i) => (
                      <tr key={i}>
                        <td><input value={it.rawText} onChange={(e) => setItem(i, { rawText: e.target.value })} disabled={!draft} /></td>
                        <td>
                          <select value={it.productId ?? ""} onChange={(e) => setItem(i, { productId: e.target.value ? Number(e.target.value) : null, matchSource: "manual" })} disabled={!draft} style={showErrors && !it.productId ? { borderColor: "var(--danger)" } : undefined}>
                            <option value="">Choose product...</option>
                            {data.products.map((p) => <option key={p.id} value={p.id}>{p.sku} - {p.product_name}</option>)}
                          </select>
                          {it.matchSource && it.matchSource !== "manual" && <div className="muted">auto-matched ({it.matchSource})</div>}
                        </td>
                        <td className="num"><input type="number" step="0.001" min="0" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} disabled={!draft} style={showErrors && !(it.quantity && Number(it.quantity) > 0) ? { borderColor: "var(--danger)" } : undefined} /></td>
                        <td>{draft && <button type="button" className="icon-btn danger" aria-label="Remove row" onClick={() => setItems(items.filter((_, n) => n !== i))}><Icon name="trash" /></button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {draft && (
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="secondary" onClick={() => setItems([...items, { rawText: "", productId: null, quantity: "", matchSource: null }])}>Add row</button>
                  <button className="secondary" disabled={busy} onClick={saveDraft}>Save draft</button>
                  <button disabled={busy} onClick={attemptConfirm}>Confirm and add to stock</button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <Modal open={confirmOpen} title="Confirm this bill?" onClose={() => setConfirmOpen(false)}>
        <p>Stock will be increased and this cannot be undone.</p>
        <div className="modal-foot">
          <button type="button" className="secondary" onClick={() => setConfirmOpen(false)}>Cancel</button>
          <button disabled={busy} onClick={confirmBill}>{busy ? "Confirming..." : "Confirm and add to stock"}</button>
        </div>
      </Modal>
    </>
  );
}
