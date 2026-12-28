import { useEffect, useState } from "react";
import ExportButtons from "./ExportButtons";
import { emailPdf } from "../exportTable";
import type { ExportColumn } from "../exportTable";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { getVehicleOpnameSummary, listVehicleOpnameRows } from "../api/vehicleOpname";
import type { VehicleOpnameRow, VehicleOpnameSummary } from "../api/vehicleOpname";
import { fmtDateTime } from "../pages/prStatus";

type StateFilter = "all" | "checked" | "unchecked";

const pad = (n: number) => String(n).padStart(2, "0");
const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
};
const yearStart = () => new Date().getFullYear() + "-01-01";
const dmy = (s: string) => {
  const [y, m, d] = s.split("-");
  return d + "/" + m + "/" + y;
};
const num = (n: number) => n.toLocaleString("id-ID");
const pctNum = (c: number, t: number) => (t === 0 ? 0 : Math.round((c * 100) / t));
const pct = (c: number, t: number) =>
  t === 0 ? "0" : (Math.round((c * 1000) / t) / 10).toFixed(1).replace(".", ",");

const soNote = (r: { changed_fields: string | null; note: string | null }) =>
  [r.changed_fields ? "Diubah: " + r.changed_fields : "", r.note ?? ""]
    .filter((x) => x)
    .join(" - ") || "-";

const EXPORT_COLS: ExportColumn<VehicleOpnameRow>[] = [
  { header: "Nopol", value: (r) => r.plate_number, width: 14 },
  { header: "Kendaraan", value: (r) => [r.model, r.model_year].filter(Boolean).join(" ") || "-", width: 28 },
  { header: "Status", value: (r) => r.status, width: 12 },
  { header: "Lokasi pool", value: (r) => r.location, width: 20 },
  { header: "Dicek", value: (r) => (r.checked_at ? fmtDateTime(r.checked_at) : "Belum dicek"), width: 18 },
  { header: "Petugas", value: (r) => r.by_name ?? "-", width: 16 },
  { header: "Keterangan", value: (r) => soNote(r), width: 30 },
];
export default function VehicleSoReport({ switcher }: { switcher: ReactNode }) {
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(todayStr());
  const [location, setLocation] = useState("");
  const [state, setState] = useState<StateFilter>("all");
  const [sum, setSum] = useState<VehicleOpnameSummary | null>(null);
  const [rows, setRows] = useState<VehicleOpnameRow[] | null>(null);
  const [error, setError] = useState("");
  const [locOpts, setLocOpts] = useState<string[]>([]);

  const badPeriod = !from || !to || from > to;

  useEffect(() => {
    if (!from || !to || from > to) return;
    let off = false;
    getVehicleOpnameSummary({ from, to })
      .then((r) => {
        if (off) return;
        setSum(r);
        setError("");
        setLocOpts(r.by_location.map((x) => x.name));
      })
      .catch((e: unknown) => {
        if (!off) setError(e instanceof ApiError ? e.message : "Gagal memuat laporan");
      });
    return () => {
      off = true;
    };
  }, [from, to]);

  useEffect(() => {
    if (!from || !to || from > to) return;
    let off = false;
    listVehicleOpnameRows({ from, to, location: location || undefined, state })
      .then((r) => {
        if (!off) setRows(r.data);
      })
      .catch((e: unknown) => {
        if (!off) setError(e instanceof ApiError ? e.message : "Gagal memuat daftar kendaraan");
      });
    return () => {
      off = true;
    };
  }, [from, to, location, state]);

  const stLabel = state === "checked" ? "Sudah dicek" : state === "unchecked" ? "Belum dicek" : "Semua kendaraan";
  const soSubtitle =
    "Periode: " + dmy(from) + " s/d " + dmy(to) + " | " +
    (location ? "Lokasi pool: " + location : "Semua lokasi pool") + " | " + stLabel +
    (sum ? " | Total: " + num(sum.total) + ", sudah dicek: " + num(sum.checked) + ", belum: " + num(sum.unchecked) : "");

  return (
    <div className="page so-report">
      {switcher}
      <h1 className="so-noprint">Laporan Stok Opname Kendaraan</h1>

      <div className="so-print-head">
        <div className="memo-logos so-logos">
          <img src="/logos/aii.png" alt="AII" />
          <img src="/logos/ganbaru.png" alt="GTP" />
          <img src="/logos/mak.png" alt="MAK" />
          <img src="/logos/ias.png" alt="IAS" />
          <img src="/logos/mui.png" alt="MUI" />
        </div>
        <h1>LAPORAN STOK OPNAME KENDARAAN</h1>
        <p>
          Periode: {dmy(from)} s/d {dmy(to)}
        </p>
        <p>{location ? "Lokasi pool: " + location : "Semua lokasi pool"}</p>
        <p>Dicetak: {dmy(todayStr())}</p>
      </div>

      <div className="toolbar dt-toolbar so-noprint">
        <label className="so-field">
          <span>Dari</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="so-field">
          <span>Sampai</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <select value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Semua lokasi pool</option>
          {locOpts.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select value={state} onChange={(e) => setState(e.target.value as StateFilter)}>
          <option value="all">Semua kendaraan</option>
          <option value="checked">Sudah dicek</option>
          <option value="unchecked">Belum dicek</option>
        </select>
        <ExportButtons count={rows ? rows.length : 0} onPdf={() => window.print()} onEmail={() => void emailPdf("Laporan Stok Opname Kendaraan", soSubtitle, "laporan_so_kendaraan", EXPORT_COLS, rows ?? []).catch((e: unknown) => window.alert(e instanceof Error ? e.message : "Gagal menyiapkan email"))} />
      </div>

      {badPeriod && <p className="error">Periode tidak valid: tanggal awal harus sebelum tanggal akhir.</p>}
      {error && <p className="error">{error}</p>}
      {!sum && !error && !badPeriod && <p className="um-empty">Memuat...</p>}

      {sum && (
        <>
          <div className="kpis">
            <div className="card">
              <div className="kpi-label">Total kendaraan</div>
              <div className="kpi-value">{num(sum.total)}</div>
              <div className="kpi-note">tidak termasuk Disposed, Lost, dan Sold</div>
            </div>
            <div className="card">
              <div className="kpi-label">Sudah dicek</div>
              <div className="kpi-value">{num(sum.checked)}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Belum dicek</div>
              <div className="kpi-value">{num(sum.unchecked)}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Progres</div>
              <div className="kpi-value">{pct(sum.checked, sum.total)}%</div>
            </div>
          </div>

          <div className="card table-wrap so-block">
            <h2 className="so-h2">Progres per lokasi pool</h2>
            <table className="table dt-table so-table">
              <thead>
                <tr>
                  <th>Lokasi pool</th>
                  <th>Total</th>
                  <th>Sudah dicek</th>
                  <th>Belum</th>
                  <th>Progres</th>
                </tr>
              </thead>
              <tbody>
                {sum.by_location.length === 0 && (
                  <tr>
                    <td colSpan={5} className="um-empty">
                      Tidak ada data.
                    </td>
                  </tr>
                )}
                {sum.by_location.map((g) => (
                  <tr key={g.name}>
                    <td>{g.name}</td>
                    <td>{num(g.total)}</td>
                    <td>{num(g.checked)}</td>
                    <td>{num(g.total - g.checked)}</td>
                    <td>
                      <div className="so-prog">
                        <div className="so-bar">
                          <div className="so-bar-fill" style={{ width: pctNum(g.checked, g.total) + "%" }} />
                        </div>
                        <span>{pct(g.checked, g.total)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {rows && (
        <div className="card table-wrap so-block so-assets">
          <h2 className="so-h2">Daftar kendaraan ({num(rows.length)})</h2>
          <table className="table dt-table so-table">
            <thead>
              <tr>
                <th>Nopol</th>
                <th>Kendaraan</th>
                <th>Status</th>
                <th>Lokasi pool</th>
                <th>Dicek</th>
                <th>Petugas</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="um-empty">
                    Tidak ada data yang cocok.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.plate_number}</td>
                  <td>{[r.model, r.model_year].filter(Boolean).join(" ") || "-"}</td>
                  <td>{r.status}</td>
                  <td>{r.location}</td>
                  <td>{r.checked_at ? fmtDateTime(r.checked_at) : "Belum dicek"}</td>
                  <td>{r.by_name ?? "-"}</td>
                  <td>
                    {[r.changed_fields ? "Diubah: " + r.changed_fields : "", r.note ?? ""]
                      .filter((x) => x)
                      .join(" - ") || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="so-sign">
        <div>
          <div>Dibuat oleh,</div>
          <div className="so-sign-line">Petugas SO</div>
        </div>
        <div>
          <div>Diketahui oleh,</div>
          <div className="so-sign-line">Procurement / Manajemen</div>
        </div>
        <p className="so-sign-note">*Nama jelas dan tanda tangan jelas</p>
      </div>
    </div>
  );
}