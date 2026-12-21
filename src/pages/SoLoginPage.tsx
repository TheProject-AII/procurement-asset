import { useSoManifest } from "../useSoManifest";
import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import logoWhite from "../assets/prime-logo-white.png";
import soIcons from "../assets/so-login-icons.png";

function messageFor(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Incorrect email or password.";
    if (err.status === 429) return "Too many attempts. Please try again in a few minutes.";
    if (err.status === 400) return "Please enter a valid email and password.";
  }
  return "Unable to sign in. Please try again.";
}

// Halaman login khusus petugas SO (/so): ringkas dan ramah HP.
// Setelah login, akun SO langsung ke kamera (/opname).
export default function SoLoginPage() {
  useSoManifest();
  const { user, loading, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to={user.role === "so" ? "/opname" : "/"} replace />;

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
    <div className="so-login">
      <header className="so-login-top">
        <img src={logoWhite} alt="PRIME" />
        <h1>Stock Opname Officer</h1>
        <p>Sign in to scan and check assets</p>
      </header>
      <div className="so-login-card">
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="so-email">Email Address</label>
            <input
              id="so-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="name@so-mak.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="so-password">Password</label>
            <div className="password-wrap">
              <input
                id="so-password"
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
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                  {showPassword && <path d="M3 3l18 18" />}
                </svg>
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
        <div className="so-login-icons" aria-hidden="true">
          <img src={soIcons} alt="" />
        </div>
      </div>
    </div>
  );
}
