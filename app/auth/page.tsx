"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, Eye, EyeOff, ArrowRight, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import "./auth.css";

export default function ClientLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        if (!active) return;
        const role = data.profile?.role;
        if (role !== "customer" && data.mfaRequired) {
          router.replace("/auth/mfa?next=/manage");
        } else {
          router.replace(role === "customer" ? "/portal" : "/manage");
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) throw signInError;

      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await response.json();

      if (!response.ok) {
        await supabase.auth.signOut();
        throw new Error(data.error || "Your account is not authorised.");
      }
      if (data.profile.role !== "customer" && data.mfaRequired) {
        router.replace("/auth/mfa?next=/manage");
        router.refresh();
        return;
      }

      router.replace(
        data.profile.role === "customer" ? "/portal" : "/manage"
      );
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to sign in. Check your credentials and try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="vt-auth-shell">
      <section className="vt-auth-panel">
        <a className="vt-auth-brand" href="/" aria-label="ValvTech home">
          <span className="vt-auth-word">ValvTech</span>
        </a>

        <div className="vt-auth-kicker">
          <span /> SECURE ACCESS
        </div>
        <h1>Welcome back.</h1>
        <p className="vt-auth-intro">
          Sign in to your ValvTech client account or authorised team workspace.
        </p>

        <form className="vt-auth-form" onSubmit={handleSubmit}>
          <label htmlFor="vt-login-email">Business email</label>
          <input
            id="vt-login-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            required
          />

          <label htmlFor="vt-login-password">Password</label>
          <div className="vt-password-wrap">
            <input
              id="vt-login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />
            <button
              type="button"
              className="vt-password-toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error && <div className="vt-auth-error" role="alert">{error}</div>}

          <button className="vt-auth-submit" type="submit" disabled={busy}>
            {busy ? "Verifying access…" : "Sign in"}
            {!busy && <ArrowRight size={17} />}
          </button>
        </form>

        <div className="vt-auth-security">
          <ShieldCheck size={18} />
          <span>Protected by authenticated sessions and role-based access.</span>
        </div>
        <p className="vt-auth-help">
          Need an account or password reset? Contact your ValvTech account
          administrator. New public self-registration is intentionally disabled.
        </p>
      </section>

      <aside className="vt-auth-aside">
        <div className="vt-auth-aside-grid" />
        <div className="vt-auth-aside-copy">
          <span>FLOW CONTROL · ENGINEERING · OPERATIONS</span>
          <h2>Precision in every connection.</h2>
          <p>
            A single workspace for product information, customer enquiries and
            controlled business operations.
          </p>
        </div>
        <div className="vt-auth-aside-foot">
          <LockKeyhole size={16} /> VALVTECH SECURE WORKSPACE
        </div>
      </aside>
    </main>
  );
}
