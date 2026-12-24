import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { ApiError } from "../api/client";
import {
  cancelAuction,
  createAuction,
  deleteAuction,
  getAuction,
  getAuctionCandidates,
  getVehicleAuctionCandidates,
  listAuctions,
  markAuctionSold,
  publishAuction,
} from "../api/auctions";
import type {
  AuctionCandidate,
  AuctionDetail,
  AuctionRow,
  AuctionStatus,
} from "../api/auctions";
import { formatRupiahFull } from "../lib/format";

const msg = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

const STATUS_LABEL: Record<AuctionStatus, string> = {
  draft: "Draft",
  active: "Aktif",
  closed: "Ditutup",
  sold: "Terjual",
  cancelled: "Dibatalkan",
};

const pad = (n: number) => String(n).padStart(2, "0");
const localInput = (d: Date) =>
  d.getFullYear() +
  "-" +
  pad(d.getMonth() + 1) +
  "-" +
  pad(d.getDate()) +
  "T" +
  pad(d.getHours()) +
  ":" +
  pad(d.getMinutes());
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });

interface FormState {
  source: "asset" | "vehicle";
  asset_code: string;
  title: string;
  description: string;
  start_price: string;
  bid_step: string;
  starts_at: string;
  ends_at: string;
  extend_minutes: string;
  pickup_location: string;
  pic_name: string;
  pic_title: string;
}

function emptyForm(): FormState {
  const now = new Date();
  const end = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
  return {
    source: "asset",
    asset_code: "",
    title: "",
    description: "",
    start_price: "",
    bid_step: "",
    starts_at: localInput(now),
    ends_at: localInput(end),
    extend_minutes: "5",
    pickup_location: "",
    pic_name: "",
    pic_title: "",
  };
}

type Confirm = { kind: "publish" | "cancel" | "delete" | "sold"; id: number } | null;

const CONFIRM_TEXT = {
  publish: {
    title: "Publikasikan lelang?",
    body: "Lot akan tampil untuk umum dan tidak bisa diubah lagi.",
    ok: "Ya, publikasikan",
    danger: false,
  },
  cancel: {
    title: "Yakin batalkan lelang?",
    body: "Lelang dibatalkan dan tawaran yang masuk tidak lagi diproses. Unit bisa dilelang lagi lewat Buat Lelang.",
    ok: "Ya, batalkan",
    danger: true,
  },
  delete: {
    title: "Yakin hapus draft ini?",
    body: "Draft lelang dihapus permanen dan tidak bisa dikembalikan.",
    ok: "Ya, hapus",
    danger: true,
  },
  sold: {
    title: "Tandai lelang terjual?",
    body: "Gunakan setelah pemenang membayar dan barang diserahkan di lokasi. Status tidak bisa dikembalikan.",
    ok: "Ya, tandai terjual",
    danger: false,
  },
} as const;

export default function AuctionsPage() {
  const { user } = useAuth();
  const allowed = user?.role === "admin" || user?.role === "procurement";

  const [rows, setRows] = useState<AuctionRow[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [candidates, setCandidates] = useState<AuctionCandidate[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState<AuctionDetail | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listAuctions(status || undefined));
      setError(null);
    } catch (e) {
      setError(msg(e, "Gagal memuat daftar lelang"));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  // Auto refresh daftar tiap 1 menit (tanpa reload halaman).
  // Dilewati kalau tab disembunyikan atau ada dialog yang sedang terbuka.
  const dialogOpen = !!detail || !!confirm || busy || showForm;
  useEffect(() => {
    if (!allowed) return;
    const REFRESH_MS = 60000;
    const id = window.setInterval(() => {
      if (document.hidden || dialogOpen) return;
      void load();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [allowed, load, dialogOpen]);

  if (!allowed) return <Navigate to="/" replace />;

  const setF = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function openForm() {
    setForm(emptyForm());
    setFormError(null);
    setShowForm(true);
    try {
      setCandidates(await getAuctionCandidates());
    } catch (e) {
      setFormError(msg(e, "Gagal memuat daftar aset"));
    }
  }

  async function changeSource(src: "asset" | "vehicle") {
    setForm((f) => ({ ...f, source: src, asset_code: "" }));
    setCandidates([]);
    setFormError(null);
    try {
      setCandidates(
        src === "vehicle" ? await getVehicleAuctionCandidates() : await getAuctionCandidates(),
      );
    } catch (e) {
      setFormError(msg(e, "Gagal memuat daftar"));
    }
  }

  function pickAsset(code: string) {
    const a = candidates.find((c) => c.asset_code === code);
    setForm((f) => ({
      ...f,
      asset_code: code,
      title: f.title || (a ? a.asset_name : ""),
      pickup_location: f.pickup_location || (a?.location ?? ""),
    }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!form.asset_code) {
      setFormError(form.source === "vehicle" ? "Pilih kendaraan terlebih dahulu" : "Pilih aset terlebih dahulu");
      return;
    }
    const price = Number(form.start_price);
    const step = Number(form.bid_step);
    if (!(price > 0) || !(step > 0)) {
      setFormError("Harga awal dan kelipatan harus lebih dari 0");
      return;
    }
    const s = new Date(form.starts_at);
    const en = new Date(form.ends_at);
    if (isNaN(s.getTime()) || isNaN(en.getTime())) {
      setFormError("Waktu mulai dan tutup wajib diisi");
      return;
    }
    if (form.pic_name.trim().length < 2 || form.pic_title.trim().length < 2) {
      setFormError("PIC lelang (nama dan jabatan) wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await createAuction({
        source: form.source,
        asset_code: form.asset_code,
        title: form.title.trim(),
        description: form.description.trim() || null,
        start_price: price,
        bid_step: step,
        starts_at: s.toISOString(),
        ends_at: en.toISOString(),
        extend_minutes: Number(form.extend_minutes) || 0,
        pickup_location: form.pickup_location.trim() || null,
        pic_name: form.pic_name.trim(),
        pic_title: form.pic_title.trim(),
      });
      setShowForm(false);
      setInfo("Lelang dibuat sebagai draft. Buka detailnya lalu publikasikan.");
      await load();
    } catch (err) {
      setFormError(msg(err, "Gagal menyimpan lelang"));
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: number) {
    try {
      setDetail(await getAuction(id));
    } catch (e) {
      setError(msg(e, "Gagal memuat detail lelang"));
    }
  }

  async function doConfirm() {
    if (!confirm) return;
    const c = confirm;
    setBusy(true);
    try {
      if (c.kind === "publish") await publishAuction(c.id);
      else if (c.kind === "cancel") await cancelAuction(c.id);
      else if (c.kind === "sold") await markAuctionSold(c.id);
      else await deleteAuction(c.id);
      setConfirm(null);
      setDetail(null);
      setError(null);
      setInfo(
        c.kind === "publish"
          ? "Lelang dipublikasikan."
          : c.kind === "cancel"
            ? "Lelang dibatalkan."
            : c.kind === "sold"
              ? "Lelang ditandai terjual."
              : "Draft lelang dihapus.",
      );
      await load();
    } catch (err) {
      setConfirm(null);
      setError(msg(err, "Aksi gagal"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page assets-page">
      <h1>Lelang</h1>

      <div className="toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua status</option>
          {(Object.keys(STATUS_LABEL) as AuctionStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button type="button" className="um-add" onClick={openForm}>
          + Buat lelang
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {info && <p className="form-ok">{info}</p>}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Aset</th>
              <th>Judul</th>
              <th>Harga awal</th>
              <th>Tertinggi</th>
              <th>Tawaran</th>
              <th>Tutup</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="um-empty">
                  Memuat...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="um-empty">
                  Belum ada lelang. Ubah status aset jadi Disposed, lalu buat lelang.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.asset_code}
                    <br />
                    <span className="form-sub">{r.asset_name}</span>
                  </td>
                  <td>{r.title}</td>
                  <td>{formatRupiahFull(r.start_price)}</td>
                  <td>{r.top_bid === null ? "-" : formatRupiahFull(r.top_bid)}</td>
                  <td>{r.bid_count}</td>
                  <td>{fmtDate(r.ends_at)}</td>
                  <td>
                    <span className={"au-st " + r.status}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-label"
                      onClick={() => openDetail(r.id)}
                    >
                      Detail
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div
          className="modal-backdrop"
          onClick={() => !saving && setShowForm(false)}
        >
          <div
            className="modal-box stok-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Buat lelang</h2>
            <form onSubmit={onSubmit}>
              {formError && <p className="form-warn">{formError}</p>}
              <div className="au-grid">
                <label className="form-field au-wide">
                  <span>Jenis yang dilelang</span>
                  <select
                    value={form.source}
                    onChange={(e) => void changeSource(e.target.value as "asset" | "vehicle")}
                  >
                    <option value="asset">Aset</option>
                    <option value="vehicle">Kendaraan</option>
                  </select>
                </label>
                <label className="form-field au-wide">
                  <span>{form.source === "vehicle" ? "Kendaraan (status Disposed)" : "Aset (status Disposed)"}</span>
                  <select
                    value={form.asset_code}
                    onChange={(e) => pickAsset(e.target.value)}
                  >
                    <option value="">{form.source === "vehicle" ? "Pilih kendaraan..." : "Pilih aset..."}</option>
                    {candidates.map((c) => (
                      <option key={c.asset_code} value={c.asset_code}>
                        {c.asset_code} - {c.asset_name}
                      </option>
                    ))}
                  </select>
                  {candidates.length === 0 && (
                    <span className="form-sub">
                      {form.source === "vehicle" ? "Belum ada kendaraan Disposed yang bisa dilelang." : "Belum ada aset Disposed yang bisa dilelang."}
                    </span>
                  )}
                </label>
                <label className="form-field au-wide">
                  <span>Judul di halaman publik</span>
                  <input
                    maxLength={200}
                    value={form.title}
                    onChange={(e) => setF("title", e.target.value)}
                    required
                  />
                </label>
                <label className="form-field au-wide">
                  <span>Deskripsi</span>
                  <textarea
                    maxLength={5000}
                    value={form.description}
                    onChange={(e) => setF("description", e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>Harga awal (Rp)</span>
                  <input
                    type="number"
                    min="1"
                    value={form.start_price}
                    onChange={(e) => setF("start_price", e.target.value)}
                    required
                  />
                </label>
                <label className="form-field">
                  <span>Kelipatan tawar (Rp)</span>
                  <input
                    type="number"
                    min="1"
                    value={form.bid_step}
                    onChange={(e) => setF("bid_step", e.target.value)}
                    required
                  />
                </label>
                <label className="form-field">
                  <span>Mulai</span>
                  <input
                    type="datetime-local"
                    value={form.starts_at}
                    onChange={(e) => setF("starts_at", e.target.value)}
                    required
                  />
                </label>
                <label className="form-field">
                  <span>Tutup</span>
                  <input
                    type="datetime-local"
                    value={form.ends_at}
                    onChange={(e) => setF("ends_at", e.target.value)}
                    required
                  />
                </label>
                <label className="form-field">
                  <span>Perpanjangan otomatis (menit)</span>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={form.extend_minutes}
                    onChange={(e) => setF("extend_minutes", e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>Lokasi pengambilan</span>
                  <input
                    maxLength={200}
                    value={form.pickup_location}
                    onChange={(e) => setF("pickup_location", e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>PIC lelang - nama (wajib)</span>
                  <input
                    maxLength={100}
                    placeholder="mis. Budi Pekerti"
                    value={form.pic_name}
                    onChange={(e) => setF("pic_name", e.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>PIC lelang - jabatan (wajib)</span>
                  <input
                    maxLength={80}
                    placeholder="mis. SPV Procurement"
                    value={form.pic_title}
                    onChange={(e) => setF("pic_title", e.target.value)}
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowForm(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn-receive" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div
          className="modal-backdrop"
          onClick={() => !busy && setDetail(null)}
        >
          <div
            className="modal-box stok-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>
              {detail.title}{" "}
              <span className={"au-st " + detail.status}>
                {STATUS_LABEL[detail.status]}
              </span>
            </h2>
            <div className="au-info">
              <span>Aset</span>
              <span>
                {detail.asset_code} - {detail.asset_name}
              </span>
              <span>Harga awal</span>
              <span>{formatRupiahFull(detail.start_price)}</span>
              <span>Kelipatan</span>
              <span>{formatRupiahFull(detail.bid_step)}</span>
              <span>Mulai</span>
              <span>{fmtDate(detail.starts_at)}</span>
              <span>Tutup</span>
              <span>{fmtDate(detail.ends_at)}</span>
              <span>Perpanjangan</span>
              <span>{detail.extend_minutes} menit</span>
              <span>Pengambilan</span>
              <span>{detail.pickup_location || "-"}</span>
              <span>PIC lelang</span>
              <span>{detail.pic_name ? detail.pic_name + " (" + detail.pic_title + ")" : "-"}</span>
            </div>
            {detail.description && <p>{detail.description}</p>}
            {(detail.status === "closed" || detail.status === "sold") &&
              detail.bids.length > 0 && (
                <div className="au-winner">
                  <h3 className="vd-section" style={{ marginTop: 0 }}>
                    Pemenang
                  </h3>
                  <div className="au-info">
                    {detail.bids[0].bidder_type === "company" ? (
                      <>
                        <span>Perusahaan</span>
                        <span>{detail.bids[0].company_name}</span>
                        <span>NPWP</span>
                        <span>{detail.bids[0].npwp}</span>
                        <span>Alamat</span>
                        <span>{detail.bids[0].company_address}</span>
                        <span>Penanggung jawab</span>
                        <span>
                          {detail.bids[0].bidder_name} ({detail.bids[0].pic_title})
                        </span>
                      </>
                    ) : (
                      <>
                        <span>Nama</span>
                        <span>{detail.bids[0].bidder_name}</span>
                      </>
                    )}
                    <span>WA</span>
                    <span>{detail.bids[0].bidder_phone}</span>
                    <span>Email</span>
                    <span>{detail.bids[0].bidder_email}</span>
                    <span>Harga akhir</span>
                    <span>{formatRupiahFull(detail.bids[0].amount)}</span>
                  </div>
                  <div className="au-letters">
                    <a
                      className="au-letter-btn"
                      href={"/lelang/" + detail.id + "/surat/konfirmasi"}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Cetak surat konfirmasi
                    </a>
                    <a
                      className="au-letter-btn"
                      href={"/lelang/" + detail.id + "/surat/sanggup-bayar"}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Cetak surat sanggup bayar
                    </a>
                    <a
                      className="au-letter-btn"
                      href={"/lelang/" + detail.id + "/usulan"}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Cetak surat usulan penetapan
                    </a>
                  </div>
                </div>
              )}
            {detail.status === "closed" && detail.bids.length === 0 && (
              <p className="form-sub">Lelang ditutup tanpa tawaran.</p>
            )}
            <h3 className="vd-section">Tawaran ({detail.bids.length})</h3>
            <div className="au-bids">
              {detail.bids.length === 0 ? (
                <p className="form-sub">Belum ada tawaran.</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Nominal</th>
                      <th>Nama</th>
                      <th>WA</th>
                      <th>Email</th>
                      <th>Waktu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.bids.map((b) => (
                      <tr key={b.id}>
                        <td>{formatRupiahFull(b.amount)}</td>
                        <td>
                          {b.bidder_type === "company" ? (
                            <>
                              {b.company_name}
                              <br />
                              <small>
                                {b.bidder_name}, {b.pic_title}
                              </small>
                            </>
                          ) : (
                            b.bidder_name
                          )}
                        </td>
                        <td>{b.bidder_phone}</td>
                        <td>{b.bidder_email}</td>
                        <td>{fmtDate(new Date(b.created_ms).toISOString())}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" onClick={() => setDetail(null)}>
                Tutup
              </button>
              {detail.status === "draft" && (
                <>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => setConfirm({ kind: "delete", id: detail.id })}
                  >
                    Hapus draft
                  </button>
                  <button
                    type="button"
                    className="btn-receive"
                    onClick={() => setConfirm({ kind: "publish", id: detail.id })}
                  >
                    Publikasikan
                  </button>
                </>
              )}
              {detail.status === "closed" && detail.bids.length > 0 && (
                <button
                  type="button"
                  className="btn-receive"
                  onClick={() => setConfirm({ kind: "sold", id: detail.id })}
                >
                  Tandai terjual
                </button>
              )}
              {(detail.status === "draft" || detail.status === "active" || detail.status === "closed") && (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => setConfirm({ kind: "cancel", id: detail.id })}
                >
                  Batalkan
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirm && (
        <div
          className="modal-backdrop"
          onClick={() => !busy && setConfirm(null)}
        >
          <div
            className="modal-box"
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>{CONFIRM_TEXT[confirm.kind].title}</h2>
            <p>{CONFIRM_TEXT[confirm.kind].body}</p>
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={() => setConfirm(null)}>
                Batal
              </button>
              <button
                type="button"
                className={CONFIRM_TEXT[confirm.kind].danger ? "btn-danger" : "btn-receive"}
                disabled={busy}
                onClick={doConfirm}
              >
                {busy ? "Memproses..." : CONFIRM_TEXT[confirm.kind].ok}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
