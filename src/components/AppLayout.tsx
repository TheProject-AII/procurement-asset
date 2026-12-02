import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import logoDark from "../assets/prime-logo.png";
import logoWhite from "../assets/prime-logo-white.png";

export default function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  // Tutup menu profil saat klik di luar atau menekan Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const initial = (user?.name ?? "?").trim().charAt(0).toUpperCase();
  const roleLabel = user?.role === "admin" ? "Administrator" : "Staff";

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet={logoWhite} />
            <img src={logoDark} alt="PRIME" />
          </picture>
        </div>
        <nav className="menu">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/aset" end>Data Aset</NavLink>
          <NavLink to="/aset/baru">Tambah Aset</NavLink>
        </nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="profile" ref={profileRef}>
            <button
              type="button"
              className="profile-btn"
              onClick={() => setOpen(!open)}
              aria-haspopup="menu"
              aria-expanded={open}
            >
              <span className="avatar">{initial}</span>
              <span className="profile-info">
                <span className="profile-name">{user?.name}</span>
                <span className="profile-role">{roleLabel}</span>
              </span>
              <span className="chevron" aria-hidden="true">
                ▾
              </span>
            </button>
            {open && (
              <div className="profile-menu" role="menu">
                <div className="profile-email">{user?.email}</div>
                <button type="button" role="menuitem" onClick={handleSignOut}>
                  Keluar
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
