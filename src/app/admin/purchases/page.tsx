"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Badge, Pagination, SkeletonRows, State } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { dateTime } from "@/lib/format";

interface Bill {
  id: number; bill_number: string | null; bill_date: string | null; status: string; created_at: string;
  supplier: { name: string } | null; uploaded_by_user: { name: string };
  items_aggregate: { aggregate: { count: number } };
}
interface Data { purchase_bills: Bill[]; page: number; totalPages: number }

const STEPS = ["Uploading the bill", "Reading the text on the page", "AI is picking product names and quantities", "Matching items to your products"];

export default function PurchasesPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const { data, error, loading } = useApi<Data>("purchases", { page });
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; pdf: boolean; name: string } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Seconds counter drives which progress step is highlighted while the bill is being read.
  useEffect(() => {
    if (!busy) return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  const step = seconds < 3 ? 0 : seconds < 15 ? 1 : seconds < 120 ? 2 : 3;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPreview(file ? { url: URL.createObjectURL(file), pdf: file.type === "application/pdf" || /\.pdf$/i.test(file.name), name: file.name } : null);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !fileInput.current) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.current.files = dt.files;
    setPreview({ url: URL.createObjectURL(file), pdf: file.type === "application/pdf" || /\.pdf$/i.test(file.name), name: file.name });
  }

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fileInput.current?.files?.length) { setUploadError("Choose a bill file first"); return; }
    setBusy(true);
    setUploadError(null);
    try {
      const res = await api<{ bill: { id: number } }>("purchases/upload", { method: "POST", body: new FormData(e.currentTarget) });
      router.push(`/admin/purchases/${res.bill.id}`);
    } catch (err) {
      setUploadError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Purchase Order</h1>
      <p className="muted">Upload a supplier bill. It is read automatically, you check the items, and stock goes up only after you confirm.</p>

      <form className="card row upload-card" onSubmit={upload}>
        <div
          className={`upload-dropzone${dragOver ? " drag-over" : ""}${preview ? " has-file" : ""}`}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input ref={fileInput} name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp" disabled={busy} onChange={pick} />
          <span className="upload-icon"><Icon name="upload" /></span>
          {preview ? (
            <>
              <strong>{preview.name}</strong>
              <span className="muted">Click or drop to choose a different file</span>
            </>
          ) : (
            <>
              <strong>Drag &amp; drop a bill here, or click to browse</strong>
              <span className="muted">PDF or photo, up to 10 MB</span>
            </>
          )}
        </div>
        <button disabled={busy || !preview}>{busy ? "Reading bill..." : "Upload and read bill"}</button>
        {uploadError && <div className="error">{uploadError}</div>}
      </form>

      {preview && (
        <div className="card scan-card">
          <div className={`scan-box${busy ? " scanning" : ""}`}>
            {preview.pdf
              ? <iframe src={`${preview.url}#toolbar=0&navpanes=0&scrollbar=0`} title="Bill preview" />
              : <img src={preview.url} alt="Bill preview" />}
            {busy && (<><div className="scan-tint" /><div className="scan-beam" /><span className="scan-corner tl" /><span className="scan-corner tr" /><span className="scan-corner bl" /><span className="scan-corner br" /></>)}
          </div>
          <div className="scan-side">
            <strong>{preview.name}</strong>
            {busy ? (
              <>
                <p className="muted" style={{ margin: "4px 0 12px" }}>Reading your bill, {seconds}s. This can take a minute or two, please keep this page open.</p>
                <ol className="scan-steps">
                  {STEPS.map((label, i) => (
                    <li key={label} className={i < step ? "done" : i === step ? "now" : ""}><span className="dot" />{label}{i === step && <span className="dots" />}</li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="muted">Ready. Click "Upload and read bill" to read this bill.</p>
            )}
          </div>
        </div>
      )}

      <State loading={loading} error={error} label="Loading purchase bills" compact />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Uploaded</th><th>Supplier</th><th>Bill no.</th><th>Bill date</th><th className="num">Items</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data?.purchase_bills.map((b) => (
              <tr key={b.id}>
                <td>{dateTime(b.created_at)}</td>
                <td>{b.supplier?.name ?? "-"}</td>
                <td>{b.bill_number ?? "-"}</td>
                <td>{b.bill_date ?? "-"}</td>
                <td className="num">{b.items_aggregate.aggregate.count}</td>
                <td><Badge value={b.status === "confirmed" ? "approved" : "pending"} /> {b.status}</td>
                <td className="row-actions">
                  <Link href={`/admin/purchases/${b.id}`} className="icon-btn" aria-label={b.status === "draft" ? "Review bill" : "View bill"} title={b.status === "draft" ? "Review" : "View"}>
                    <Icon name={b.status === "draft" ? "edit" : "eye"} />
                  </Link>
                </td>
              </tr>
            ))}
            {!data && !error && <SkeletonRows cols={7} />}
            {data?.purchase_bills.length === 0 && <tr><td colSpan={7} className="muted">No bills yet</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}
