import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth-context";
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
  const soOk =
    location.pathname.startsWith("/opname") ||
    location.pathname === "/aset" ||
    location.pathname === "/kendaraan";
  if (user.role === "so" && !soOk) {
    return <Navigate to="/opname" replace />;
  }
  if (user.role === "peminta" && !location.pathname.startsWith("/permintaan") && !location.pathname.startsWith("/stok")) {
return <Navigate to="/permintaan" replace />;
}
return <Outlet />;
}
