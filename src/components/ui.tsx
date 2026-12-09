import Link from "next/link";
import { Icon } from "./icons";

export function State({ loading, error }: { loading: boolean; error: string | null }) {
  if (error) return <div className="error">{error}</div>;
  if (loading) return <div className="muted">Loading...</div>;
  return null;
}

export function Badge({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="muted">-</span>;
  return <span className={`badge ${value}`}>{value.replace(/_/g, " ")}</span>;
}

interface StatProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  /** Change versus the previous period, in percent. Null hides it. */
  delta?: number | null;
  icon?: string;
  /** Draws the icon inside a coloured circle (used for the highlighted summary cards). */
  bubble?: boolean;
  tone?: "danger" | "warn" | "ok";
  href?: string;
  danger?: boolean;
}

/** One KPI tile. Becomes a link when `href` is given. */
export function Stat({ label, value, hint, delta, icon, bubble, tone, href, danger }: StatProps) {
  const text = (
    <>
      <div className="label">{icon && !bubble && <Icon name={icon} className="icon" />}{label}</div>
      <div className="value">{value}</div>
      {delta != null && Number.isFinite(delta) && (
        <div className={`delta ${delta >= 0 ? "up" : "down"}`}>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(0)}% vs previous period</div>
      )}
      {hint && <div className="hint">{hint}</div>}
    </>
  );
  const body = bubble && icon
    ? <><span className="stat-bubble"><Icon name={icon} /></span><div className="stat-text">{text}</div></>
    : text;
  const cls = `stat${bubble ? " bubble" : ""}${tone || danger ? ` ${tone ?? "danger"}` : ""}`;
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function PageHead({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Skeleton({ height = 90 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} />;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** Previous/next pager for server-paginated tables. Hidden when everything fits on one page. */
export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="pagination">
      <button type="button" className="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="muted">Page {page} of {totalPages}</span>
      <button type="button" className="secondary" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  );
}
