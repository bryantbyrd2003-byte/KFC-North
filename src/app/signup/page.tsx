"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { username: username.trim().toLowerCase(), display_name: displayName.trim() } }
      });
      if (error) throw error;
      if (data.session) window.location.href = "/account";
      else setMessage("Account created. Check your email for the confirmation link, then sign in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create account.");
    } finally { setBusy(false); }
  }

  return <main className="auth-shell"><section className="auth-card">
    <Link className="auth-back" href="/">← KFC NORTH</Link>
    <p className="auth-kicker">JOIN THE COMMUNITY</p><h1>Claim your profile.</h1>
    <p className="auth-subtitle">Create an account to build your public league profile. Registration does not automatically claim an ESPN manager identity.</p>
    <form onSubmit={submit} className="auth-form">
      <label>Username<input autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required value={username} onChange={e=>setUsername(e.target.value)} /><small>3–24 letters, numbers, or underscores.</small></label>
      <label>Display name<input autoComplete="name" maxLength={60} required value={displayName} onChange={e=>setDisplayName(e.target.value)} /></label>
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} /><small>Use at least 8 characters.</small></label>
      <button type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
    </form>
    {message && <p className="auth-message" role="status">{message}</p>}
    <p className="auth-foot">Already registered? <Link href="/login">Sign in</Link></p>
  </section></main>;
}
