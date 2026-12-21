import { type NextRequest, NextResponse } from "next/server";
import { TOKEN_COOKIE, readToken } from "@/lib/session";

/** Page access: admin -> /admin, salesperson -> /sales, everyone else -> /login. */
export function proxy(request: NextRequest) {
  const user = readToken(request.cookies.get(TOKEN_COOKIE)?.value);
  const { pathname } = request.nextUrl;
  const home = user?.role === "salesperson" ? "/sales" : "/admin";

  if (pathname === "/login" || pathname === "/forgot-password") return user ? NextResponse.redirect(new URL(home, request.url)) : NextResponse.next();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  if (pathname === "/") return NextResponse.redirect(new URL(home, request.url));
  if (pathname.startsWith("/admin") && user.role !== "admin") return NextResponse.redirect(new URL(home, request.url));
  if (pathname.startsWith("/sales") && user.role !== "salesperson") return NextResponse.redirect(new URL(home, request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|backend|doc/|_next/static|_next/image|favicon.ico|manifest.webmanifest).*)"],
};
