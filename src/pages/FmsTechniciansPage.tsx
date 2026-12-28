import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import {
  addTechnician,
  listTechnicians,
  searchTechnicianCandidates,
  deleteTechnician,
  setTechnicianActive,
} from "../api/fmsTechnicians";
import type { Candidate, Technician } from "../api/fmsTechnicians";

const errMsg = (e: unknown, fallback: string) =>
  e instanceof ApiError ? e.message : fallback;

const overlay: CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.45)",
  zIndex: 1000,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
};

const dialog: CSSProperties = {
  background: "#fff",
  color: "#111",
  borderRadius: 12,
  width: "min(720px, 100%)",
  maxHeight: "85vh",
  overflow: "auto",
  padding: 20,
  boxShadow: "0 10px 40px rgba(0,0,0,0.3)",
};

export default function FmsTechniciansPage() {
  const { user } = useAuth();
  const canEdit = user?.role === "admin";
  const [rows, setRows] = useState<Technician[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [cands, setCands] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    listTechnicians()
      .then((r) => {
        setRows(r.data);
        setError("");
      })
      .catch((e: unknown) => setError(errMsg(e, "Gagal memuat teknisi")));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!adding) return;
    let off = false;
    const t = setTimeout(() => {
      searchTechnicianCandidates(q)
        .then((r) => {
          if (!off) setCands(r.data);
        })
        .catch((e: unknown) => {
          if (!off) setError(errMsg(e, "Gagal mencari karyawan"));
        });
    }, 300);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [adding, q]);

  useEffect(() => {
    if (!adding) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAdding(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [adding]);

  const openAdd = () => {
    setQ("");
    setCands([]);
    setError("");
    setAdding(true);
  };

  const add = async (c: Candidate) => {
    setBusy(true);
    try {
      await addTechnician(c.id);
      setCands((x) => x.filter((y) => y.id !== c.id));
      setError("");
      load();
    } catch (e) {
      setError(errMsg(e, "Gagal menambah teknisi"));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (t: Technician) => {
    setBusy(true);
    try {
      await setTechnicianActive(t.id, !t.is_active);
      setError("");
      load();
    } catch (e) {
      setError(errMsg(e, "Gagal mengubah status"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (t: Technician) => {
    const ok = window.confirm(
      "Hapus " + t.name + " dari master teknisi? Karyawan tetap ada di data HRIS dan bisa ditambahkan lagi.",
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteTechnician(t.id);
      setError("");
      load();
    } catch (e) {
      setError(errMsg(e, "Gagal menghapus teknisi"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page">
      <h1>Master Teknisi</h1>
      <p style={{ marginTop: 0, color: "#555" }}>
        Teknisi dipilih dari data karyawan (sinkron HRIS). Nama teknisi dipakai di PKB.
      </p>

      {canEdit && (
        <div className="toolbar">
          <button type="button" className="veh-btn" onClick={openAdd}>
            Tambah teknisi
          </button>
        </div>
      )}

      {!adding && error && <p className="error">{error}</p>}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>NIK</th>
              <th>Departemen</th>
              <th>Jabatan</th>
              <th>Status</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {rows === null && !error && (
              <tr>
                <td colSpan={6}>Memuat...</td>
              </tr>
            )}
            {rows !== null && rows.length === 0 && (
              <tr>
                <td colSpan={6}>Belum ada teknisi.</td>
              </tr>
            )}
            {(rows ?? []).map((t) => (
              <tr key={t.id} style={{ opacity: t.is_active ? 1 : 0.55 }}>
                <td>{t.name}</td>
                <td>{t.nik ?? "-"}</td>
                <td>{t.department ?? "-"}</td>
                <td>{t.position ?? "-"}</td>
                <td>{t.is_active ? "Aktif" : "Nonaktif"}</td>
                {canEdit && (
                  <td>
                    <button type="button" className="veh-btn" disabled={busy} onClick={() => void toggle(t)}>
                      {t.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    {" "}<button type="button" className="veh-btn" disabled={busy} onClick={() => void remove(t)}>Hapus</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && adding && (
        <div
          style={overlay}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAdding(false);
          }}
        >
          <div style={dialog} role="dialog" aria-modal="true" aria-label="Tambah teknisi">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Tambah teknisi</h2>
              <button type="button" className="veh-btn" onClick={() => setAdding(false)}>
                Tutup
              </button>
            </div>
            <input
              type="search"
              autoFocus
              placeholder="Cari nama atau NIK karyawan..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ width: "100%" }}
            />
            {error && <p className="error">{error}</p>}
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>NIK</th>
                    <th>Departemen</th>
                    <th>Jabatan</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cands.length === 0 && (
                    <tr>
                      <td colSpan={5}>Tidak ada karyawan yang cocok.</td>
                    </tr>
                  )}
                  {cands.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.nik}</td>
                      <td>{c.department ?? "-"}</td>
                      <td>{c.position ?? "-"}</td>
                      <td>
                        <button type="button" className="veh-btn" disabled={busy} onClick={() => void add(c)}>
                          Tambah
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}