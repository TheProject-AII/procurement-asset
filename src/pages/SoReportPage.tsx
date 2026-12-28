import { useEffect, useState } from "react";
import ExportButtons from "../components/ExportButtons";
import { emailPdf } from "../exportTable";
import type { ExportColumn } from "../exportTable";
import { ApiError } from "../api/client";
import { getOpnameSummary, listOpnameAssets } from "../api/opnameReport";
import type { OpnameAssetRow, OpnameSummary } from "../api/opnameReport";
import { fmtDateTime } from "./prStatus";
import type { ReactNode } from "react";
import VehicleSoReport from "../components/VehicleSoReport";

type Group = { key: string; label: string; total: number; checked: number };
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

const EXPORT_COLS: ExportColumn<OpnameAssetRow>[] = [
  { header: "Kode", value: (r) => r.asset_code, width: 18 },
  { header: "Nama aset", value: (r) => r.asset_name, width: 32 },
  { header: "Perusahaan", value: (r) => r.entity_code, width: 12 },
  { header: "Divisi", value: (r) => r.division_code, width: 12 },
  { header: "Lokasi", value: (r) => r.location, width: 20 },
  { header: "Dicek", value: (r) => (r.checked_at ? fmtDateTime(r.checked_at) : "Belum dicek"), width: 18 },
  { header: "Petugas", value: (r) => r.by_name ?? "-", width: 16 },
  { header: "Keterangan", value: (r) => soNote(r), width: 30 },
];
function GroupTable({
  title,
  first,
  items,
}: {
  title: string;
  first: string;
  items: Group[];
}) {
  return (
    <div className="card table-wrap so-block">
      <h2 className="so-h2">{title}</h2>
      <table className="table dt-table so-table">
        <thead>
          <tr>
            <th>{first}</th>
            <th>Total</th>
            <th>Sudah dicek</th>
            <th>Belum</th>
            <th>Progres</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr>
              <td colSpan={5} className="um-empty">
                Tidak ada data.
              </td>
            </tr>
          )}
          {items.map((g) => (
            <tr key={g.key}>
              <td>{g.label}</td>
              <td>{num(g.total)}</td>
              <td>{num(g.checked)}</td>
              <td>{num(g.total - g.checked)}</td>
              <td>
                <div className="so-prog">
                  <div className="so-bar">
                    <div
                      className="so-bar-fill"
                      style={{ width: pctNum(g.checked, g.total) + "%" }}
                    />
                  </div>
                  <span>{pct(g.checked, g.total)}%</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AssetReport({ switcher }: { switcher: ReactNode }) {
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(todayStr());
  const [entity, setEntity] = useState("");
  const [location, setLocation] = useState("");
  const [state, setState] = useState<StateFilter>("all");
  const [sum, setSum] = useState<OpnameSummary | null>(null);
  const [rows, setRows] = useState<OpnameAssetRow[] | null>(null);
  const [error, setError] = useState("");
  const [entOpts, setEntOpts] = useState<{ code: string; name: string }[]>([]);
  const [locOpts, setLocOpts] = useState<string[]>([]);

  const badPeriod = !from || !to || from > to;

  useEffect(() => {
    if (!from || !to || from > to) return;
    let off = false;
    getOpnameSummary({ from, to, entity: entity || undefined })
      .then((r) => {
        if (off) return;
        setSum(r);
        setError("");
        setLocOpts(r.by_location.map((x) => x.name));
        if (entity === "") {
          setEntOpts(r.by_entity.map((x) => ({ code: x.code, name: x.name })));
        }
      })
      .catch((e) => {
        if (!off) setError(e instanceof ApiError ? e.message : "Gagal memuat laporan");
      });
    return () => {
      off = true;
    };
  }, [from, to, entity]);

  useEffect(() => {
    if (!from || !to || from > to) return;
    let off = false;
    listOpnameAssets({
      from,
      to,
      entity: entity || undefined,
      location: location || undefined,
      state: state === "all" ? undefined : state,
    })
      .then((r) => {
        if (!off) setRows(r.data);
      })
      .catch((e) => {
        if (!off) setError(e instanceof ApiError ? e.message : "Gagal memuat daftar aset");
      });
    return () => {
      off = true;
    };
  }, [from, to, entity, location, state]);

  const entLabel = entity === "" ? "Semua perusahaan" : entity;

  const stLabel = state === "checked" ? "Sudah dicek" : state === "unchecked" ? "Belum dicek" : "Semua aset";
  const soSubtitle =
    "Periode: " + dmy(from) + " s/d " + dmy(to) + " | Perusahaan: " + entLabel +
    (location ? " | Lokasi: " + location : "") + " | " + stLabel +
    (sum ? " | Total: " + num(sum.total) + ", sudah dicek: " + num(sum.checked) + ", belum: " + num(sum.unchecked) : "");

  return (
    <div className="page so-report">
      {switcher}
      <h1 className="so-noprint">Laporan Stok Opname</h1>

      <div className="so-print-head">
        <div className="memo-logos so-logos">
          <img src="/logos/aii.png" alt="AII" />
          <img src="/logos/ganbaru.png" alt="GTP" />
          <img src="/logos/mak.png" alt="MAK" />
          <img src="/logos/ias.png" alt="IAS" />
          <img src="/logos/mui.png" alt="MUI" />
        </div>
        <h1>LAPORAN STOK OPNAME</h1>
        <p>
          Periode: {dmy(from)} s/d {dmy(to)}
        </p>
        <p>
          Perusahaan: {entLabel}
          {location ? " | Lokasi: " + location : ""}
        </p>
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
        <select
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setLocation("");
          }}
        >
          <option value="">Semua perusahaan</option>
          {entOpts.map((en) => (
            <option key={en.code} value={en.code}>
              {en.code} - {en.name}
            </option>
          ))}
        </select>
        <select value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Semua lokasi</option>
          {locOpts.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select value={state} onChange={(e) => setState(e.target.value as StateFilter)}>
          <option value="all">Semua aset</option>
          <option value="checked">Sudah dicek</option>
          <option value="unchecked">Belum dicek</option>
        </select>
        <ExportButtons count={rows ? rows.length : 0} onPdf={() => window.print()} onEmail={() => void emailPdf("Laporan Stok Opname", soSubtitle, "laporan_so_aset", EXPORT_COLS, rows ?? []).catch((e: unknown) => window.alert(e instanceof Error ? e.message : "Gagal menyiapkan email"))} />
      </div>

      {badPeriod && <p className="error">Periode tidak valid: tanggal awal harus sebelum tanggal akhir.</p>}
      {error && <p className="error">{error}</p>}
      {!sum && !error && !badPeriod && <p className="um-empty">Memuat...</p>}

      {sum && (
        <>
          <div className="kpis">
            <div className="card">
              <div className="kpi-label">Total aset</div>
              <div className="kpi-value">{num(sum.total)}</div>
              <div className="kpi-note">tidak termasuk Disposed dan Lost</div>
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

          <GroupTable
            title="Progres per lokasi"
            first="Lokasi"
            items={sum.by_location.map((g) => ({
              key: g.name,
              label: g.name,
              total: g.total,
              checked: g.checked,
            }))}
          />
          <GroupTable
            title="Progres per perusahaan"
            first="Perusahaan"
            items={sum.by_entity.map((g) => ({
              key: g.code,
              label: g.code + " - " + g.name,
              total: g.total,
              checked: g.checked,
            }))}
          />
        </>
      )}

      {rows && (
        <div className="card table-wrap so-block so-assets">
          <h2 className="so-h2">Daftar aset ({num(rows.length)})</h2>
          <table className="table dt-table so-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama aset</th>
                <th>Perusahaan</th>
                <th>Divisi</th>
                <th>Lokasi</th>
                <th>Dicek</th>
                <th>Petugas</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="um-empty">
                    Tidak ada data yang cocok.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.asset_code}>
                  <td>{r.asset_code}</td>
                  <td>{r.asset_name}</td>
                  <td>{r.entity_code}</td>
                  <td>{r.division_code}</td>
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

export default function SoReportPage() {
  const [tab, setTab] = useState<"aset" | "kendaraan">("aset");
  const switcher = (
    <div className="au-switch so-noprint" style={{ marginBottom: 12 }}>
      <button type="button" className={tab === "aset" ? "on" : ""} onClick={() => setTab("aset")}>
        Aset
      </button>
      <button type="button" className={tab === "kendaraan" ? "on" : ""} onClick={() => setTab("kendaraan")}>
        Kendaraan
      </button>
    </div>
  );
  return tab === "aset" ? <AssetReport switcher={switcher} /> : <VehicleSoReport switcher={switcher} />;
}