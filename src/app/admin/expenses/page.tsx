"use client";

import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { Empty, PageHead, State } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { istToday } from "@/lib/dates";
import { dateOnly, money } from "@/lib/format";

interface Expense {
  id: number;
  expense_date: string;
  category: { id: number; name: string };
  amount: number;
  note: string | null;
}

interface Data {
  expense_categories: Expense["category"][];
  expenses: Expense[];
  total: number;
  amount: number;
}

const PAGE_SIZE = 10;

function ExpenseForm({ expense, categories, onSaved, onCancel }: {
  expense: Expense | null; categories: Expense["category"][]; onSaved: () => void; onCancel: () => void;
}) {
  const [category, setCategory] = useState(String(expense?.category.id ?? ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("expenses", {
        method: expense ? "PATCH" : "POST",
        body: JSON.stringify({ ...Object.fromEntries(fields), id: expense?.id, categoryId: category }),
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="card" onSubmit={submit}>
    <h2>{expense ? "Edit expense" : "Add expense"}</h2>
    <div className="row">
      <label className="field">Date<input name="date" type="date" required defaultValue={expense?.expense_date ?? istToday()} /></label>
      <label className="field">Category<select required value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">Select category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        <option value="new">+ New category</option>
      </select></label>
      {category === "new" && <label className="field">New category name<input name="newCategory" required maxLength={80} /></label>}
      <label className="field">Amount (INR)<input name="amount" required type="number" step="0.01" min="0.01" max="9999999999.99" defaultValue={expense?.amount} /></label>
      <label className="field">Note (optional)<input name="note" maxLength={300} defaultValue={expense?.note ?? ""} /></label>
      <button disabled={busy}>{busy ? "Saving..." : "Save expense"}</button>
      <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
    {error && <State error={error} loading={false} />}
  </form>;
}

function Expenses({ initialFrom, initialTo }: { initialFrom: string; initialTo: string }) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const { data, error, loading, reload } = useApi<Data>("expenses", { from, to, category, page: page + 1, pageSize: PAGE_SIZE });
  const total = data?.total ?? 0;
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [notice, setNotice] = useState("");
  function open(value: Expense | "new") { setNotice(""); setEditing(value); }

  return <>
    <PageHead title="Expenses" subtitle="Record and review business spending.">
      <button disabled={!data || editing !== null} onClick={() => open("new")}>+ Add expense</button>
    </PageHead>
    {notice && <p role="status">{notice}</p>}
    {editing && data && <ExpenseForm key={editing === "new" ? "new" : editing.id}
      expense={editing === "new" ? null : editing} categories={data.expense_categories}
      onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice("Expense saved."); if (page) setPage(0); else reload(); }} />}
    <div className="filters">
      <label className="field">From<input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(0); }} /></label>
      <label className="field">To<input type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPage(0); }} /></label>
      <label className="field">Category<select value={category} onChange={(e) => { setCategory(e.target.value); setPage(0); }}>
        <option value="">All categories</option>
        {data?.expense_categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
    </div>
    <State loading={loading} error={error} label="Loading expenses" />
    {data && !error && !loading && <div className="card">
      <div className="card-title"><h2>Total expenses</h2><strong>{money(data.amount)}</strong></div>
      {data.expenses.length ? <div className="table-wrap"><table>
        <thead><tr><th>Date</th><th>Category</th><th>Amount</th><th>Note</th><th>Action</th></tr></thead>
        <tbody>{data.expenses.map((row) => <tr key={row.id}>
          <td>{dateOnly(row.expense_date)}</td><td>{row.category.name}</td><td>{money(row.amount)}</td><td>{row.note ?? "-"}</td>
          <td><button disabled={editing !== null} onClick={() => open(row)}>Edit</button></td>
        </tr>)}</tbody>
      </table></div> : <Empty>No expenses match these filters.</Empty>}
      {(total > PAGE_SIZE || page > 0) && <nav aria-label="Expense pages" className="row-actions">
        <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
        <button disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </div>}
  </>;
}

function ExpensePeriod() {
  const params = useSearchParams();
  const today = istToday();
  const from = params.get("from") ?? `${today.slice(0, 8)}01`;
  const to = params.get("to") ?? today;
  return <Expenses key={`${from}:${to}`} initialFrom={from} initialTo={to} />;
}

export default function ExpensesPage() {
  return <Suspense fallback={<State loading error={null} label="Loading expenses" />}><ExpensePeriod /></Suspense>;
}
