import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth-context";
import { areasOf, getArea } from "./areas";
import NotFoundPage from "../pages/NotFoundPage";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="boot">Loading...</div>;
  if (!user && (location.pathname === "/lelang" || location.pathname.startsWith("/lelang/"))) {
    return <NotFoundPage />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const path = location.pathname;
  const areas = areasOf(user.role);
  const inWorkshop = path === "/workshop" || path.startsWith("/workshop/");

  // Area Workshop hanya untuk role yang punya akses
  if (inWorkshop && !areas.includes("workshop")) {
    return <Navigate to="/" replace />;
  }
  // User yang hanya punya Workshop (mekanik) tidak boleh masuk Office
  if (!areas.includes("office") && !inWorkshop) {
    return <Navigate to="/workshop" replace />;
  }
  // User dengan dua area: pilih area dulu setelah login
  if (areas.length > 1 && path !== "/pilih-area" && getArea() === null) {
    return <Navigate to="/pilih-area" replace state={{ from: path }} />;
  }

  const soOk =
    path.startsWith("/opname") ||
    path === "/aset" ||
    path === "/kendaraan";
  if (user.role === "so" && !soOk) {
    return <Navigate to="/opname" replace />;
  }
  if (user.role === "peminta" && !path.startsWith("/permintaan") && !path.startsWith("/stok")) {
    return <Navigate to="/permintaan" replace />;
  }
  return <Outlet />;
}