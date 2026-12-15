import Link from "next/link";
import { Icon } from "./icons";

interface StateProps {
  loading: boolean;
  error: string | null;
  /** Text shown while loading, e.g. "Loading orders". */
  label?: string;
  /** Small inline pill instead of the full loader card (for pages that also show skeleton rows). */
  compact?: boolean;
}

/** Error message, or a loading indicator while `loading` is true. */
export function State({ loading, error, label, compact }: StateProps) {
  if (error) return <div className="error">{error}</div>;
  if (loading) return compact ? <LoadingPill label={label} /> : <Loader label={label} />;
  return null;
}

/** Animated gradient ring. */
export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="spinner-ring" style={{ width: size, height: size }} aria-hidden="true" />;
}

/** Full loader card: spinning ring, label, indeterminate bar and shimmering placeholder lines. */
export function Loader({ label = "Loading data", lines = 3 }: { label?: string; lines?: number }) {
  return (
    <div className="loader-card" role="status" aria-live="polite">
      <div className="loader-head">
        <span className="loader-orb"><Spinner size={30} /></span>
        <div>
          <div className="loader-title">{label}<span className="loader-dots" /></div>
          <div className="loader-sub">Fetching the latest data, just a moment</div>
        </div>
      </div>
      <div className="loader-track"><span /></div>
      <div className="loader-lines">
        {Array.from({ length: lines }).map((_, i) => (
          <span key={i} className="skeleton" style={{ width: `${94 - i * 16}%`, animationDelay: `${i * 0.12}s` }} />
        ))}
      </div>
    </div>
  );
}

/** Small "Updating..." pill, used while a page refreshes data it already shows. */
export function LoadingPill({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading-pill" role="status" aria-live="polite">
      <Spinner size={14} />
      {label}<span className="loader-dots" />
    </div>
  );
}

/** Shimmering placeholder rows for a table body while its first page of data loads. */
export function SkeletonRows({ cols, rows = 6 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="skeleton-row" aria-hidden="true">
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c}>
              <span className="skeleton" style={{ width: `${55 + ((r * 7 + c * 13) % 40)}%`, animationDelay: `${(r + c) * 0.05}s` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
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
  /** Shows a shimmering placeholder instead of the value (data not loaded yet). */
  loading?: boolean;
}

/** One KPI tile. Becomes a link when `href` is given. */
export function Stat({ label, value, hint, delta, icon, bubble, tone, href, danger, loading }: StatProps) {
  const text = (
    <>
      <div className="label">{icon && !bubble && <Icon name={icon} className="icon" />}{label}</div>
      {loading ? (
        <div className="value"><span className="skeleton skeleton-value" aria-label="Loading" /></div>
      ) : (
        <>
          <div className="value">{value}</div>
          {delta != null && Number.isFinite(delta) && (
            <div className={`delta ${delta >= 0 ? "up" : "down"}`}>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(0)}% vs previous period</div>
          )}
          {hint && <div className="hint">{hint}</div>}
        </>
      )}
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
