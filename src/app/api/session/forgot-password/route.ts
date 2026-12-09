import { NextResponse } from "next/server";

/** Public proxy for reset-code requests and confirmations. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.email) return NextResponse.json({ error: "Enter your email address" }, { status: 400 });

  const upstream = await fetch(`${process.env.BACKEND_URL ?? "http://localhost:4000"}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: body.email, code: body.code, password: body.password }),
  }).catch(() => null);
  if (!upstream) return NextResponse.json({ error: "Backend is not reachable" }, { status: 502 });

  const data = await upstream.json().catch(() => null);
  if (!data) return NextResponse.json({ error: "Unexpected backend response" }, { status: 502 });
  return NextResponse.json(data, { status: upstream.status });
}
