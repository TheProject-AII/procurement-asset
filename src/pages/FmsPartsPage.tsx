import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { createPart, listPartUnits, listParts, updatePart } from "../api/fmsParts";
import type { Part, PartKind, PartKondisi } from "../api/fmsParts";
import ExportButtons from "../components/ExportButtons";
import { emailPdf, exportExcel, printTable } from "../exportTable";
import type { ExportColumn } from "../exportTable";

const errMsg = (e: unknown, fallback: string) =>
  e instanceof ApiError ? e.message : fallback;

const KIND_LABEL: Record<PartKind, string> = { sparepart: "Spare Part", material: "Material" };
const KONDISI_LABEL: Record<PartKondisi, string> = { new: "New", refurbished: "Refurbished" };
const nf = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const low = (p: Part) => p.min_stock > 0 && p.qty <= p.min_stock;

const EXPORT_COLS: ExportColumn<Part>[] = [
  { header: "No part", value: (p) => p.part_no ?? "", width: 18 },
  { header: "Nama", value: (p) => p.name, width: 36 },
  { header: "Jenis", value: (p) => KIND_LABEL[p.kind], width: 12 },
  { header: "Kondisi", value: (p) => KONDISI_LABEL[p.kondisi], width: 12 },
  { header: "Stok", value: (p) => p.qty, width: 10 },
  { header: "Satuan", value: (p) => p.unit, width: 10 },
  { header: "Stok minimum", value: (p) => p.min_stock, width: 12 },
  { header: "Harga acuan", value: (p) => (p.unit_price === null ? "" : p.unit_price), width: 14 },
  { header: "Status", value: (p) => (p.is_active ? "Aktif" : "Nonaktif"), width: 10 },
];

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
  width: "min(640px, 100%)",
  maxHeight: "90vh",
  overflow: "auto",
  padding: 20,
  boxShadow: "0 10px 40px rgba(0,0,0,0.3)",
};

const grid: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: 12,
};

const lbl: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 13 };

interface Form {
  id: number | null;
  part_no: string;
  name: string;
  kind: PartKind;
  unit: string;
  qty: string;
  min_stock: string;
  unit_price: string;
  note: string;
  is_active: boolean;
}

const EMPTY: Form = {
  id: null,
  part_no: "",
  name: "",
  kind: "sparepart",
  unit: "pcs",
  qty: "0",
  min_stock: "0",
  unit_price: "",
  note: "",
  is_active: true,
};

export default function FmsPartsPage() {
  const { user } = useAuth();
  const { kondisi: kondisiParam } = useParams<{ kondisi: string }>();
  const kondisi: PartKondisi = kondisiParam === "refurbished" ? "refurbished" : "new";
  const kLabel = KONDISI_LABEL[kondisi];
  const canEdit = user?.role === "admin";
  const [rows, setRows] = useState<Part[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<string[]>(["pcs"]);
  useEffect(() => {
    listPartUnits()
      .then((r) => setUnits(r.data))
      .catch(() => undefined);
  }, []);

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

  useEffect(() => {
    if (!form) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setForm(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [form]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (p) =>
        p.kondisi === kondisi &&
        (kind === "" || p.kind === kind) &&
        (q === "" || (p.name + " " + (p.part_no ?? "")).toLowerCase().includes(q)),
    );
  }, [rows, search, kind, kondisi]);

  const total = useMemo(() => (rows ?? []).filter((p) => p.kondisi === kondisi).length, [rows, kondisi]);

  const exportSubtitle = (): string => {
    const parts: string[] = ["Kondisi: " + kLabel];
    if (kind) parts.push("Jenis: " + KIND_LABEL[kind as PartKind]);
    if (search.trim()) parts.push("Cari: " + search.trim());
    return parts.join(" | ");
  };

  const openNew = () => {
    setFormErr("");
    setForm({ ...EMPTY });
  };

  const openEdit = (p: Part) => {
    setFormErr("");
    setForm({
      id: p.id,
      part_no: p.part_no ?? "",
      name: p.name,
      kind: p.kind,
      unit: p.unit,
      qty: String(p.qty),
      min_stock: String(p.min_stock),
      unit_price: p.unit_price === null ? "" : String(p.unit_price),
      note: p.note ?? "",
      is_active: p.is_active,
    });
  };

  const save = async () => {
    if (!form) return;
    const name = form.name.trim();
    const unit = form.unit.trim();
    if (!name || !unit) {
      setFormErr("Nama dan satuan wajib diisi");
      return;
    }
    const qty = Number(form.qty === "" ? "0" : form.qty);
    const minStock = Number(form.min_stock === "" ? "0" : form.min_stock);
    const price = form.unit_price.trim() === "" ? null : Number(form.unit_price);
    if (!(qty >= 0) || !(minStock >= 0) || (price !== null && !(price >= 0))) {
      setFormErr("Angka tidak valid (tidak boleh negatif)");
      return;
    }
    const base = {
      part_no: form.part_no.trim() || null,
      name,
      kind: form.kind,
      kondisi,
      unit,
      min_stock: minStock,
      unit_price: price,
      note: form.note.trim() || null,
    };
    setSaving(true);
    setFormErr("");
    try {
      if (form.id === null) await createPart({ ...base, qty });
      else await updatePart(form.id, { ...base, is_active: form.is_active });
      setForm(null);
      load();
    } catch (e) {
      setFormErr(errMsg(e, "Gagal menyimpan"));
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <div className="page">
      <h1>Sparepart {kLabel}</h1>
      <p style={{ marginTop: 0, color: "#555" }}>
        Jumlah stok berubah lewat Stock Opname dan pemakaian di PKB.
      </p>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari nama atau no part..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Semua jenis</option>
          <option value="sparepart">Spare Part</option>
          <option value="material">Material</option>
        </select>
        {canEdit && (
          <button type="button" className="veh-btn" onClick={openNew}>
            Tambah barang
          </button>
        )}
        <ExportButtons
          count={filtered.length}
          onExcel={() => void exportExcel("data_sparepart_" + kondisi, "Sparepart " + kLabel, EXPORT_COLS, filtered).catch((e: unknown) => window.alert(errMsg(e, "Export gagal")))}
          onPdf={() => {
            try {
              printTable("Data Sparepart " + kLabel, exportSubtitle(), EXPORT_COLS, filtered);
            } catch (e) {
              window.alert(errMsg(e, "Export gagal"));
            }
          }}
          onEmail={() => void emailPdf("Data Sparepart " + kLabel, exportSubtitle(), "data_sparepart_" + kondisi, EXPORT_COLS, filtered).catch((e: unknown) => window.alert(errMsg(e, "Gagal menyiapkan email")))}
        />
      </div>

      {error && <p className="error">{error}</p>}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>No part</th>
              <th>Nama</th>
              <th>Jenis</th>
              <th>Stok</th>
              <th>Min</th>
              <th>Harga acuan</th>
              <th>Status</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {rows === null && !error && (
              <tr>
                <td colSpan={8}>Memuat...</td>
              </tr>
            )}
            {rows !== null && filtered.length === 0 && (
              <tr>
                <td colSpan={8}>{total === 0 ? "Belum ada data sparepart " + kLabel + "." : "Tidak ada data yang cocok."}</td>
              </tr>
            )}
            {filtered.map((p) => (
              <tr key={p.id} style={{ opacity: p.is_active ? 1 : 0.55 }}>
                <td>{p.part_no ?? "-"}</td>
                <td>{p.name}</td>
                <td>{KIND_LABEL[p.kind]}</td>
                <td style={low(p) ? { color: "#b42318", fontWeight: 600 } : undefined}>
                  {nf(p.qty)} {p.unit}
                  {low(p) ? " (menipis)" : ""}
                </td>
                <td>{nf(p.min_stock)}</td>
                <td>{p.unit_price === null ? "-" : "Rp " + nf(p.unit_price)}</td>
                <td>{p.is_active ? "Aktif" : "Nonaktif"}</td>
                {canEdit && (
                  <td>
                    <button type="button" className="veh-btn" onClick={() => openEdit(p)}>
                      Ubah
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && form && (
        <div
          style={overlay}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setForm(null);
          }}
        >
          <div style={dialog} role="dialog" aria-modal="true" aria-label="Form barang">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>
                {form.id === null ? "Tambah barang" : "Ubah barang"} ({kLabel})
              </h2>
              <button type="button" className="veh-btn" onClick={() => setForm(null)}>
                Tutup
              </button>
            </div>
            <div style={grid}>
              <label style={lbl}>
                <span>Nama</span>
                <input autoFocus value={form.name} onChange={(e) => set("name", e.target.value)} />
              </label>
              <label style={lbl}>
                <span>No part (opsional)</span>
                <input value={form.part_no} onChange={(e) => set("part_no", e.target.value)} />
              </label>
              <label style={lbl}>
                <span>Jenis</span>
                <select value={form.kind} onChange={(e) => set("kind", e.target.value as PartKind)}>
                  <option value="sparepart">Spare Part</option>
                  <option value="material">Material</option>
                </select>
              </label>
              <label style={lbl}>
                <span>Satuan</span>
                <select value={form.unit} onChange={(e) => set("unit", e.target.value)}>
                  {(units.includes(form.unit) ? units : [form.unit, ...units]).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              {form.id === null ? (
                <label style={lbl}>
                  <span>Stok awal</span>
                  <input type="number" min="0" step="any" value={form.qty} onChange={(e) => set("qty", e.target.value)} />
                </label>
              ) : (
                <label style={lbl}>
                  <span>Stok saat ini (ubah lewat Stock Opname)</span>
                  <input value={form.qty} disabled />
                </label>
              )}
              <label style={lbl}>
                <span>Stok minimum</span>
                <input type="number" min="0" step="any" value={form.min_stock} onChange={(e) => set("min_stock", e.target.value)} />
              </label>
              <label style={lbl}>
                <span>Harga acuan (Rp, opsional)</span>
                <input type="number" min="0" step="any" value={form.unit_price} onChange={(e) => set("unit_price", e.target.value)} />
              </label>
            </div>
            <label style={{ ...lbl, marginTop: 12 }}>
              <span>Keterangan (opsional)</span>
              <input value={form.note} onChange={(e) => set("note", e.target.value)} />
            </label>
            {form.id !== null && (
              <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
                <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
                <span>Aktif (bisa dipilih di PKB)</span>
              </label>
            )}
            {formErr && <p className="error">{formErr}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" className="veh-btn" onClick={() => setForm(null)}>
                Batal
              </button>
              <button type="button" className="veh-btn" disabled={saving} onClick={() => void save()}>
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}