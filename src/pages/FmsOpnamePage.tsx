import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { listParts } from "../api/fmsParts";
import type { Part, PartKondisi } from "../api/fmsParts";
import { submitOpname } from "../api/fmsStock";

const errMsg = (e: unknown, fallback: string) =>
  e instanceof ApiError ? e.message : fallback;
const nf = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const round2 = (n: number) => Math.round(n * 100) / 100;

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
  width: "min(480px, 100%)",
  padding: 20,
  boxShadow: "0 10px 40px rgba(0,0,0,0.3)",
};

export default function FmsOpnamePage() {
  const { user } = useAuth();
  const canEdit = user?.role === "admin";
  const [rows, setRows] = useState<Part[] | null>(null);
  const [error, setError] = useState("");
  const [kondisi, setKondisi] = useState<PartKondisi>("new");
  const [search, setSearch] = useState("");
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [noteFor, setNoteFor] = useState<Part | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const openNote = (p: Part) => {
    setNoteDraft(notes[p.id] ?? "");
    setNoteFor(p);
  };

  const saveNote = () => {
    if (!noteFor) return;
    const v = noteDraft.trim();
    const id = noteFor.id;
    setNotes((m) => {
      const next = { ...m };
      if (v === "") delete next[id];
      else next[id] = v;
      return next;
    });
    setNoteFor(null);
  };

  useEffect(() => {
    if (!noteFor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNoteFor(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [noteFor]);
  const [saving, setSaving] = useState(false);
  const [info, setInfo] = useState("");

  const load = useCallback(() => {
    listParts()
      .then((r) => {
        setRows(r.data);
        setError("");
      })
      .catch((e: unknown) => setError(errMsg(e, "Gagal memuat sparepart")));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (p) =>
        p.is_active &&
        p.kondisi === kondisi &&
        (q === "" || (p.name + " " + (p.part_no ?? "")).toLowerCase().includes(q)),
    );
  }, [rows, kondisi, search]);

  const filled = useMemo(
    () => (rows ?? []).filter((p) => (counts[p.id] ?? "").trim() !== ""),
    [rows, counts],
  );

  const save = async () => {
    setInfo("");
    setError("");
    const items: { part_id: number; counted: number; note: string | null }[] = [];
    for (const p of filled) {
      const n = Number(counts[p.id]);
      if (!Number.isFinite(n) || n < 0) {
        setError("Hasil hitung tidak valid untuk: " + p.name);
        return;
      }
      items.push({ part_id: p.id, counted: round2(n), note: (notes[p.id] ?? "").trim() || null });
    }
    if (items.length === 0) {
      setError("Belum ada hasil hitung yang diisi");
      return;
    }
    const diffCount = filled.filter((p) => round2(Number(counts[p.id])) !== p.qty).length;
    const ok = window.confirm(
      "Simpan opname untuk " + items.length + " barang? " + diffCount + " barang akan berubah stoknya.",
    );
    if (!ok) return;
    setSaving(true);
    try {
      const r = await submitOpname({ items });
      setInfo("Opname tersimpan: " + r.data.counted + " barang dihitung, " + r.data.changed + " berubah.");
      setCounts({});
      setNotes({});
      load();
    } catch (e) {
      setError(errMsg(e, "Gagal menyimpan opname"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <h1>Stock Opname</h1>
      <p style={{ marginTop: 0, color: "#555" }}>
        Isi hasil hitung fisik. Hanya barang yang kolom hitungnya diisi yang diproses. Tiap penyesuaian tercatat di Riwayat.
      </p>

      <div className="toolbar">
        <select value={kondisi} onChange={(e) => setKondisi(e.target.value as PartKondisi)}>
          <option value="new">New</option>
          <option value="refurbished">Refurbished</option>
        </select>
        <input
          type="search"
          placeholder="Cari nama atau no part..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {canEdit && (
          <>
            <button type="button" className="veh-btn" disabled={saving || filled.length === 0} onClick={() => void save()}>
              {saving ? "Menyimpan..." : "Simpan opname (" + filled.length + ")"}
            </button>
          </>
        )}
      </div>

      {!canEdit && <p className="error">Hanya admin yang bisa melakukan stock opname.</p>}
      {error && <p className="error">{error}</p>}
      {info && <p style={{ color: "#067647" }}>{info}</p>}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>No part</th>
              <th>Nama</th>
              <th>Stok sistem</th>
              <th>Hasil hitung</th>
              <th>Selisih</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows === null && !error && (
              <tr>
                <td colSpan={6}>Memuat...</td>
              </tr>
            )}
            {rows !== null && filtered.length === 0 && (
              <tr>
                <td colSpan={6}>Tidak ada barang.</td>
              </tr>
            )}
            {filtered.map((p) => {
              const raw = (counts[p.id] ?? "").trim();
              const n = Number(raw);
              const hasVal = raw !== "" && Number.isFinite(n);
              const diff = hasVal ? round2(n - p.qty) : null;
              return (
                <tr key={p.id}>
                  <td>{p.part_no ?? "-"}</td>
                  <td>{p.name}</td>
                  <td>
                    {nf(p.qty)} {p.unit}
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      style={{ width: 110 }}
                      disabled={!canEdit}
                      value={counts[p.id] ?? ""}
                      onChange={(e) => setCounts((c) => ({ ...c, [p.id]: e.target.value }))}
                    />
                  </td>
                  <td
                    style={
                      diff === null || diff === 0
                        ? undefined
                        : { color: diff < 0 ? "#b42318" : "#067647", fontWeight: 600 }
                    }
                  >
                    {diff === null ? "-" : (diff > 0 ? "+" : "") + nf(diff)}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button
                      type="button"
                      className="veh-btn"
                      disabled={!canEdit}
                      title={notes[p.id] ?? ""}
                      onClick={() => openNote(p)}
                    >
                      {(notes[p.id] ?? "").trim() ? "Catatan *" : "Catatan"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {noteFor && (
        <div
          style={overlay}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setNoteFor(null);
          }}
        >
          <div style={dialog} role="dialog" aria-modal="true" aria-label="Catatan opname">
            <h2 style={{ marginTop: 0 }}>Catatan: {noteFor.name}</h2>
            <p style={{ color: "#555", marginTop: 0 }}>
              Stok sistem {nf(noteFor.qty)} {noteFor.unit}
            </p>
            <textarea
              autoFocus
              rows={3}
              maxLength={300}
              style={{ width: "100%" }}
              placeholder="Alasan selisih (opsional)"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" className="veh-btn" onClick={() => setNoteFor(null)}>
                Batal
              </button>
              <button type="button" className="veh-btn" onClick={saveNote}>
                Simpan catatan
              </button>
            </div>
          </div>
        </div>
      )}    </div>
  );
}