import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import logoWhite from "../assets/prime-logo-white.png";

function messageFor(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Incorrect email or password.";
    if (err.status === 429)
      return "Too many attempts. Please try again in a few minutes.";
    if (err.status === 400) return "Please enter a valid email and password.";
  }
  return "Unable to sign in. Please try again.";
}

export default function LoginPage() {
  const { user, loading, signIn } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  // Sudah login: langsung masuk ke aplikasi
  if (!loading && user) return <Navigate to={from} replace />;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-brand">
          <img src={logoWhite} alt="PRIME" className="login-logo" />
          <small>
            Procurement, Request, and Inventory Management Ecosystem
          </small>
        </div>

        <div>
          <h2 className="login-headline">
            Procure smarter.
            <br />
            <span>Track everything.</span>
          </h2>
          <p className="login-lead">
            One platform to manage procurement requests, company assets, and
            inventory labels across every entity and location.
          </p>
          <ul className="login-points">
            <li>Asset registry with automatic asset codes</li>
            <li>QR and barcode label printing</li>
            <li>Procurement and request monitoring</li>
          </ul>
        </div>

        <div className="login-foot">© 2026 PRIME. All rights reserved.</div>
      </section>

      <section className="login-panel">
        <form className="login-form" onSubmit={handleSubmit}>
          <h1>Good to See You!</h1>
          <p className="login-sub">Please sign in to continue.</p>

          <div className="field">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="password-wrap">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button className="login-submit" type="submit" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </section>
    </div>
  );
}
