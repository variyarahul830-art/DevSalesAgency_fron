import { cookies } from "next/headers";
import { TOKEN_COOKIE } from "@/lib/session";

const BACKEND = process.env.BACKEND_URL ?? "http://localhost:4000";

/**
 * Forwards /backend/<path> to the backend's /api/<path>, adding the logged-in user's token.
 * This is the only way the browser reaches the backend.
 */
async function forward(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!token) return Response.json({ error: "Not logged in" }, { status: 401 });

  // Block cross-site form posts; the cookie is also SameSite=Lax.
  const origin = req.headers.get("origin");
  if (origin && req.method !== "GET" && new URL(origin).host !== req.headers.get("host")) {
    return Response.json({ error: "Bad origin" }, { status: 403 });
  }

  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  const contentType = req.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const upstream = await fetch(`${BACKEND}/api/${path.join("/")}${new URL(req.url).search}`, {
    method: req.method,
    headers,
    body: hasBody ? req.body : undefined,
    duplex: "half",
    redirect: "manual",
    cache: "no-store",
  } as RequestInit & { duplex: "half" }).catch(() => null);
  if (!upstream) return Response.json({ error: "Backend is not reachable" }, { status: 502 });

  const out = new Headers();
  for (const name of ["content-type", "content-disposition", "x-content-type-options"]) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
