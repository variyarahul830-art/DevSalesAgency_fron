/** Reads the backend JWT cookie for routing only. The backend verifies the token on every real request. */
export const TOKEN_COOKIE = "token";
export const TOKEN_HOURS = 12;

export interface TokenInfo {
  role: "admin" | "salesperson";
  name: string;
}

export function readToken(token: string | undefined): TokenInfo | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.exp <= Date.now() / 1000) return null;
    const role = payload.role;
    return role === "admin" || role === "salesperson" ? { role, name: payload.name } : null;
  } catch {
    return null;
  }
}
