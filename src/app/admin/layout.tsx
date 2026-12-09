"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";

const groups = [
  { title: "Overview", links: [{ href: "/admin", label: "Dashboard", icon: "dashboard" }] },
  {
    title: "Sales",
    links: [
      { href: "/admin/orders", label: "Orders", icon: "orders" },
      { href: "/admin/payments", label: "Payments", icon: "payments" },
      { href: "/admin/customers", label: "Customers", icon: "customers" },
    ],
  },
  {
    title: "Team",
    links: [
      { href: "/admin/salespeople", label: "Salespeople", icon: "people" },
      { href: "/admin/tracking", label: "Live tracking", icon: "map" },
    ],
  },
  {
    title: "Stock",
    links: [
      { href: "/admin/products", label: "Products & stock", icon: "box" },
      { href: "/admin/purchases", label: "Purchase Order", icon: "bill" },
    ],
  },
  { title: "Business", links: [{ href: "/admin/expenses", label: "Expenses", icon: "wallet" }] },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Remember the collapsed preference across visits.
  useEffect(() => setCollapsed(localStorage.getItem("sidebarCollapsed") === "1"), []);
  function toggleCollapsed() {
    setCollapsed((c) => {
      localStorage.setItem("sidebarCollapsed", c ? "0" : "1");
      return !c;
    });
  }

  // Close the drawer after navigating on a phone.
  useEffect(() => setOpen(false), [pathname]);

  // Briefly flash the nav drawer open on first load so phone users notice it.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 880px)").matches) return;
    setOpen(true);
    const t = setTimeout(() => setOpen(false), 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function logout() {
    await fetch("/api/session/logout", { method: "POST" });
    router.replace("/login");
  }

  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  return (
    <div className={`shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <div className="topbar">
        <button aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <strong>Dev Sales Agency Admin</strong>
      </div>
      <div className={`scrim${open ? " open" : ""}`} onClick={() => setOpen(false)} />
      <nav className={`sidebar${open ? " open" : ""}${collapsed ? " collapsed" : ""}`}>
        <div className="brand-row">
          <div className="brand"><span className="logo"><Icon name="box" /></span><span className="label">Dev Sales Agency</span></div>
          <button type="button" className="sidebar-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggleCollapsed}>
            <Icon name="chevron" className={collapsed ? undefined : "icon-flip"} />
          </button>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            {!collapsed && <div className="group">{g.title}</div>}
            {g.links.map((l) => (
              <Link key={l.href} href={l.href} className={isActive(l.href) ? "active" : ""} title={collapsed ? l.label : undefined}><Icon name={l.icon} /><span className="label">{l.label}</span></Link>
            ))}
          </div>
        ))}
        <div className="spacer" />
        <button className="link" onClick={logout} title={collapsed ? "Log out" : undefined}><Icon name="logout" /><span className="label">Log out</span></button>
      </nav>
      <main className="content">{children}</main>
    </div>
  );
}
