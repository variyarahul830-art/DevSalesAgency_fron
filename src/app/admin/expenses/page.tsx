"use client";

import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { Empty, PageHead, SkeletonRows, State } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { addDays, istToday, shortDate } from "@/lib/dates";
import { dateOnly, money } from "@/lib/format";

interface Category { id: number; name: string }
interface Expense { id: number; expense_date: string; category: Category; amount: number; note: string | null }
interface CategoryTotal extends Category { count: number; amount: number }
interface Data {
  expense_categories: Category[];
  expenses: Expense[];
  total: number;
  amount: number;
  byCategory: CategoryTotal[];
}

const PAGE_SIZE = 20;
const SAVED_KEY = "adminExpenseFilters";

type Period = "today" | "yesterday" | "7d" | "month" | "lastMonth" | "all" | "custom";
const PERIODS: [Period, string][] = [
  ["today", "Today"], ["yesterday", "Yesterday"], ["7d", "Last 7 days"], ["month", "This month"],
  ["lastMonth", "Last month"], ["all", "All time"], ["custom", "Custom"],
];

function rangeFor(period: Period, today: string): { from: string; to: string } {
  const monthStart = `${today.slice(0, 8)}01`;
  switch (period) {
    case "today": return { from: today, to: today };
    case "yesterday": return { from: addDays(today, -1), to: addDays(today, -1) };
    case "7d": return { from: addDays(today, -6), to: today };
    case "month": return { from: monthStart, to: today };
    case "lastMonth": {
      const lastDay = addDays(monthStart, -1);
      return { from: `${lastDay.slice(0, 8)}01`, to: lastDay };
    }
    default: return { from: "", to: "" };
  }
}

/** Popup to add or edit one expense. Category is picked with one tap; date has Today / Yesterday shortcuts. */
function ExpenseForm({ expense, categories, onSaved, onClose }: {
  expense: Expense | null; categories: Category[]; onSaved: (message: string) => void; onClose: () => void;
}) {
  const today = istToday();
  const [category, setCategory] = useState(expense ? String(expense.category.id) : "");
  const [newCategory, setNewCategory] = useState("");
  const [date, setDate] = useState(expense?.expense_date ?? today);
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [note, setNote] = useState(expense?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!category) return setError("Pick a category");
    setBusy(true);
    setError(null);
    try {
      await api("expenses", {
        method: expense ? "PATCH" : "POST",
        body: JSON.stringify({
          id: expense?.id, date, amount, note,
          categoryId: category === "new" ? undefined : category,
          newCategory: category === "new" ? newCategory.trim() : undefined,
        }),
      });
      onSaved(expense ? "Expense updated" : `Expense of ${money(Number(amount))} added`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="exp-form">
      <div className="field">
        <span>Category</span>
        <div className="chips exp-cat-pick">
          {categories.map((c) => (
            <button type="button" key={c.id} className={category === String(c.id) ? "on" : ""} onClick={() => setCategory(String(c.id))}>{c.name}</button>
          ))}
          <button type="button" className={category === "new" ? "on" : ""} onClick={() => setCategory("new")}>+ New</button>
        </div>
      </div>
      {category === "new" && (
        <label className="field">New category name<input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} required maxLength={80} placeholder="e.g. Electricity" /></label>
      )}
      <label className="field">Amount (₹)
        <input className="exp-amount" value={amount} onChange={(e) => setAmount(e.target.value)} required type="number" inputMode="decimal" step="0.01" min="0.01" max="9999999999.99" placeholder="0.00" />
      </label>
      <div className="field">
        <span>Date</span>
        <div className="exp-date-row">
          <div className="chips">
            <button type="button" className={date === today ? "on" : ""} onClick={() => setDate(today)}>Today</button>
            <button type="button" className={date === addDays(today, -1) ? "on" : ""} onClick={() => setDate(addDays(today, -1))}>Yesterday</button>
          </div>
          <input type="date" value={date} max={today} required onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <label className="field">Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="What was it for?" /></label>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ gap: 10 }}>
        <button disabled={busy}>{busy ? "Saving..." : expense ? "Save changes" : "Add expense"}</button>
        <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

function Expenses() {
  const urlParams = useSearchParams();
  const today = istToday();
  // Filters come from the address (e.g. the dashboard's link), or else from the last visit.
  const [params] = useState(() => {
    if (urlParams.toString()) return new URLSearchParams(urlParams.toString());
    try { return new URLSearchParams(sessionStorage.getItem(SAVED_KEY) ?? ""); } catch { return new URLSearchParams(); }
  });
  const [period, setPeriodState] = useState<Period>(() => {
    const p = params.get("period") as Period | null;
    if (p && PERIODS.some(([v]) => v === p)) return p;
    return params.get("from") || params.get("to") ? "custom" : "month";
  });
  const [from, setFrom] = useState(params.get("from") ?? today);
  const [to, setTo] = useState(params.get("to") ?? today);
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const range = period === "custom" ? { from, to } : rangeFor(period, today);
  const { data, error, loading, reload } = useApi<Data>("expenses", {
    from: range.from || undefined, to: range.to || undefined, category: category || undefined, page: page + 1, pageSize: PAGE_SIZE,
  });

  useEffect(() => {
    const q = new URLSearchParams({ period });
    if (period === "custom") { q.set("from", from); q.set("to", to); }
    if (category) q.set("category", category);
    window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
    try { sessionStorage.setItem(SAVED_KEY, q.toString()); } catch {}
  }, [period, from, to, category]);

  const setPeriod = (p: Period) => { setPeriodState(p); setPage(0); };
  const pickCategory = (id: string) => { setCategory(category === id ? "" : id); setPage(0); };

  const cats = data?.byCategory ?? [];
  const periodTotal = cats.reduce((t, c) => t + c.amount, 0);
  const periodCount = cats.reduce((t, c) => t + c.count, 0);
  const selected = cats.find((c) => String(c.id) === category);
  const periodLabel = period === "all" ? "All time"
    : range.from === range.to ? shortDate(range.from)
    : `${shortDate(range.from)} to ${shortDate(range.to)}`;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  async function remove(row: Expense) {
    if (!window.confirm(`Delete this expense?\n\n${row.category.name} - ${money(row.amount)} on ${dateOnly(row.expense_date)}`)) return;
    setActionError(null);
    try {
      await api(`expenses?id=${row.id}`, { method: "DELETE" });
      setNotice("Expense deleted");
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  return (
    <>
      <PageHead title="Expenses" subtitle="What the business spent, by category.">
        <button disabled={!data} onClick={() => { setNotice(""); setEditing("new"); }}><Icon name="plus" /> Add expense</button>
      </PageHead>

      <div className="chips exp-periods">
        {PERIODS.map(([p, label]) => <button key={p} className={period === p ? "on" : ""} onClick={() => setPeriod(p)}>{label}</button>)}
      </div>
      {period === "custom" && (
        <div className="filters">
          <label className="field">From<input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(0); }} /></label>
          <label className="field">To<input type="date" value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value); setPage(0); }} /></label>
        </div>
      )}

      {notice && <div className="success" role="status">{notice}</div>}
      {actionError && <div className="error">{actionError}</div>}
      <State loading={false} error={error} />

      {/* Total for the period, then one card per category. Tap a card to see only that category. */}
      <div className="exp-summary">
        <button type="button" className={`exp-total${category === "" ? " on" : ""}`} onClick={() => pickCategory("")}>
          <span className="exp-total-label">Total spent &middot; {periodLabel}</span>
          <strong>{data ? money(periodTotal) : <span className="skeleton-value" />}</strong>
          <span className="muted">{periodCount} expense{periodCount === 1 ? "" : "s"}{category ? " · tap to show all" : ""}</span>
        </button>
        <div className="exp-cards">
          {cats.map((c) => {
            const share = periodTotal ? Math.round((c.amount / periodTotal) * 100) : 0;
            return (
              <button type="button" key={c.id} className={`exp-card${category === String(c.id) ? " on" : ""}`} onClick={() => pickCategory(String(c.id))}>
                <span className="exp-card-name">{c.name}</span>
                <strong>{money(c.amount)}</strong>
                <span className="exp-bar"><span style={{ width: `${share}%` }} /></span>
                <span className="muted">{c.count} item{c.count === 1 ? "" : "s"} &middot; {share}%</span>
              </button>
            );
          })}
          {data && cats.length === 0 && <div className="exp-card empty">No expenses in this period</div>}
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <h2>{selected ? `${selected.name} expenses` : "All expenses"}</h2>
          <span className="muted">{data ? `${data.total} item${data.total === 1 ? "" : "s"}, ${money(data.amount)}` : ""}</span>
        </div>
        {!data && !error && <SkeletonRows cols={5} />}
        {data && (data.expenses.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Category</th><th>Note</th><th className="num">Amount</th><th /></tr></thead>
              <tbody>
                {data.expenses.map((row) => (
                  <tr key={row.id}>
                    <td>{dateOnly(row.expense_date)}</td>
                    <td><span className="exp-tag">{row.category.name}</span></td>
                    <td>{row.note ?? <span className="muted">-</span>}</td>
                    <td className="num"><strong>{money(row.amount)}</strong></td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>
                      <button type="button" className="icon-btn" aria-label="Edit expense" title="Edit" onClick={() => { setNotice(""); setEditing(row); }}><Icon name="edit" /></button>{" "}
                      <button type="button" className="icon-btn danger" aria-label="Delete expense" title="Delete" onClick={() => remove(row)}><Icon name="trash" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No expenses here. Tap <strong>Add expense</strong> to record one.</Empty>)}
        {data && totalPages > 1 && (
          <nav aria-label="Expense pages" className="row-actions">
            <button className="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {totalPages}</span>
            <button className="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        )}
        {loading && data && <span className="muted">Updating...</span>}
      </div>

      <Modal open={editing !== null} title={editing === "new" ? "Add expense" : "Edit expense"} onClose={() => setEditing(null)}>
        {editing !== null && data && (
          <ExpenseForm
            key={editing === "new" ? "new" : editing.id}
            expense={editing === "new" ? null : editing}
            categories={data.expense_categories}
            onClose={() => setEditing(null)}
            onSaved={(message) => { setEditing(null); setNotice(message); reload(); }}
          />
        )}
      </Modal>
    </>
  );
}

export default function ExpensesPage() {
  return <Suspense fallback={<State loading error={null} label="Loading expenses" />}><Expenses /></Suspense>;
}
