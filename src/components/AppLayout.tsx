import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";

export default function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">PRIME</div>
        <nav className="menu">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/aset">Data Aset</NavLink>
        </nav>
        <div className="user-box">
          <div className="user-name">{user?.name}</div>
          <div className="user-email">{user?.email}</div>
          <button type="button" onClick={handleSignOut}>
            Keluar
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
