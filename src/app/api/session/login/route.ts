import { NextResponse } from "next/server";
import { TOKEN_COOKIE, TOKEN_HOURS } from "@/lib/session";

/** True once this request actually reaches us over TLS, directly or behind a reverse proxy. */
function isHttps(req: Request): boolean {
  if (new URL(req.url).protocol === "https:") return true;
  return req.headers.get("x-forwarded-proto") === "https";
}

/** Logs in through the backend and keeps the token in an httpOnly cookie (JavaScript can never read it). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.login || !body?.password) return NextResponse.json({ error: "Enter your login and password" }, { status: 400 });

  const upstream = await fetch(`${process.env.BACKEND_URL ?? "http://localhost:4000"}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": req.headers.get("x-forwarded-for") ?? "" },
    body: JSON.stringify({ login: body.login, password: body.password }),
  }).catch(() => null);
  if (!upstream) return NextResponse.json({ error: "Backend is not reachable" }, { status: 502 });

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) return NextResponse.json({ error: data.error ?? "Login failed" }, { status: upstream.status });

  const res = NextResponse.json({ user: data.user });
  res.cookies.set(TOKEN_COOKIE, data.token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure cookies are silently dropped by browsers over plain HTTP; only mark it Secure when TLS is actually in use.
    secure: isHttps(req),
    path: "/",
    maxAge: TOKEN_HOURS * 3600,
  });
  return res;
}

