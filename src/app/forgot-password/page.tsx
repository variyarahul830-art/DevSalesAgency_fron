"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Icon } from "@/components/icons";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/session/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sentTo ? { email: sentTo, code, password } : { email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Password recovery failed");
      if (sentTo) setDone(true);
      else setSentTo(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password recovery failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="login-head">
          <div className="login-logo"><Icon name="key" /></div>
          <h1>Forgot password</h1>
          <p className="muted">Reset your password using a code sent to your registered email.</p>
        </div>

        {done ? (
          <>
            <div className="small" role="status">
              Your password was changed. You can now sign in.
            </div>
            <Link className="login-submit" href="/login" style={{ textAlign: "center", display: "block" }}>Go to login</Link>
          </>
        ) : (
          <>
            {sentTo ? <>
              <p role="status">We sent a reset code to {sentTo}. Check your inbox (and spam folder).</p>
              <label className="field">Reset code<input required autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></label>
              <label className="field">New password<input required type="password" minLength={8} maxLength={256} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            </> : <label className="field">
              Email
              <div className="input-icon">
                <Icon name="user" className="input-icon-svg" />
                <input type="email" name="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </label>}
            {error && <div className="error small">{error}</div>}
            <button className="login-submit" disabled={busy}>{busy ? "Please wait..." : sentTo ? "Set new password" : "Send reset code"}</button>
            <Link className="forgot-link" href="/login">Back to login</Link>
          </>
        )}
      </form>
    </div>
  );
}
