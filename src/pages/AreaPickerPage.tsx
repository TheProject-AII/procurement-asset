import { Navigate, useLocation, useNavigate } from "react-router-dom";
import type { CSSProperties } from "react";
import { useAuth } from "../auth/auth-context";
import { areasOf, clearArea, setArea } from "../auth/areas";
import type { Area } from "../auth/areas";

const HOME: Record<Area, string> = { office: "/", workshop: "/workshop" };

const wrap: CSSProperties = {
  minHeight: "100vh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 24,
  padding: 24,
  background: "#f4f6f4",
};

const row: CSSProperties = {
  display: "flex",
  gap: 20,
  flexWrap: "wrap",
  justifyContent: "center",
};

const card: CSSProperties = {
  width: 280,
  minHeight: 170,
  padding: 24,
  textAlign: "left",
  background: "#fff",
  border: "1px solid #d0d5dd",
  borderTop: "6px solid #166534",
  borderRadius: 12,
  cursor: "pointer",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

export default function AreaPickerPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  if (!user) return null;
  const areas = areasOf(user.role);
  if (areas.length === 1) return <Navigate to={HOME[areas[0]]} replace />;

  const pick = (a: Area) => {
    setArea(a);
    navigate(
      a === "office" &&
        from &&
        from !== "/pilih-area" &&
        !from.startsWith("/workshop")
        ? from
        : HOME[a],
      { replace: true },
    );
  };
  const out = () => {
    clearArea();
    void Promise.resolve(signOut()).then(() =>
      navigate("/login", { replace: true }),
    );
  };

  return (
    <div style={wrap}>
      <div style={{ textAlign: "center" }}>
        <h1 style={{ margin: 0 }}>PRIME</h1>
        <p style={{ margin: "6px 0 0", color: "#555" }}>
          Halo, {user.name}. Pilih area kerja.
        </p>
      </div>
      <div style={row}>
        <button type="button" style={card} onClick={() => pick("office")}>
          <strong style={{ fontSize: 22 }}>FAM</strong>
          <span style={{ color: "#555" }}>
            Aset, kendaraan, procurement, stok opname, dan lelang.
          </span>
        </button>
        <button type="button" style={card} onClick={() => pick("workshop")}>
          <strong style={{ fontSize: 22 }}>FMS</strong>
          <span style={{ color: "#555" }}>
            Pengadaan, pemeliharaan kendaraan, penjadwalan rute, pengawasan
            pengemudi, hingga kepatuhan regulasi.
          </span>
        </button>
      </div>
      <button
        type="button"
        onClick={out}
        style={{
          background: "none",
          border: "none",
          color: "#555",
          cursor: "pointer",
          textDecoration: "underline",
        }}
      >
        Keluar
      </button>
    </div>
  );
}
