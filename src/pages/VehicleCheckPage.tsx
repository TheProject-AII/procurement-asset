import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { getVehicleByPlate, listVehicleOpname, recordVehicleOpname } from "../api/vehicleOpname";
import type { VehicleCheckInfo, VehicleOpnameLog } from "../api/vehicleOpname";
import { fmtDateTime } from "./prStatus";

export default function VehicleCheckPage() {
  const { plate = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<VehicleCheckInfo | null>(null);
  const [log, setLog] = useState<VehicleOpnameLog[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getVehicleByPlate(plate)
      .then(async (v) => {
        if (!alive) return;
        setInfo(v);
        const h = await listVehicleOpname(v.id);
        if (alive) setLog(h.data);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof ApiError ? e.message : "Gagal memuat kendaraan.");
      });
    return () => {
      alive = false;
    };
  }, [plate]);

  async function save() {
    if (!info) return;
    setBusy(true);
    setError("");
    try {
      const n = note.trim();
      await recordVehicleOpname(info.id, [], n === "" ? null : n);
      if (user?.role === "so") navigate("/opname", { state: { saved: info.plate_number } });
      else navigate("/kendaraan");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>Cek Kendaraan</h1>
      {error && <p style={{ color: "#c62828" }}>{error}</p>}
      {!info && !error && <p>Memuat...</p>}
      {info && (
        <>
          <div className="card" style={{ padding: 16, marginBottom: 12 }}>
            <h2 style={{ margin: "0 0 8px" }}>{info.plate_number}</h2>
            <div>{[info.model, info.model_year, info.color].filter(Boolean).join(" - ") || "-"}</div>
            <div>Tipe: {info.vehicle_type ?? "-"}</div>
            <div>No. rangka: {info.vin}</div>
            <div>Lokasi pool: {info.pool_location ?? "-"}</div>
            <div>Status: {info.status}</div>
            <div>
              Cek terakhir: {info.last_checked ? fmtDateTime(info.last_checked) : "belum pernah"}
            </div>
          </div>
          <div className="card" style={{ padding: 16, marginBottom: 12 }}>
            <label htmlFor="vchk-note">Catatan (opsional)</label>
            <textarea
              id="vchk-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              style={{ width: "100%", marginTop: 6 }}
            />
            <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="veh-btn veh-primary" disabled={busy} onClick={() => void save()}>
                {busy ? "Menyimpan..." : "Tandai sudah dicek"}
              </button>
              <Link className="veh-btn" to={user?.role === "so" ? "/opname" : "/kendaraan"}>
                Batal
              </Link>
            </div>
            <p style={{ marginTop: 8, fontSize: 13, opacity: 0.7 }}>
              Kalau ada data yang perlu diubah, edit dulu lewat menu Kendaraan, lalu tandai dicek.
            </p>
          </div>
          {log.length > 0 && (
            <div className="card table-wrap">
              <h2 className="so-h2">Riwayat cek</h2>
              <table className="table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Oleh</th>
                    <th>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {log.map((r) => (
                    <tr key={r.id}>
                      <td>{fmtDateTime(r.checked_at)}</td>
                      <td>{r.by_name ?? "-"}</td>
                      <td>{r.note ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}