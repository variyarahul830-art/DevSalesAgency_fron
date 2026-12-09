"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Icon } from "@/components/icons";

// Defaults created by `npm run seed` in project_backend.
const DEMO_ACCOUNTS = [
  { role: "Admin", description: "Dev Sales Agency office: dashboard, orders, stock, live tracking", login: "9000000000", password: "Admin@12345" },
  { role: "Sales 1", description: "Ravi Kumar, field salesperson: visits, orders, go online/offline", login: "9000000001", password: "Sales@12345" },
  { role: "Sales 2", description: "Suresh Patel, field salesperson", login: "9000000002", password: "Sales@12345" },
];

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [demoRole, setDemoRole] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/session/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ login, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Login failed");
      setBusy(false);
      return;
    }
    router.replace(data.user.role === "admin" ? "/admin" : "/sales");
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="login-head">
          <div className="login-logo"><Icon name="box" /></div>
          <h1>Dev Sales Agency login</h1>
          <p className="muted">Sign in to manage orders, stock and field sales</p>
        </div>

        <label className="field">
          Phone or email
          <div className="input-icon">
            <Icon name="phone" className="input-icon-svg" />
            <input name="login" autoComplete="username" required autoFocus value={login} onChange={(e) => setLogin(e.target.value)} />
          </div>
        </label>
        <label className="field">
          Password
          <div className="input-icon">
            <Icon name="key" className="input-icon-svg" />
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="input-icon-btn"
              onClick={() => setShowPassword((s) => !s)}
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              <Icon name={showPassword ? "eye-off" : "eye"} />
            </button>
          </div>
          <Link className="forgot-link" href="/forgot-password">Forgot password?</Link>
        </label>
        {error && <div className="error small">{error}</div>}
        <button className="login-submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>

        <div className="demo-panel">
          <div className="demo-title"><Icon name="user" /> Demo credentials</div>
          <div className="demo-tabs">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.role}
                type="button"
                className={`demo-tab${demoRole === a.role ? " on" : ""}`}
                onClick={() => { setDemoRole(a.role); setLogin(a.login); setPassword(a.password); }}
              >
                {a.role}
              </button>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
