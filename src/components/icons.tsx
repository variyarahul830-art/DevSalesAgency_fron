/** Small inline icon set (24x24, stroke based). */
const paths: Record<string, string> = {
  dashboard: "M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z",
  orders: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4",
  payments: "M2 6h20v12H2zM2 10h20M6 15h3",
  customers: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 2.7-5 6-5s6 2 6 5M17 8a2.5 2.5 0 1 1 0 5M17 15c2.5 0 4 1.6 4 4",
  map: "M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  bill: "M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  menu: "M4 6h16M4 12h16M4 18h16",
  logout: "M9 3H4v18h5M16 17l5-5-5-5M21 12H9",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  alert: "M12 3l10 18H2zM12 10v5M12 18v.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  check: "M5 12l5 5 9-10",
  cart: "M3 4h3l3 11h10l2-8H7M10 20a1 1 0 1 0 0-.1M18 20a1 1 0 1 0 0-.1",
  wallet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l2-3h12v3M16 14h3",
  percent: "M19 5L5 19M7 8a1.5 1.5 0 1 0 0-.1M17 17a1.5 1.5 0 1 0 0-.1",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  navigate: "M3 11l18-8-8 18-2-8z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  close: "M6 6l12 12M18 6L6 18",
  play: "M7 4l13 8-13 8z",
  stop: "M6 6h12v12H6z",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  chevron: "M9 6l6 6-6 6",
  pdf: "M7 3h8l4 4v14H7zM15 3v4h4M9 15h6M9 18h4",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3",
  trash: "M4 7h16M9 4h6a1 1 0 0 1 1 1v2H8V5a1 1 0 0 1 1-1zM6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M10 11v6M14 11v6",
  refresh: "M4 9a8 8 0 0 1 14-4M20 15a8 8 0 0 1-14 4M16 2v5h-5M8 22v-5h5",
  key: "M7 15a3 3 0 1 1 2.83-4H21v4h-3v3h-3v-3H9.9A3 3 0 0 1 7 15z",
  eye: "M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "eye-off": "M3 3l18 18M10.6 10.6a3 3 0 0 0 4.24 4.24M9.9 5.1A11 11 0 0 1 12 5c7 0 11 7 11 7a13.2 13.2 0 0 1-3.3 3.9M6.5 6.6A13.5 13.5 0 0 0 1 12s4 7 11 7a10.6 10.6 0 0 0 4.2-.85",
};

export function Icon({ name, className, style }: { name: keyof typeof paths | string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] ?? paths.dashboard} />
    </svg>
  );
}
