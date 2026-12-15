"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import AddPaymentForm from "@/components/AddPaymentForm";
import CustomerForm, { CustomerRow } from "@/components/CustomerForm";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { PageHead, Pagination, Stat, State } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { colorFor } from "@/lib/geo";
import { money } from "@/lib/format";

interface Customer extends CustomerRow {
  id: number;
  business_name: string;
  phone: string;
  is_active: boolean;
  total_outstanding: number;
  assigned_salesperson: { id: number; name: string } | null;
}
interface Data {
  customers: Customer[];
  users: { id: number; name: string }[];
  page: number;
  totalPages: number;
  total: number;
  stats: { totalCount: number; activeCount: number; owingCount: number; unassignedCount: number; totalDue: number };
}

type View = "all" | "owing" | "unassigned" | "hidden";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Customers() {
  const params = useSearchParams();
  const router = useRouter();
  const [salesperson, setSalesperson] = useState(params.get("salesperson") ?? "");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("all");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Data>("customers", {
    page,
    search: search.trim() || undefined,
    salesperson: salesperson || undefined,
    view: view === "all" ? undefined : view,
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<Customer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const rows = data?.customers ?? [];
  const s = data?.stats;
  const chips: [View, string][] = [
    ["all", `All (${s?.totalCount ?? 0})`], ["owing", `Owing (${s?.owingCount ?? 0})`],
    ["unassigned", `Not assigned (${s?.unassignedCount ?? 0})`], ["hidden", `Hidden (${(s?.totalCount ?? 0) - (s?.activeCount ?? 0)})`],
  ];
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  const setSearchReset = resetPage(setSearch);
  const setSalespersonReset = resetPage(setSalesperson);
  const setViewReset = resetPage(setView);

  async function patch(id: number, body: Record<string, unknown>) {
    setActionError(null);
    try {
      await api(`customers/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  const open = (c: Customer) => router.push(`/admin/customers/${c.id}`);

  return (
    <>
      <PageHead title="Customers" subtitle="Click a customer to see everything about them: payments, orders, visits and ledger.">
        <button onClick={() => setAdding(true)}>+ Add customer</button>
      </PageHead>
      {data && (
        <div className="grid">
          <Stat loading={!data} bubble icon="customers" label="Customers" value={s?.activeCount ?? 0} hint={(s?.totalCount ?? 0) > (s?.activeCount ?? 0) ? `${(s?.totalCount ?? 0) - (s?.activeCount ?? 0)} hidden` : "all active"} />
          <Stat loading={!data} bubble icon="alert" tone={(s?.totalDue ?? 0) > 0 ? "danger" : "ok"} label="Total outstanding" value={money(s?.totalDue ?? 0)} hint={`${s?.owingCount ?? 0} customers owe money`} />
          <Stat loading={!data} bubble icon="people" tone={s?.unassignedCount ? "warn" : "ok"} label="Not assigned" value={s?.unassignedCount ?? 0} hint="customers without a salesperson" />
        </div>
      )}
      <div className="filters">
        <label className="field grow">Search<input value={search} onChange={(e) => setSearchReset(e.target.value)} placeholder="Name, phone, town or contact" /></label>
        <label className="field">Salesperson
          <select value={salesperson} onChange={(e) => setSalespersonReset(e.target.value)}>
            <option value="">All</option>
            <option value="none">Not assigned</option>
            {data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <div className="chips">
          {chips.map(([id, label]) => <button key={id} className={view === id ? "on" : ""} onClick={() => setViewReset(id)}>{label}</button>)}
        </div>
      </div>

      <Modal open={adding} wide title="Add customer" onClose={() => setAdding(false)}>
        {data && <CustomerForm salespeople={data.users} onDone={() => { setAdding(false); setNotice("Customer added"); reload(); }} />}
      </Modal>
      <Modal open={editing !== null} wide title={editing ? `Edit ${editing.business_name}` : "Edit customer"} onClose={() => setEditing(null)}>
        {editing && <CustomerForm key={editing.id} customer={editing} salespeople={data?.users} onDone={() => { setEditing(null); setNotice("Customer saved"); reload(); }} />}
      </Modal>

      <State loading={loading && !data} error={error} label="Loading customers" />
      {actionError && <div className="error">{actionError}</div>}
      {notice && <div className="success">{notice}</div>}
      <Modal open={payFor !== null} wide title={payFor ? `Add payment: ${payFor.business_name}` : "Add payment"} onClose={() => setPayFor(null)}>
        {payFor && (
          <AddPaymentForm embedded customerId={payFor.id} onCancel={() => setPayFor(null)} onDone={(m) => { setPayFor(null); setNotice(m); reload(); }} />
        )}
      </Modal>

      <div className="cu-grid">
        {rows.map((c) => {
          const due = Number(c.total_outstanding);
          return (
            <div
              key={c.id}
              className={`cu-card${c.is_active ? "" : " off"}${due > 0 ? " owes" : ""}`}
              role="link"
              tabIndex={0}
              aria-label={`Open details of ${c.business_name}`}
              onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) open(c); }}
              onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) open(c); }}
            >
              <div className="cu-top">
                <span className="cu-avatar" style={{ background: colorFor(c.id) }}>{initials(c.business_name)}</span>
                <div className="cu-id">
                  <div className="cu-name" title={c.business_name}>{c.business_name}</div>
                  <div className="cu-sub">{[c.city, c.phone].filter(Boolean).join(" · ")}</div>
                </div>
                <div className={`cu-due${due > 0 ? " bad" : ""}`}>{due > 0 ? money(due) : "No dues"}</div>
              </div>
              <div className="cu-foot">
                <span className={`cu-rep${c.assigned_salesperson ? "" : " none"}`}>{c.assigned_salesperson ? c.assigned_salesperson.name : "Not assigned"}</span>
                <span className="cu-actions">
                  {due > 0 && <button className="pill-btn" onClick={() => { setNotice(null); setPayFor(c); }}>Add payment</button>}
                  <button type="button" className="icon-btn" aria-label="Edit customer" title="Edit" onClick={() => setEditing(c)}><Icon name="edit" /></button>
                  <button className="secondary pill-btn" onClick={() => patch(c.id, { isActive: !c.is_active })}>{c.is_active ? "Hide" : "Show"}</button>
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {rows.length === 0 && !loading && <div className="card empty">No customers found</div>}
      <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}

export default function CustomersPage() {
  return <Suspense><Customers /></Suspense>;
}
