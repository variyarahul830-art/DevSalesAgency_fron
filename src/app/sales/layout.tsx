"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { TrackerProvider, useTracker } from "@/components/TrackerProvider";
import { api } from "@/lib/api";

const tabs = [
  { href: "/sales", label: "Home", icon: "home" },
  { href: "/sales/customers", label: "Customers", icon: "customers" },
  { href: "/sales/orders/new", label: "New order", icon: "plus", highlight: true },
  { href: "/sales/orders", label: "Orders", icon: "orders" },
];

function greeting() {
  const hour = Number(new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { tracking, stop } = useTracker();
  const [name, setName] = useState("");

  useEffect(() => {
    api<{ user: { name: string } }>("auth/me").then((r) => setName(r.user.name)).catch(() => {});
  }, []);

  async function logout() {
    if (tracking && !window.confirm("Tracking is on. Log out and stop tracking?")) return;
    if (tracking) await stop();
    await fetch("/api/session/logout", { method: "POST" });
    router.replace("/login");
  }

  const active = (href: string) =>
    href === "/sales" ? pathname === href : href === "/sales/orders" ? pathname === href || /^\/sales\/orders\/\d+/.test(pathname) : pathname.startsWith(href);

  return (
    <div className="sa">
      <header className="sa-bar">
        <div>
          <div className="sa-bar-small">{greeting()}</div>
          <div className="sa-bar-name">{name || "..."}</div>
        </div>
        <div className="sa-bar-right">
          <Link href="/sales" className={`sa-pill${tracking ? " on" : ""}`}><span className="sa-dot" />{tracking ? "Online" : "Offline"}</Link>
          <button className="sa-icon-btn light" onClick={logout} aria-label="Log out"><Icon name="logout" /></button>
        </div>
      </header>
      <main className="sa-main">{children}</main>
      <nav className="sa-tabs">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={`${active(t.href) ? "active" : ""}${t.highlight ? " fab" : ""}`}>
            <span className="sa-tab-icon"><Icon name={t.icon} /></span>
            <span>{t.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

export default function SalesLayout({ children }: { children: React.ReactNode }) {
  return <TrackerProvider><Shell>{children}</Shell></TrackerProvider>;
}
