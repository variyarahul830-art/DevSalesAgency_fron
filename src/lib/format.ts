export const money = (n: number | string | null | undefined) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(n ?? 0));

export const dateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "-";

export const dateOnly = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" }) : "-";
