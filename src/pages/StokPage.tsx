import { useEffect, useMemo, useState } from "react";
import { ApiError } from "../api/client";
import { addOpeningStock, listStock, listStockMoves, reduceStock } from "../api/stock";
import { getPrMaster } from "../api/pr";
import type { PrMaster } from "../api/pr";
import type { StockItem, StockMove } from "../api/stock";
import { fmtDateTime } from "./prStatus";
import { useAuth } from "../auth/auth-context";
import ExportButtons from "../components/ExportButtons";
import { emailPdf, exportExcel, printTable } from "../exportTable";
import type { ExportColumn } from "../exportTable";

type SortKey = "item_name" | "entity_code" | "site" | "qty" | "updated_at";

const TYPE_LABEL: Record<string, string> = {
  in: "Masuk",
  out: "Keluar",
  adjust: "Koreksi",
};

const num = (n: number) => n.toLocaleString("id-ID");
function fmtUpd(v: string): string {
  const d = new Date(v);
  if (isNaN(d.getTime())) return v;
  return d.toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });
}

const EXPORT_COLS: ExportColumn<StockItem>[] = [
  { header: "Barang", value: (r) => r.item_name, width: 36 },
  { header: "Perusahaan", value: (r) => r.entity_code, width: 12 },
  { header: "Site", value: (r) => r.site, width: 22 },
  { header: "Jumlah", value: (r) => r.qty, width: 10 },
  { header: "Satuan", value: (r) => r.unit, width: 10 },
  { header: "Update terakhir", value: (r) => fmtUpd(r.updated_at), width: 18 },
];

export default function StokPage() {
  const { user } = useAuth();
  const canUse = user?.role !== "procurement";
  const [rows, setRows] = useState<StockItem[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("");
  const [site, setSite] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("item_name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [view, setView] = useState<StockItem | null>(null);
  const [moves, setMoves] = useState<StockMove[] | null>(null);
  const [moveErr, setMoveErr] = useState("");

  useEffect(() => {
    listStock()
      .then((r) => setRows(r.data))
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Gagal memuat stok"),
      );
  }, []);

  const entities = useMemo(
    () => Array.from(new Set((rows ?? []).map((r) => r.entity_code))).sort(),
    [rows],
  );
  const sites = useMemo(
    () => Array.from(new Set((rows ?? []).map((r) => r.site))).sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (entity === "" || r.entity_code === entity) &&
        (site === "" || r.site === site) &&
        (q === "" ||
          (r.item_name + " " + r.site + " " + r.entity_code)
            .toLowerCase()
            .includes(q)),
    );
  }, [rows, search, entity, site]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const x = a[sortKey];
      const y = b[sortKey];
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return (
        String(x).localeCompare(String(y), "id", { numeric: true }) * dir
      );
    });
  }, [filtered, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const start = cur * pageSize;
  const shown = sorted.slice(start, start + pageSize);
  const exportSubtitle = (): string => {
    const parts: string[] = [];
    if (entity) parts.push("Perusahaan: " + entity);
    if (site) parts.push("Site: " + site);
    if (search.trim()) parts.push("Cari: " + search.trim());
    return parts.length ? parts.join(" | ") : "Semua data";
  };

  const doExcel = async () => {
    try {
      await exportExcel("data_stok", "Data Stok", EXPORT_COLS, sorted);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Export gagal");
    }
  };

  const doPdf = () => {
    try {
      printTable("Data Stok", exportSubtitle(), EXPORT_COLS, sorted);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Export gagal");
    }
  };

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(0);
  };

  const th = (label: string, key: SortKey) => (
    <th
      className={"sortable" + (sortKey === key ? " sort-" + sortDir : "")}
      onClick={() => toggleSort(key)}
    >
      {label}
    </th>
  );

  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [useErr, setUseErr] = useState("");

  const doUse = async (r: StockItem) => {
    const qty = Number(drafts[r.id] ?? "");
    if (!(qty > 0)) {
      setUseErr("Isi jumlah pemakaian lebih dari 0");
      return;
    }
    if (qty > r.qty) {
      setUseErr("Jumlah melebihi stok (" + num(r.qty) + " " + r.unit + ")");
      return;
    }
    setBusyId(r.id);
    setUseErr("");
    try {
      await reduceStock(r.id, qty);
      setDrafts((d) => {
        const n = { ...d };
        delete n[r.id];
        return n;
      });
      const fresh = await listStock();
      setRows(fresh.data);
    } catch (e) {
      setUseErr(e instanceof ApiError ? e.message : "Gagal memperbarui stok");
    } finally {
      setBusyId(null);
    }
  };

  const isPeminta = user?.role === "peminta";
  const [openAdd, setOpenAdd] = useState(false);
  const [master, setMaster] = useState<PrMaster | null>(null);
  const EMPTY_ADD = { entity_id: "", site: "", item_name: "", unit: "", qty: "" };
  const [af, setAf] = useState(EMPTY_ADD);
  const [addErr, setAddErr] = useState("");
  const [adding, setAdding] = useState(false);

  const names = useMemo(
    () => Array.from(new Set((rows ?? []).map((r) => r.item_name))).sort(),
    [rows],
  );

  const openAddDlg = () => {
    setAf(EMPTY_ADD);
    setAddErr("");
    setOpenAdd(true);
    if (!master) {
      getPrMaster()
        .then(setMaster)
        .catch((e) =>
          setAddErr(e instanceof ApiError ? e.message : "Gagal memuat data master"),
        );
    }
  };

  const submitAdd = async () => {
    const qty = Number(af.qty);
    if (!af.entity_id || !af.site || !af.item_name.trim() || !af.unit) {
      setAddErr("Lengkapi perusahaan, site, nama barang, dan satuan");
      return;
    }
    if (!(qty > 0)) {
      setAddErr("Jumlah harus lebih dari 0");
      return;
    }
    setAdding(true);
    setAddErr("");
    try {
      await addOpeningStock({
        entity_id: Number(af.entity_id),
        site: af.site,
        item_name: af.item_name.trim(),
        unit: af.unit,
        qty,
      });
      const fresh = await listStock();
      setRows(fresh.data);
      setOpenAdd(false);
    } catch (e) {
      setAddErr(e instanceof ApiError ? e.message : "Gagal menyimpan stok awal");
    } finally {
      setAdding(false);
    }
  };

  const openMoves = (r: StockItem) => {
    setView(r);
    setMoves(null);
    setMoveErr("");
    listStockMoves(r.id)
      .then((m) => setMoves(m.data))
      .catch((e) =>
        setMoveErr(e instanceof ApiError ? e.message : "Gagal memuat riwayat"),
      );
  };

  return (
    <div className="page assets-page">
      <h1>Data Stok</h1>
      <div className="toolbar dt-toolbar">
        <input
          type="search"
          className="dt-search"
          placeholder="Cari barang, site, perusahaan..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <select
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Semua perusahaan</option>
          {entities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={site}
          onChange={(e) => {
            setSite(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Semua site</option>
          {sites.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      <ExportButtons count={sorted.length} onExcel={() => void doExcel()} onPdf={doPdf} onEmail={() => void emailPdf("Data Stok", exportSubtitle(), "data_stok", EXPORT_COLS, sorted).catch((e: unknown) => window.alert(e instanceof Error ? e.message : "Gagal menyiapkan email"))} />
        {isPeminta && (<button type="button" className="btn-receive" onClick={openAddDlg}>Tambah stok awal</button>)}
      </div>
      {error && <p className="error">{error}</p>}
      {useErr && <p className="error">{useErr}</p>}
      {rows === null && !error && <p className="um-empty">Memuat...</p>}
      {rows !== null && (
        <div className="card table-wrap">
          <table className="table dt-table">
            <thead>
              <tr>
                {th("Barang", "item_name")}
                {th("Perusahaan", "entity_code")}
                {th("Site", "site")}
                {th("Stok", "qty")}
                {th("Diperbarui", "updated_at")}
                <th>Riwayat</th>
                {canUse && <th>Pakai / keluar</th>}
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={canUse ? 7 : 6} className="um-empty">
                    {rows.length === 0
                      ? "Belum ada stok. Stok bertambah saat barang habis pakai diterima, atau lewat Tambah stok awal."
                      : "Tidak ada data yang cocok."}
                  </td>
                </tr>
              )}
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{r.item_name}</td>
                  <td>{r.entity_code}</td>
                  <td>{r.site}</td>
                  <td>
                    {num(r.qty)} {r.unit}
                  </td>
                  <td>{fmtDateTime(r.updated_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-label"
                      onClick={() => openMoves(r)}
                    >
                      Riwayat
                    </button>
                  </td>
                  {canUse && (
                  <td>
                    <div className="stok-use">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Jumlah"
                        value={drafts[r.id] ?? ""}
                        onChange={(e) =>
                          setDrafts((d) => ({ ...d, [r.id]: e.target.value }))
                        }
                      />
                      <span className="stok-unit">{r.unit}</span>
                      <button
                        type="button"
                        className="btn-receive"
                        disabled={busyId === r.id || !(Number(drafts[r.id] ?? "") > 0)}
                        onClick={() => doUse(r)}
                      >
                        Update
                      </button>
                    </div>
                  </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="dt-footer">
            <div>
              {sorted.length === 0
                ? "0 data"
                : "Menampilkan " +
                  (start + 1) +
                  "-" +
                  Math.min(start + pageSize, sorted.length) +
                  " dari " +
                  sorted.length}
            </div>
            <div className="dt-pager">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(0);
                }}
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} per halaman
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={cur === 0}
                onClick={() => setPage(cur - 1)}
              >
                Sebelumnya
              </button>
              <span>
                Hal {cur + 1} / {pages}
              </span>
              <button
                type="button"
                disabled={cur >= pages - 1}
                onClick={() => setPage(cur + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      )}

      {openAdd && (
        <div className="modal-backdrop" onClick={() => setOpenAdd(false)}>
          <div
            className="modal-box stok-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Tambah stok awal</h2>
            <p>Untuk barang yang sudah ada sebelum sistem ini dipakai.</p>
            {addErr && <p className="error">{addErr}</p>}
            <div className="stok-add">
              <label>
                <span>Perusahaan</span>
                <select
                  value={af.entity_id}
                  onChange={(e) => setAf({ ...af, entity_id: e.target.value })}
                >
                  <option value="">Pilih perusahaan</option>
                  {(master?.entities ?? []).map((en) => (
                    <option key={en.id} value={en.id}>
                      {en.code} - {en.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Site</span>
                <select
                  value={af.site}
                  onChange={(e) => setAf({ ...af, site: e.target.value })}
                >
                  <option value="">Pilih site</option>
                  {(master?.sites ?? []).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Nama barang</span>
                <input
                  type="text"
                  list="stok-names"
                  maxLength={100}
                  value={af.item_name}
                  onChange={(e) => setAf({ ...af, item_name: e.target.value })}
                />
                <datalist id="stok-names">
                  {names.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </label>
              <div className="stok-add-row">
                <label>
                  <span>Jumlah</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={af.qty}
                    onChange={(e) => setAf({ ...af, qty: e.target.value })}
                  />
                </label>
                <label>
                  <span>Satuan</span>
                  <select
                    value={af.unit}
                    onChange={(e) => setAf({ ...af, unit: e.target.value })}
                  >
                    <option value="">Pilih satuan</option>
                    {(master?.units ?? []).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={() => setOpenAdd(false)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-receive"
                disabled={adding}
                onClick={submitAdd}
              >
                {adding ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {view && (
        <div className="modal-backdrop" onClick={() => setView(null)}>
          <div
            className="modal-box stok-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Riwayat stok: {view.item_name}</h2>
            <p>
              {view.entity_code} - {view.site} - stok sekarang {num(view.qty)}{" "}
              {view.unit}
            </p>
            {moveErr && <p className="error">{moveErr}</p>}
            {moves === null && !moveErr && <p>Memuat...</p>}
            {moves !== null && moves.length === 0 && <p>Belum ada pergerakan.</p>}
            {moves !== null && moves.length > 0 && (
              <ul className="stok-moves">
                {moves.map((m) => (
                  <li key={m.id}>
                    <span className="pr-h-time">{fmtDateTime(m.created_at)}</span>
                    <span>{TYPE_LABEL[m.move_type] ?? m.move_type}</span>
                    <span>
                      {(m.move_type === "out" ? "-" : "+") +
                        num(Math.abs(m.change_qty))}{" "}
                      {view.unit}
                    </span>
                    <span className="pr-h-note">
                      {[m.ref_code, m.by_name, m.note]
                        .filter((x) => x)
                        .join(" - ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="modal-actions">
              <button type="button" onClick={() => setView(null)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
