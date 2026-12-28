import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { POOL_ADDRESS, emailPdf, exportExcel, printTable } from "../exportTable";
import ExportButtons from "../components/ExportButtons";
import type { ExportColumn } from "../exportTable";
import { createVehicle, deleteVehicle, listCompanies, listVehicles, updateVehicle } from "../api/vehicles";
import type { VehicleRow, VehicleStatus } from "../api/vehicles";
import VehicleLabelModal from "../components/VehicleLabelModal";
import { VehicleDocSlots, VehiclePhotoSlots } from "../components/VehicleFileSlots";

const LIMIT = 20;
const STATUSES: VehicleStatus[] = ["Active", "Non-Active", "Lost", "Sold", "Disposed"];
const TYPES = ["Blackplated", "Logistic", "Motocycle"];

const COLUMNS = [
  { key: "plate_number", label: "Nopol", num: false },
  { key: "model", label: "Model", num: false },
  { key: "model_year", label: "Tahun", num: true },
  { key: "owner", label: "Owner", num: false },
  { key: "pool_location", label: "Lokasi pool", num: false },
  { key: "status", label: "Status", num: false },
  { key: "stnk_expiry_5y", label: "STNK 5 tahun", num: false },
  { key: "tax_expiry", label: "Pajak tahunan", num: false },
] as const;
type SortKey = (typeof COLUMNS)[number]["key"];

interface FormState {
  plate_number: string;
  vin: string;
  engine_number: string;
  owner: string;
  bpkb_holder: string;
  bpkb_no: string;
  vehicle_type: string;
  model: string;
  model_year: string;
  color: string;
  pool_location: string;
  status: VehicleStatus;
  stnk_expiry_5y: string;
  tax_expiry: string;
  notes: string;
}

const EMPTY: FormState = {
  plate_number: "",
  vin: "",
  engine_number: "",
  owner: "",
  bpkb_holder: "",
  bpkb_no: "",
  vehicle_type: "",
  model: "",
  model_year: "",
  color: "",
  pool_location: "",
  status: "Active",
  stnk_expiry_5y: "",
  tax_expiry: "",
  notes: "",
};

function toForm(v: VehicleRow): FormState {
  return {
    plate_number: v.plate_number,
    vin: v.vin,
    engine_number: v.engine_number,
    owner: v.owner ?? "",
    bpkb_holder: v.bpkb_holder ?? "",
    bpkb_no: v.bpkb_no ?? "",
    vehicle_type: v.vehicle_type ?? "",
    model: v.model ?? "",
    model_year: v.model_year == null ? "" : String(v.model_year),
    color: v.color ?? "",
    pool_location: v.pool_location ?? "",
    status: v.status,
    stnk_expiry_5y: v.stnk_expiry_5y ?? "",
    tax_expiry: v.tax_expiry ?? "",
    notes: v.notes ?? "",
  };
}

const nz = (s: string): string | null => (s.trim() === "" ? null : s.trim());

function daysLeft(s: string | null): number | null {
  if (!s) return null;
  const t = new Date(s + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - now.getTime()) / 86400000);
}

function dueClass(s: string | null): string {
  const d = daysLeft(s);
  if (d === null) return "";
  if (d < 0) return "veh-over";
  if (d <= 30) return "veh-soon";
  return "";
}

const EXPORT_COLS: ExportColumn<VehicleRow>[] = [
  { header: "Nopol", value: (r) => r.plate_number, width: 14 },
  { header: "Model", value: (r) => r.model, width: 26 },
  { header: "Tahun", value: (r) => r.model_year, width: 8 },
  { header: "Tipe", value: (r) => r.vehicle_type, width: 14 },
  { header: "Warna", value: (r) => r.color, width: 12 },
  { header: "Pemilik", value: (r) => r.owner, width: 30 },
  { header: "Pemegang BPKB", value: (r) => r.bpkb_holder, width: 30 },
  { header: "No. BPKB", value: (r) => r.bpkb_no, width: 18 },
  { header: "No. Rangka", value: (r) => r.vin, width: 22 },
  { header: "No. Mesin", value: (r) => r.engine_number, width: 20 },
  { header: "Lokasi Pool", value: (r) => r.pool_location, width: 14 },
  { header: "Status", value: (r) => r.status, width: 12 },
  { header: "STNK 5 Tahunan", value: (r) => (r.stnk_expiry_5y ? fmtDate(r.stnk_expiry_5y) : ""), width: 16 },
  { header: "Pajak Tahunan", value: (r) => (r.tax_expiry ? fmtDate(r.tax_expiry) : ""), width: 16 },
];
function fmtDate(s: string | null): string {
  if (!s) return "-";
  const [y, m, d] = s.split("-");
  return d + "/" + m + "/" + y;
}

export default function VehiclesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canDocs = user?.role === "admin" || user?.role === "procurement";
  const canWrite = canDocs || user?.role === "so";
  const canDocView = canDocs || user?.role === "so";
  const canDelete = user?.role === "admin";

  const [rows, setRows] = useState<VehicleRow[] | null>(null);
  const [companies, setCompanies] = useState<string[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fPool, setFPool] = useState("");
  const [fCompany, setFCompany] = useState("");
  const [sort, setSort] = useState<SortKey>("plate_number");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<FormState | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [labelFor, setLabelFor] = useState<VehicleRow | null>(null);
  const [tab, setTab] = useState<"data" | "foto" | "dokumen">("data");

  const refresh = () =>
    Promise.all([listVehicles(), listCompanies()])
      .then(([a, b]) => {
        setRows(a.data);
        setCompanies(b.data.map((c) => c.name));
        setLoadErr(null);
      })
      .catch((e: unknown) => setLoadErr(e instanceof Error ? e.message : "Gagal memuat data"));

  useEffect(() => {
    void refresh();
  }, []);

  const pools = useMemo(
    () => Array.from(new Set((rows ?? []).map((r) => r.pool_location).filter((x): x is string => !!x))).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (fStatus && r.status !== fStatus) return false;
      if (fPool && r.pool_location !== fPool) return false;
      if (fCompany && r.owner !== fCompany && r.bpkb_holder !== fCompany) return false;
      if (!k) return true;
      return [r.plate_number, r.vin, r.engine_number, r.model ?? ""].some((x) => x.toLowerCase().includes(k));
    });
  }, [rows, q, fStatus, fPool, fCompany]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      const x = a[sort];
      const y = b[sort];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const r =
        typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y), "id", { numeric: true });
      return dir === "asc" ? r : -r;
    });
    return arr;
  }, [filtered, sort, dir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / LIMIT));
  const curPage = Math.min(page, totalPages);
  const offset = (curPage - 1) * LIMIT;
  const pageRows = sorted.slice(offset, offset + LIMIT);
  const from = sorted.length > 0 ? offset + 1 : 0;
  const to = Math.min(offset + LIMIT, sorted.length);
  function exportSubtitle(): string {
    const parts: string[] = [];
    if (q.trim()) parts.push('Cari: "' + q.trim() + '"');
    if (fStatus) parts.push("Status: " + fStatus);
    if (fPool) parts.push("Lokasi pool: " + fPool);
    if (fCompany) parts.push("Perusahaan: " + fCompany);
    return parts.length > 0 ? parts.join(" | ") : "Semua data";
  }

  async function doExcel() {
    try {
      await exportExcel("kendaraan", "Kendaraan", EXPORT_COLS, sorted);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Gagal membuat file Excel");
    }
  }

  function doPdf() {
    try {
      printTable("Data Kendaraan", exportSubtitle(), EXPORT_COLS, sorted, "Alamat pool: " + POOL_ADDRESS);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Gagal membuka jendela cetak");
    }
  }

  const overdue = useMemo(
    () => (rows ?? []).filter((r) => r.status === "Active" && (dueClass(r.tax_expiry) === "veh-over" || dueClass(r.stnk_expiry_5y) === "veh-over")).length,
    [rows],
  );
  const soon = useMemo(
    () => (rows ?? []).filter((r) => r.status === "Active" && (dueClass(r.tax_expiry) === "veh-soon" || dueClass(r.stnk_expiry_5y) === "veh-soon")).length,
    [rows],
  );

  const toggleSort = (k: SortKey) => {
    if (sort === k) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(k);
      setDir("asc");
    }
    setPage(1);
  };

  const set = (k: keyof FormState, v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));

  function openNew() {
    setEditId(null);
    setForm({ ...EMPTY });
    setTab("data");
    setErr(null);
  }
  function openEdit(v: VehicleRow) {
    setEditId(v.id);
    setForm(toForm(v));
    setTab("data");
    setErr(null);
  }
  function closeForm() {
    setForm(null);
    setEditId(null);
    setErr(null);
  }

  async function save() {
    if (!form) return;
    setErr(null);
    if (form.plate_number.trim().length < 3 || form.vin.trim().length < 5 || form.engine_number.trim().length < 3) {
      setErr("Nopol, VIN, dan No. Mesin wajib diisi");
      return;
    }
    const year = form.model_year.trim() === "" ? null : Number(form.model_year);
    if (year !== null && (!Number.isInteger(year) || year < 1980 || year > 2100)) {
      setErr("Tahun tidak valid");
      return;
    }
    const body = {
      plate_number: form.plate_number.trim(),
      vin: form.vin.trim(),
      engine_number: form.engine_number.trim(),
      owner: nz(form.owner),
      bpkb_holder: nz(form.bpkb_holder),
      bpkb_no: nz(form.bpkb_no),
      vehicle_type: nz(form.vehicle_type),
      model: nz(form.model),
      model_year: year,
      color: nz(form.color),
      pool_location: nz(form.pool_location),
      status: form.status,
      stnk_expiry_5y: nz(form.stnk_expiry_5y),
      tax_expiry: nz(form.tax_expiry),
      notes: nz(form.notes),
    };
    setBusy(true);
    try {
      if (editId === null) await createVehicle(body);
      else await updateVehicle(editId, body);
      closeForm();
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal menyimpan");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (editId === null || !form) return;
    if (!window.confirm("Hapus kendaraan " + form.plate_number + "?")) return;
    setBusy(true);
    try {
      await deleteVehicle(editId);
      closeForm();
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal menghapus");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page assets-page">
      <div className="veh-head">
        <h1>Kendaraan</h1>
        {canDocs && (
          <button type="button" className="veh-btn veh-primary" onClick={openNew}>
            Tambah kendaraan
          </button>
        )}
      </div>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari nopol, VIN, no. mesin, atau model..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          value={fStatus}
          onChange={(e) => {
            setFStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={fPool}
          onChange={(e) => {
            setFPool(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua lokasi pool</option>
          {pools.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={fCompany}
          onChange={(e) => {
            setFCompany(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua perusahaan</option>
          {companies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <ExportButtons count={sorted.length} onExcel={() => void doExcel()} onPdf={doPdf} onEmail={() => void emailPdf("Data Kendaraan", exportSubtitle(), "data_kendaraan", EXPORT_COLS, sorted, "Alamat pool: " + POOL_ADDRESS).catch((e: unknown) => window.alert(e instanceof Error ? e.message : "Gagal menyiapkan email"))} />
      </div>

      {(overdue > 0 || soon > 0) && (
        <p className="veh-summary">
          {overdue > 0 && <span className="veh-over">{overdue} unit aktif lewat jatuh tempo</span>}
          {overdue > 0 && soon > 0 && " | "}
          {soon > 0 && <span className="veh-soon">{soon} unit jatuh tempo dalam 30 hari</span>}
        </p>
      )}

      {loadErr && <p className="error">{loadErr}</p>}

      <div className="card table-wrap" style={{ opacity: rows === null ? 0.6 : 1 }}>
        <table className="table">
          <thead>
            <tr>
              <th className="num">No</th>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  className={c.num ? "num" : undefined}
                  aria-sort={sort === c.key ? (dir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button
                    type="button"
                    className={`th-sort${sort === c.key ? " active" : ""}`}
                    onClick={() => toggleSort(c.key)}
                  >
                    {c.label}
                    <span className="sort-icon" aria-hidden="true">
                      {sort === c.key ? (dir === "asc" ? "\u25B2" : "\u25BC") : "\u2195"}
                    </span>
                  </button>
                </th>
              ))}
              <th>Label</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((v, i) => (
              <tr key={v.id}>
                <td className="num">{offset + i + 1}</td>
                <td className="mono">{v.plate_number}</td>
                <td>{v.model ?? "-"}</td>
                <td className="num">{v.model_year ?? "-"}</td>
                <td>{v.owner ?? "-"}</td>
                <td>{v.pool_location ?? "-"}</td>
                <td>{v.status}</td>
                <td className={dueClass(v.stnk_expiry_5y)}>{fmtDate(v.stnk_expiry_5y)}</td>
                <td className={dueClass(v.tax_expiry)}>{fmtDate(v.tax_expiry)}</td>
                <td>
                  <button
                    type="button"
                    className="btn-label"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLabelFor(v);
                    }}
                  >
                    Label
                  </button>
                </td>
                <td>
                  <button type="button" className="btn-label" onClick={() => navigate("/opname/k/" + encodeURIComponent(v.plate_number.replace(/\s+/g, "")))}>
                Cek
              </button>{" "}
              <button type="button" className="btn-label" onClick={() => openEdit(v)}>
                    {canWrite ? "Edit" : "Detail"}
                  </button>
                </td>
              </tr>
            ))}
            {rows !== null && pageRows.length === 0 && (
              <tr>
                <td colSpan={11}>Tidak ada data</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {rows !== null && (
        <div className="pager">
          <span>
            {from}-{to} dari {sorted.length}
          </span>
          <button disabled={curPage <= 1} onClick={() => setPage(curPage - 1)}>
            Sebelumnya
          </button>
          <span>
            Hal. {curPage} / {totalPages}
          </span>
          <button disabled={curPage >= totalPages} onClick={() => setPage(curPage + 1)}>
            Berikutnya
          </button>
        </div>
      )}

      {labelFor && (
        <VehicleLabelModal plate={labelFor.plate_number} owner={labelFor.owner} onClose={() => setLabelFor(null)} />
      )}
      {form && (
        <div className="veh-overlay" onClick={closeForm}>
          <div className="veh-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editId === null ? "Tambah kendaraan" : "Kendaraan " + form.plate_number}</h2>
            <div className="au-switch veh-tabs" style={{ maxWidth: 420 }}>
              <button type="button" className={tab === "data" ? "on" : ""} onClick={() => setTab("data")}>
                Data
              </button>
              <button
                type="button"
                className={tab === "foto" ? "on" : ""}
                disabled={editId === null}
                title={editId === null ? "Simpan kendaraan dulu" : undefined}
                onClick={() => setTab("foto")}
              >
                Foto
              </button>
              {canDocView && (
                <button
                  type="button"
                  className={tab === "dokumen" ? "on" : ""}
                  disabled={editId === null}
                  title={editId === null ? "Simpan kendaraan dulu" : undefined}
                  onClick={() => setTab("dokumen")}
                >
                  Dokumen
                </button>
              )}
            </div>
            {tab === "data" && (
              <>
            <fieldset disabled={!canWrite || busy} className="veh-grid">
              <label>
                Nopol *
                <input value={form.plate_number} onChange={(e) => set("plate_number", e.target.value)} />
              </label>
              <label>
                Status
                <select value={form.status} onChange={(e) => set("status", e.target.value)}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                VIN *
                <input value={form.vin} onChange={(e) => set("vin", e.target.value)} />
              </label>
              <label>
                No. mesin *
                <input value={form.engine_number} onChange={(e) => set("engine_number", e.target.value)} />
              </label>
              <label>
                Owner (Current Owner)
                <input list="veh-companies" value={form.owner} onChange={(e) => set("owner", e.target.value)} />
              </label>
              <label>
                Pemegang BPKB (Company)
                <input list="veh-companies" value={form.bpkb_holder} onChange={(e) => set("bpkb_holder", e.target.value)} />
              </label>
              <label>
                Model
                <input value={form.model} onChange={(e) => set("model", e.target.value)} />
              </label>
              <label>
                Tahun
                <input value={form.model_year} onChange={(e) => set("model_year", e.target.value)} />
              </label>
              <label>
                Tipe
                <input list="veh-types" value={form.vehicle_type} onChange={(e) => set("vehicle_type", e.target.value)} />
              </label>
              <label>
                Warna
                <input value={form.color} onChange={(e) => set("color", e.target.value)} />
              </label>
              <label>
                Lokasi pool
                <input list="veh-pools" value={form.pool_location} onChange={(e) => set("pool_location", e.target.value)} />
              </label>
              <label>
                No. BPKB
                <input value={form.bpkb_no} onChange={(e) => set("bpkb_no", e.target.value)} />
              </label>
              <label>
                STNK 5 tahun (jatuh tempo)
                <input type="date" value={form.stnk_expiry_5y} onChange={(e) => set("stnk_expiry_5y", e.target.value)} />
              </label>
              <label>
                Pajak tahunan (jatuh tempo)
                <input type="date" value={form.tax_expiry} onChange={(e) => set("tax_expiry", e.target.value)} />
              </label>
              <label className="veh-wide">
                Catatan
                <textarea rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
              </label>
            </fieldset>
            <datalist id="veh-companies">
              {companies.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <datalist id="veh-types">
              {TYPES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <datalist id="veh-pools">
              {pools.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
              </>
            )}
            {tab === "foto" && editId !== null && <VehiclePhotoSlots vehicleId={editId} canEdit={canWrite} />}
            {tab === "dokumen" && canDocView && editId !== null && <VehicleDocSlots vehicleId={editId} canDelete={canDocs} />}
            {err && <p className="veh-error">{err}</p>}
            <div className="veh-actions">
              {canDelete && editId !== null && (
                <button type="button" className="veh-btn veh-danger" disabled={busy} onClick={() => void remove()}>
                  Hapus
                </button>
              )}
              <span className="veh-spacer" />
              <button type="button" className="veh-btn" onClick={closeForm}>
                {canWrite ? "Batal" : "Tutup"}
              </button>
              {canWrite && (
                <button type="button" className="veh-btn veh-primary" disabled={busy} onClick={() => void save()}>
                  {busy ? "Menyimpan..." : "Simpan"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
