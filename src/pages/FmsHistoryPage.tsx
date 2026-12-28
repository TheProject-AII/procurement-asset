import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "../api/client";
import { listHistory } from "../api/fmsStock";
import type { HistoryAction, HistoryRow } from "../api/fmsStock";
import type { PartKondisi } from "../api/fmsParts";
import ExportButtons from "../components/ExportButtons";
import { emailPdf, exportExcel, printTable } from "../exportTable";
import type { ExportColumn } from "../exportTable";

const errMsg = (e: unknown, fallback: string) =>
  e instanceof ApiError ? e.message : fallback;
const nf = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

const ACTION_LABEL: Record<HistoryAction, string> = {
  create: "Barang baru",
  edit: "Ubah data",
  opname: "Stock opname",
  in: "Masuk",
  out: "Keluar",
  adjust: "Penyesuaian",
};
const KONDISI_LABEL: Record<PartKondisi, string> = { new: "New", refurbished: "Refurbished" };

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const diffOf = (r: HistoryRow): number | null =>
  r.qty_before === null || r.qty_after === null ? null : Math.round((r.qty_after - r.qty_before) * 100) / 100;
const diffText = (r: HistoryRow): string => {
  const d = diffOf(r);
  return d === null ? "-" : (d > 0 ? "+" : "") + nf(d);
};

const EXPORT_COLS: ExportColumn<HistoryRow>[] = [
  { header: "Waktu", value: (r) => fmtTime(r.created_at), width: 20 },
  { header: "Barang", value: (r) => r.name, width: 34 },
  { header: "No part", value: (r) => r.part_no ?? "", width: 16 },
  { header: "Kondisi", value: (r) => KONDISI_LABEL[r.kondisi], width: 12 },
  { header: "Aksi", value: (r) => ACTION_LABEL[r.action] ?? r.action, width: 14 },
  { header: "Sebelum", value: (r) => (r.qty_before === null ? "" : r.qty_before), width: 10 },
  { header: "Sesudah", value: (r) => (r.qty_after === null ? "" : r.qty_after), width: 10 },
  { header: "Selisih", value: (r) => diffText(r), width: 10 },
  { header: "Catatan", value: (r) => r.note ?? "", width: 34 },
  { header: "Oleh", value: (r) => r.user_name ?? "", width: 18 },
];

export default function FmsHistoryPage() {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [error, setError] = useState("");
  const [kondisi, setKondisi] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    setRows(null);
    listHistory({
      kondisi: kondisi === "" ? undefined : (kondisi as PartKondisi),
      action: action === "" ? undefined : (action as HistoryAction),
    })
      .then((r) => {
        setRows(r.data);
        setError("");
      })
      .catch((e: unknown) => setError(errMsg(e, "Gagal memuat riwayat")));
  }, [kondisi, action]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) => q === "" || (r.name + " " + (r.part_no ?? "")).toLowerCase().includes(q),
    );
  }, [rows, search]);

  const subtitle = (): string => {
    const parts: string[] = [];
    if (kondisi) parts.push("Kondisi: " + KONDISI_LABEL[kondisi as PartKondisi]);
    if (action) parts.push("Aksi: " + ACTION_LABEL[action as HistoryAction]);
    if (search.trim()) parts.push("Cari: " + search.trim());
    return parts.length > 0 ? parts.join(" | ") : "Semua riwayat (maks. 500 terbaru)";
  };

  return (
    <div className="page">
      <h1>Riwayat Sparepart</h1>
      <p style={{ marginTop: 0, color: "#555" }}>500 perubahan stok dan data terbaru.</p>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari nama atau no part..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={kondisi} onChange={(e) => setKondisi(e.target.value)}>
          <option value="">Semua kondisi</option>
          <option value="new">New</option>
          <option value="refurbished">Refurbished</option>
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Semua aksi</option>
          {(Object.keys(ACTION_LABEL) as HistoryAction[]).map((a) => (
            <option key={a} value={a}>
              {ACTION_LABEL[a]}
            </option>
          ))}
        </select>
        <ExportButtons
          count={filtered.length}
          onExcel={() => void exportExcel("riwayat_sparepart", "Riwayat", EXPORT_COLS, filtered).catch((e: unknown) => window.alert(errMsg(e, "Export gagal")))}
          onPdf={() => {
            try {
              printTable("Riwayat Sparepart", subtitle(), EXPORT_COLS, filtered);
            } catch (e) {
              window.alert(errMsg(e, "Export gagal"));
            }
          }}
          onEmail={() => void emailPdf("Riwayat Sparepart", subtitle(), "riwayat_sparepart", EXPORT_COLS, filtered).catch((e: unknown) => window.alert(errMsg(e, "Gagal menyiapkan email")))}
        />
      </div>

      {error && <p className="error">{error}</p>}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Barang</th>
              <th>Kondisi</th>
              <th>Aksi</th>
              <th>Sebelum</th>
              <th>Sesudah</th>
              <th>Selisih</th>
              <th>Catatan</th>
              <th>Oleh</th>
            </tr>
          </thead>
          <tbody>
            {rows === null && !error && (
              <tr>
                <td colSpan={9}>Memuat...</td>
              </tr>
            )}
            {rows !== null && filtered.length === 0 && (
              <tr>
                <td colSpan={9}>Belum ada riwayat.</td>
              </tr>
            )}
            {filtered.map((r) => {
              const d = diffOf(r);
              return (
                <tr key={r.id}>
                  <td>{fmtTime(r.created_at)}</td>
                  <td>
                    {r.name}
                    {r.part_no ? " (" + r.part_no + ")" : ""}
                  </td>
                  <td>{KONDISI_LABEL[r.kondisi]}</td>
                  <td>{ACTION_LABEL[r.action] ?? r.action}</td>
                  <td>{r.qty_before === null ? "-" : nf(r.qty_before) + " " + r.unit}</td>
                  <td>{r.qty_after === null ? "-" : nf(r.qty_after) + " " + r.unit}</td>
                  <td style={d === null || d === 0 ? undefined : { color: d < 0 ? "#b42318" : "#067647", fontWeight: 600 }}>
                    {diffText(r)}
                  </td>
                  <td>{r.note ?? "-"}</td>
                  <td>{r.user_name ?? "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}