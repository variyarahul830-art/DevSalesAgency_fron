const BACKEND = process.env.BACKEND_URL ?? "http://localhost:4000";

/**
 * Public PDF link sent to customers on WhatsApp: /doc/<orderId>?k=order|invoice&t=<signed token>.
 * No login: the backend checks the signed token before returning the PDF.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^\d+$/.test(id)) return new Response("Not found", { status: 404 });
  const upstream = await fetch(`${BACKEND}/api/public/doc/${id}${new URL(req.url).search}`, { cache: "no-store" }).catch(() => null);
  if (!upstream) return new Response("The server is not reachable. Please try again later.", { status: 502 });
  if (!upstream.ok) {
    const body = await upstream.json().catch(() => null);
    return new Response(body?.error ?? "This link is not valid.", { status: upstream.status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const out = new Headers({ "cache-control": "private, no-store", "x-robots-tag": "noindex" });
  for (const name of ["content-type", "content-disposition"]) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(upstream.body, { status: 200, headers: out });
}
