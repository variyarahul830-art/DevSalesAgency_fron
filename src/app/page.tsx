import { redirect } from "next/navigation";

// src/proxy.ts normally redirects "/" first; this is the fallback.
export default function Home() {
  redirect("/login");
}
