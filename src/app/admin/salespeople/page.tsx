"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Modal } from "@/components/Modal";
import { Icon } from "@/components/icons";
import { PageHead, Stat, State } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { colorFor, timeAgo } from "@/lib/geo";
import { money } from "@/lib/format";

interface Person {
  id: number; name: string; phone: string; email: string | null; is_active: boolean; created_at: string;
  assigned_customers_aggregate: { aggregate: { count: number } };
  last_location: { recorded_at: string; is_online: boolean; battery_percent: number | null } | null;
}
interface Data {
  users: Person[];
  salesperson_daily_performance: { salesperson_id: number; orders_created: number; approved_value: number; visits: number }[];
}

type Filter = "all" | "online" | "offline" | "disabled";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const joined = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default function SalespeoplePage() {
  const router = useRouter();
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { data, error, loading, reload } = useApi<Data>("salespeople", { day }, 15000);
  const [form, setForm] = useState<"add" | Person | null>(null);
  const [resetFor, setResetFor] = useState<Person | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const people = data?.users ?? [];
  const today = new Map(data?.salesperson_daily_performance.map((p) => [p.salesperson_id, p]));
  const stateOf = (p: Person): Exclude<Filter, "all"> => (!p.is_active ? "disabled" : p.last_location?.is_online ? "online" : "offline");

  const active = people.filter((p) => p.is_active);
  const onlineCount = people.filter((p) => stateOf(p) === "online").length;
  const totals = (data?.salesperson_daily_performance ?? []).reduce(
    (t, p) => ({ orders: t.orders + Number(p.orders_created), value: t.value + Number(p.approved_value), visits: t.visits + Number(p.visits) }),
    { orders: 0, value: 0, visits: 0 },
  );

  const shown = people
    .filter((p) => filter === "all" || stateOf(p) === filter)
    .filter((p) => !search.trim() || `${p.name} ${p.phone} ${p.email ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const chips: [Filter, string][] = [
    ["all", `All (${people.length})`],
    ["online", `Online (${onlineCount})`],
    ["offline", `Offline (${active.length - onlineCount})`],
    ["disabled", `Disabled (${people.length - active.length})`],
  ];

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const person = form !== "add" ? form : null;
    const f = new FormData(e.currentTarget);
    const body: Record<string, unknown> = { name: f.get("name"), phone: f.get("phone"), email: f.get("email") };
    if (!person) body.password = f.get("password");
    setBusy(true);
    setFormError(null);
    try {
      const result = await api<{ emailSent?: boolean }>(person ? `salespeople/${person.id}` : "salespeople", { method: person ? "PATCH" : "POST", body: JSON.stringify(body) });
      setPageError(!person && body.email && !result.emailSent ? "Account created, but the welcome email could not be sent." : null);
      setForm(null);
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: number, body: Record<string, unknown>) {
    setPageError(null);
    try {
      await api(`salespeople/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      reload();
    } catch (err) {
      setPageError((err as Error).message);
    }
  }

  async function savePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetFor) return;
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    setBusy(true);
    setFormError(null);
    try {
      await api(`salespeople/${resetFor.id}`, { method: "PATCH", body: JSON.stringify({ password }) });
      setResetFor(null);
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Salespeople" subtitle="Live status, today's work and customers for each salesperson. Refreshes every 15 seconds.">
        <button onClick={() => { setFormError(null); setForm("add"); }}>+ Add salesperson</button>
      </PageHead>

      <div className="grid">
        <Stat loading={!data} bubble icon="people" label="Salespeople" value={active.length} hint={people.length > active.length ? `${people.length - active.length} disabled` : "all active"} />
        <Stat loading={!data} bubble icon="map" tone={onlineCount > 0 ? "ok" : undefined} label="Online now" value={`${onlineCount} / ${active.length}`} hint="sharing their location" />
        <Stat loading={!data} bubble icon="orders" label="Orders today" value={totals.orders} />
        <Stat loading={!data} bubble icon="wallet" tone="ok" label="Approved sales today" value={money(totals.value)} />
        <Stat loading={!data} bubble icon="customers" label="Customer visits today" value={totals.visits} />
      </div>

      <div className="filters">
        <label className="field grow">Search<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone or email" /></label>
        <div className="chips">
          {chips.map(([id, label]) => <button key={id} className={filter === id ? "on" : ""} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      </div>

      {pageError && <div className="error">{pageError}</div>}
      <State loading={loading && !data} error={error} label="Loading salespeople" />

      <div className="sp-grid">
        {shown.map((p) => {
          const t = today.get(p.id);
          const state = stateOf(p);
          const customers = p.assigned_customers_aggregate.aggregate.count;
          const visits = Number(t?.visits ?? 0);
          const pct = customers > 0 ? Math.min(100, Math.round((visits / customers) * 100)) : 0;
          const battery = p.last_location?.battery_percent;
          return (
            <div
              key={p.id}
              className={`sp-card clickable ${state}`}
              role="link"
              tabIndex={0}
              aria-label={`Open details of ${p.name}`}
              onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) router.push(`/admin/salespeople/${p.id}`); }}
              onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) router.push(`/admin/salespeople/${p.id}`); }}
            >
              <div className="sp-head">
                <span className="sp-avatar" style={{ background: colorFor(p.id) }}>{initials(p.name)}<i className={`sp-dot ${state}`} /></span>
                <div className="sp-id">
                  <div className="sp-name">{p.name}</div>
                  <div className="sp-sub">{p.phone}</div>
                  {p.email && <div className="sp-sub">{p.email}</div>}
                </div>
                <span className={`sp-chip ${state}`}>{state}</span>
              </div>

              <div className="sp-loc">
                {p.last_location
                  ? <>Last seen {timeAgo(p.last_location.recorded_at)}{battery != null && <> &middot; <span className={battery < 20 ? "low" : undefined}>battery {battery}%</span></>}</>
                  : "Never tracked"}
                <span className="sp-joined">Joined {joined(p.created_at)}</span>
              </div>

              <div className="sp-metrics">
                <div><b>{customers}</b><span>Customers</span></div>
                <div><b>{t?.orders_created ?? 0}</b><span>Orders today</span></div>
                <div><b>{money(t?.approved_value ?? 0)}</b><span>Sales today</span></div>
                <div><b>{visits}</b><span>Visits today</span></div>
              </div>

              <div className="sp-progress" title={`${visits} visits for ${customers} assigned customers`}>
                <div className="sp-progress-top"><span>Visit progress today</span><span>{visits} / {customers}</span></div>
                <div className="sp-track"><div className="sp-fill" style={{ width: `${pct}%` }} /></div>
              </div>

              <div className="sp-actions">
                <Link className="button pill-btn" href={`/admin/salespeople/${p.id}`}>View details</Link>
                <Link className="button secondary pill-btn" href={`/admin/tracking/${p.id}`}>Location history</Link>
                <button type="button" className="icon-btn" aria-label="Edit salesperson" title="Edit" onClick={() => { setFormError(null); setForm(p); }}><Icon name="edit" /></button>
                <button type="button" className="icon-btn" aria-label="Reset password" title="Reset password" onClick={() => { setFormError(null); setResetFor(p); }}><Icon name="key" /></button>
                <button className="secondary pill-btn" onClick={() => patch(p.id, { isActive: !p.is_active })}>{p.is_active ? "Disable" : "Enable"}</button>
              </div>
            </div>
          );
        })}
      </div>
      {data && shown.length === 0 && <div className="card empty">{people.length === 0 ? "No salespeople yet. Click + Add salesperson." : "No salespeople match."}</div>}

      <Modal open={form !== null} title={form === "add" ? "Add salesperson" : "Edit salesperson"} onClose={() => setForm(null)}>
        {form !== null && (
          <form onSubmit={save} key={form === "add" ? "add" : form.id}>
            <div className="form-grid">
              <label className="field">Name<input name="name" required defaultValue={form === "add" ? "" : form.name} /></label>
              <label className="field">Phone (login)<input name="phone" required defaultValue={form === "add" ? "" : form.phone} /></label>
              <label className="field span-2">Email (optional)<input name="email" type="email" defaultValue={form === "add" ? "" : form.email ?? ""} /></label>
              {form === "add" && <label className="field span-2">Password<input name="password" type="password" minLength={8} required autoComplete="new-password" /><span className="form-hint">At least 8 characters. The salesperson logs in with the phone number and this password.</span></label>}
            </div>
            {formError && <div className="error">{formError}</div>}
            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setForm(null)}>Cancel</button>
              <button disabled={busy}>{busy ? "Saving..." : form === "add" ? "Create" : "Save"}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={resetFor !== null} title={resetFor ? `Reset password: ${resetFor.name}` : "Reset password"} onClose={() => setResetFor(null)}>
        {resetFor && (
          <form onSubmit={savePassword}>
            <label className="field">New password<input name="password" type="password" minLength={8} required autoComplete="new-password" /><span className="form-hint">At least 8 characters.</span></label>
            {formError && <div className="error">{formError}</div>}
            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setResetFor(null)}>Cancel</button>
              <button disabled={busy}>{busy ? "Saving..." : "Set password"}</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
