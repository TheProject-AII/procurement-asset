import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { getPrAssets, listPrAdmin, setPrStatus } from "../api/pr";
import type { PrAdminItem, PrAssetsInfo, PrStatus } from "../api/pr";
import PdfIcon from "../components/PdfIcon";
import { fmtDate, prBadgeClass, prStatusLabel, rupiah } from "./prStatus";

const NEXT: Record<PrStatus, PrStatus[]> = {
  submitted: ["checking", "cancelled"],
  checking: ["revision", "to_finance", "cancelled"],
  revision: ["checking", "cancelled"],
  to_finance: ["awaiting_director", "revision", "cancelled"],
  awaiting_director: ["approved", "revision", "cancelled"],
  approved: ["purchased", "cancelled"],
  purchased: [],
  received: [],
  cancelled: [],
};

const FILTERS: PrStatus[] = [
  "submitted",
  "checking",
  "revision",
  "to_finance",
  "awaiting_director",
  "approved",
  "purchased",
  "received",
  "cancelled",
];

const MEMO_STATUSES: PrStatus[] = [
  "to_finance",
  "awaiting_director",
  "approved",
  "purchased",
  "received",
];

type SortKey =
  | "code"
  | "created_at"
  | "requester_name"
  | "site"
  | "item_count"
  | "est_total"
  | "status";

export default function ProcurementPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<PrAdminItem[] | null>(null);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [edit, setEdit] = useState<PrAdminItem | null>(null);
  const [editStatus, setEditStatus] = useState("");
  const [editNote, setEditNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modalErr, setModalErr] = useState("");
  const [regPr, setRegPr] = useState<PrAdminItem | null>(null);
  const [regInfo, setRegInfo] = useState<PrAssetsInfo | null>(null);
  const [regErr, setRegErr] = useState("");

  const openReg = (r: PrAdminItem) => {
    setRegPr(r);
    setRegInfo(null);
    setRegErr("");
    getPrAssets(r.id)
      .then(setRegInfo)
      .catch((e) =>
        setRegErr(e instanceof ApiError ? e.message : "Gagal memuat data"),
      );
  };

  const load = useCallback(() => {
    listPrAdmin(filter || undefined)
      .then((r) => setRows(r.data))
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Gagal memuat data"),
      );
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!rows) return [];
    if (q === "") return rows;
    return rows.filter((r) =>
      [r.code, r.requester_name, r.site, r.division ?? "", prStatusLabel(r.status)]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [rows, search]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const x = sortKey === "status" ? prStatusLabel(a.status) : a[sortKey];
      const y = sortKey === "status" ? prStatusLabel(b.status) : b[sortKey];
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return (
        String(x ?? "").localeCompare(String(y ?? ""), "id", { numeric: true }) *
        dir
      );
    });
  }, [filtered, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const start = cur * pageSize;
  const shown = sorted.slice(start, start + pageSize);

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

  const openEdit = (r: PrAdminItem) => {
    setEdit(r);
    setEditStatus("");
    setEditNote("");
    setModalErr("");
  };

  const saveEdit = async () => {
    if (!edit || !editStatus) return;
    setBusy(true);
    setModalErr("");
    try {
      await setPrStatus(edit.id, editStatus as PrStatus, editNote.trim() || null);
      const id = edit.id;
      const goMemo = editStatus === "to_finance";
      setEdit(null);
      if (goMemo) {
        navigate("/permintaan/riwayat/" + id);
      } else {
        load();
      }
    } catch (e) {
      setModalErr(e instanceof ApiError ? e.message : "Gagal menyimpan");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page assets-page">
      <h1>Procurement</h1>
      <div className="toolbar dt-toolbar">
        <input
          type="search"
          className="dt-search"
          placeholder="Cari kode, peminta, site, divisi, status..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="">Semua status</option>
          {FILTERS.map((s) => (
            <option key={s} value={s}>
              {prStatusLabel(s)}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      {rows === null && !error && <p className="um-empty">Memuat...</p>}
      {rows !== null && (
        <div className="card table-wrap">
          <table className="table dt-table">
            <thead>
              <tr>
                {th("Kode", "code")}
                {th("Tanggal", "created_at")}
                {th("Peminta", "requester_name")}
                {th("Site", "site")}
                {th("Barang", "item_count")}
                {th("Estimasi", "est_total")}
                {th("Status", "status")}
                <th>Memo</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={9} className="um-empty">
                    Tidak ada permintaan.
                  </td>
                </tr>
              )}
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={"/permintaan/riwayat/" + r.id}>{r.code}</Link>
                  </td>
                  <td>{fmtDate(r.created_at)}</td>
                  <td>{r.requester_name}</td>
                  <td>{r.site}</td>
                  <td>{r.item_count}</td>
                  <td>{r.est_total > 0 ? rupiah(r.est_total) : "-"}</td>
                  <td className="wrap">
                    <span className={prBadgeClass(r.status)}>
                      {prStatusLabel(r.status)}
                    </span>
                    {r.status_note && (
                      <div className="pr-note">{r.status_note}</div>
                    )}
                  </td>
                  <td>
                    {MEMO_STATUSES.includes(r.status) && r.funding_mode ? (
                      <Link className="btn-pdf" to={"/procurement/memo/" + r.id}>
                        <PdfIcon size={16} /> Cetak memo
                      </Link>
                    ) : (
                      MEMO_STATUSES.includes(r.status) ? (<Link to={"/permintaan/riwayat/" + r.id}>Atur dana dulu</Link>) : ("-")
                    )}
                  </td>
                  <td>
                    {NEXT[r.status].length === 0 ? (r.status === "received" && r.asset_qty > 0 ? (r.asset_qty > r.asset_done ? (<button type="button" className="btn-receive" onClick={() => openReg(r)}>Daftarkan aset ({r.asset_done}/{r.asset_qty})</button>) : (<span className="pr-asset-wait">Aset terdaftar</span>)) : ("-")) : (
                      <button
                        type="button"
                        className="btn-label"
                        onClick={() => openEdit(r)}
                      >
                        Ubah status
                      </button>
                    )}
                  </td>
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

      {regPr && (
        <div className="modal-backdrop" onClick={() => setRegPr(null)}>
          <div
            className="modal-box stok-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Daftarkan aset {regPr.code}</h2>
            {regErr && <p className="error">{regErr}</p>}
            {!regInfo && !regErr && <p>Memuat...</p>}
            {regInfo &&
              regInfo.items.map((it) => {
                const slots = Math.max(0, Math.round(it.qty));
                return (
                  <div key={it.id} className="pr-asset-item">
                    <div className="pr-asset-name">
                      {it.item_name}{" "}
                      <span className="pr-asset-count">
                        {it.assets.length} dari {slots} terdaftar
                      </span>
                    </div>
                    <ul className="pr-asset-slots">
                      {Array.from({ length: slots }, (_, n) => {
                        const a = it.assets[n];
                        return (
                          <li key={n}>
                            <span>Unit {n + 1}</span>
                            {a ? (
                              <Link to={"/aset/" + a.asset_code + "/edit"}>
                                {a.asset_code}
                              </Link>
                            ) : n === it.assets.length ? (
                              <Link
                                className="btn-receive"
                                to={"/aset/baru?pr=" + regPr.id + "&item=" + it.id}
                              >
                                Daftarkan
                              </Link>
                            ) : (
                              <span className="pr-asset-wait">
                                Menunggu unit sebelumnya
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            <div className="modal-actions">
              <button type="button" onClick={() => setRegPr(null)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {edit && (
        <div
          className="modal-backdrop"
          onClick={() => !busy && setEdit(null)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Ubah status {edit.code}</h2>
            <p>
              Status sekarang:{" "}
              <span className={prBadgeClass(edit.status)}>
                {prStatusLabel(edit.status)}
              </span>
            </p>
            <label className="form-field">
              Status baru
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
              >
                <option value="">Pilih status...</option>
                {NEXT[edit.status].map((s) => (
                  <option key={s} value={s}>
                    {prStatusLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              {editStatus === "revision" ? "Catatan revisi (wajib)" : "Catatan (opsional)"}
              <input
                type="text"
                maxLength={500}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
              />
            </label>
            {modalErr && <p className="error">{modalErr}</p>}
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={() => setEdit(null)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-receive"
                disabled={
                  busy || !editStatus || (editStatus === "revision" && !editNote.trim())
                }
                onClick={saveEdit}
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
