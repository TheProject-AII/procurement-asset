import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import logoDark from "../assets/prime-logo.png";
import logoWhite from "../assets/prime-logo-white.png";

export default function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const wkPath = useLocation().pathname;
  const inWorkshop = wkPath === "/workshop" || wkPath.startsWith("/workshop/");
  const [open, setOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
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

  // Tutup drawer menu dengan Escape
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const handleSignOut = async () => {
    const wasSo = user?.role === "so";
    await signOut();
    try {
      sessionStorage.removeItem("prime_area");
    } catch {
      /* abaikan */
    }
    navigate(wasSo ? "/so" : "/login", { replace: true });
  };

  const initial = (user?.name ?? "?").trim().charAt(0).toUpperCase();
  const roleLabel =
    user?.role === "admin"
      ? "Administrator"
      : user?.role === "so"
        ? "Petugas SO"
        : user?.role === "peminta"
          ? "Peminta"
          : user?.role === "procurement"
            ? "Procurement"
            : user?.role === "manager"
              ? "Manager"
              : user?.role === "mekanik"
                ? "Mekanik"
                : "Staff";

  return (
    <div className={"layout" + (navOpen ? " nav-open" : "")}>
      <aside className="sidebar" id="app-sidebar">
        <div className="brand">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet={logoWhite} />
            <img src={logoDark} alt="PRIME" />
          </picture>
        </div>
        <nav className="menu" onClick={() => setNavOpen(false)}>
          {inWorkshop && (
            <>
              <NavLink to="/workshop" end>Dashboard</NavLink>
              <div className="menu-parent">Master</div>
              <NavLink to="/workshop/teknisi" className="menu-sub">
                Teknisi
              </NavLink>
              <div className="menu-parent">Maintenance</div>
              <span
                className="menu-sub"
                style={{ opacity: 0.5, cursor: "default" }}
              >
                SPK Perbaikan (segera hadir)
              </span>
              <span
                className="menu-sub"
                style={{ opacity: 0.5, cursor: "default" }}
              >
                Repair Cost (segera hadir)
              </span>
              <div className="menu-parent">Sparepart</div>
              <NavLink to="/workshop/sparepart/new" className="menu-sub">
                New
              </NavLink>
              <NavLink
                to="/workshop/sparepart/refurbished"
                className="menu-sub"
              >
                Refurbished
              </NavLink>
              <NavLink to="/workshop/opname" className="menu-sub">
                Stock Opname
              </NavLink>
              <NavLink to="/workshop/riwayat" className="menu-sub">
                Riwayat
              </NavLink>
              {(user?.role === "admin" || user?.role === "manager") && (
                <>
                  <div className="menu-group">Persetujuan</div>
                  <span
                    className="menu-sub"
                    style={{ opacity: 0.5, cursor: "default" }}
                  >
                    Menunggu Persetujuan (segera hadir)
                  </span>
                </>
              )}
            </>
          )}
          {!inWorkshop && (
            <>
              <div className="menu-group">Main</div>
              {user?.role !== "so" && user?.role !== "peminta" && (
                <>
                  <NavLink to="/" end>
                    Dashboard
                  </NavLink>
                  <div className="menu-parent">Fixed Asset</div>
                  <NavLink to="/aset" end className="menu-sub">
                    Aset Umum
                  </NavLink>
                  <NavLink to="/kendaraan" className="menu-sub">
                    Kendaraan
                  </NavLink>
                  <NavLink to="/aset/baru" className="menu-sub">
                    Add Asset
                  </NavLink>
                </>
              )}
              {user?.role === "so" && (
                <>
                  <div className="menu-parent">Fixed Asset</div>
                  <NavLink to="/aset" end className="menu-sub">
                    Aset Umum
                  </NavLink>
                  <NavLink to="/kendaraan" className="menu-sub">
                    Kendaraan
                  </NavLink>
                </>
              )}
              {user?.role === "peminta" && (
                <>
                  <NavLink to="/permintaan" end>
                    Permintaan Barang
                  </NavLink>
                  <NavLink to="/permintaan/riwayat">Riwayat Permintaan</NavLink>
                  <NavLink to="/stok">Data Stok</NavLink>
                </>
              )}
              {(user?.role === "procurement" || user?.role === "admin") && (
                <>
                  <NavLink to="/procurement">Procurement</NavLink>
                  <NavLink to="/stok">Data Stok</NavLink>
                </>
              )}
              {user?.role !== "peminta" && (
                <NavLink to="/opname" end>
                  Stok Opname
                </NavLink>
              )}
              {(user?.role === "so" ||
                user?.role === "procurement" ||
                user?.role === "admin") && (
                <NavLink to="/opname/laporan">Laporan SO</NavLink>
              )}
              {(user?.role === "admin" || user?.role === "procurement") && (
                <NavLink to="/lelang">Lelang</NavLink>
              )}
              {(user?.role === "admin" || user?.role === "procurement") && (
                <>
                  <div className="menu-group">Master</div>
                  <NavLink to="/vendor">Vendor</NavLink>
                  <div className="menu-group">Administrasi</div>
                  <NavLink to="/pengguna">Prime User</NavLink>
                </>
              )}
            </>
          )}
        </nav>
      </aside>
      <div
        className="nav-backdrop"
        onClick={() => setNavOpen(false)}
        aria-hidden="true"
      />

      {user?.role === "so" && (
        <nav className="so-bottom-nav" aria-label="Menu SO">
          <NavLink to="/opname">Scan</NavLink>
          <NavLink to="/aset" end>
            Aset
          </NavLink>
          <NavLink to="/kendaraan">Kendaraan</NavLink>
        </nav>
      )}
      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="nav-toggle"
            aria-label="Buka menu"
            aria-controls="app-sidebar"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(!navOpen)}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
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
                {(user?.role === "admin" || user?.role === "manager") && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      try {
                        sessionStorage.removeItem("prime_area");
                      } catch {
                        /* abaikan */
                      }
                      navigate("/pilih-area");
                    }}
                  >
                    Ganti area
                  </button>
                )}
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
