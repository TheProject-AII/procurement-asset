import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import {
  CONDITION_LABEL,
  PHASE_CLASS,
  PHASE_LABEL,
  fmtDateTime,
  fmtLeft,
  getPublicAuction,
  placeBid,
  publicPhotoUrl,
} from "../api/publicAuctions";
import type { PublicAuctionDetail } from "../api/publicAuctions";
import { formatRupiahFull } from "../lib/format";
import logo from "../assets/prime-logo.png";
import AuctionRulesModal from "../components/AuctionRulesModal";
import AuctionContact from "../components/AuctionContact";

const KEY_BIDDER = "prime-bidder";
const KEY_MY = "prime-my-bids";
const TILES = 4;

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // penyimpanan browser tidak tersedia, abaikan
  }
}

interface Bidder {
  name: string;
  phone: string;
  email: string;
  type?: "personal" | "company";
  company_name?: string;
  npwp?: string;
  company_address?: string;
  pic_title?: string;
}

export default function PublicAuctionDetailPage() {
  const { id = "" } = useParams();
  const [a, setA] = useState<PublicAuctionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [lb, setLb] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);

  const [saved] = useState(() =>
    readJson<Bidder>(KEY_BIDDER, { name: "", phone: "", email: "" }),
  );
  const [name, setName] = useState(saved.name);
  const [phone, setPhone] = useState(saved.phone);
  const [email, setEmail] = useState(saved.email);
  const [type, setType] = useState<"personal" | "company">(saved.type ?? "personal");
  const [companyName, setCompanyName] = useState(saved.company_name ?? "");
  const [npwp, setNpwp] = useState(saved.npwp ?? "");
  const [companyAddress, setCompanyAddress] = useState(saved.company_address ?? "");
  const [picTitle, setPicTitle] = useState(saved.pic_title ?? "");
  const [amount, setAmount] = useState("");
  const [singleName, setSingleName] = useState(false);
  const [touched, setTouched] = useState(false);
  const [bidMsg, setBidMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmBid, setConfirmBid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<number[]>(
    () => readJson<Record<string, number[]>>(KEY_MY, {})[id] ?? [],
  );

  const load = useCallback(
    () =>
      getPublicAuction(id)
        .then((d) => {
          setA(d);
          setOffset(Date.parse(d.server_time) - Date.now());
          setError(null);
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : "Gagal memuat lelang");
        }),
    [id],
  );

  useEffect(() => {
    void load();
    const t = setInterval(() => {
      void load();
    }, 5000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (a && !touched) setAmount(String(a.min_next_bid));
  }, [a, touched]);

  const nPhotos = a?.photos.length ?? 0;
  const lbOpen = lb !== null;
  const step = (d: number) =>
    setLb((i) =>
      i === null || nPhotos === 0 ? i : (i + d + nPhotos) % nPhotos,
    );

  useEffect(() => {
    if (!lbOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLb(null);
      else if (e.key === "ArrowLeft")
        setLb((i) =>
          i === null || nPhotos === 0 ? i : (i - 1 + nPhotos) % nPhotos,
        );
      else if (e.key === "ArrowRight")
        setLb((i) => (i === null || nPhotos === 0 ? i : (i + 1) % nPhotos));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lbOpen, nPhotos]);

  const serverNow = now + offset;
  let phase = a?.phase ?? "";
  let timerLabel = "";
  let timerValue = "";
  if (a) {
    const starts = Date.parse(a.starts_at);
    const ends = Date.parse(a.ends_at);
    if (phase !== "sold" && phase !== "ended") {
      if (serverNow < starts) phase = "upcoming";
      else if (serverNow >= ends) phase = "ended";
      else phase = "running";
    }
    if (phase === "upcoming") {
      timerLabel = "Mulai dalam";
      timerValue = fmtLeft(starts - serverNow);
    } else if (phase === "running") {
      timerLabel = "Berakhir dalam";
      timerValue = fmtLeft(ends - serverNow);
    } else {
      timerLabel = phase === "sold" ? "Lelang selesai" : "Lelang berakhir";
    }
  }

  const topBid = a?.bids[0];
  const iAmTop = !!topBid && mine.includes(topBid.id);
  const outbid = !!a && !iAmTop && a.bids.some((b) => mine.includes(b.id));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBidMsg(null);
    if (!name.trim() || !phone.trim() || !email.trim()) {
      setBidMsg({ kind: "err", text: "Nama, nomor WA, dan email wajib diisi" });
      return;
    }
    if (name.trim().split(/\s+/).length < 2 && !singleName) {
      setBidMsg({
        kind: "err",
        text: "Nama harus lengkap sesuai KTP. Jika di KTP hanya satu kata, centang kotak konfirmasi.",
      });
      return;
    }
    if (type === "company") {
      const err = (text: string) => setBidMsg({ kind: "err", text });
      if (companyName.trim().length < 3) return err("Nama perusahaan wajib diisi");
      if (!/^\d{15,16}$/.test(npwp.replace(/\D/g, ""))) return err("NPWP harus 15 atau 16 digit");
      if (companyAddress.trim().length < 10) return err("Alamat perusahaan wajib diisi lengkap");
      if (picTitle.trim().length < 2) return err("Jabatan penanggung jawab wajib diisi");
    }
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0) {
      setBidMsg({ kind: "err", text: "Nominal tawaran tidak valid" });
      return;
    }
    setConfirmBid(true);
  }

  async function doBid() {
    if (!a) return;
    setBusy(true);
    try {
      const r = await placeBid(a.id, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        amount: Number(amount),
        single_name: singleName,
        type,
        ...(type === "company"
          ? {
              company_name: companyName.trim(),
              npwp: npwp.replace(/\D/g, ""),
              company_address: companyAddress.trim(),
              pic_title: picTitle.trim(),
            }
          : {}),
      });
      writeJson(KEY_BIDDER, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        type,
        company_name: companyName.trim(),
        npwp,
        company_address: companyAddress.trim(),
        pic_title: picTitle.trim(),
      });
      const all = readJson<Record<string, number[]>>(KEY_MY, {});
      const next = [...(all[id] ?? []), r.id];
      writeJson(KEY_MY, { ...all, [id]: next });
      setMine(next);
      setTouched(false);
      setBidMsg({
        kind: "ok",
        text:
          "Tawaran " +
          formatRupiahFull(r.amount) +
          " tercatat." +
          (r.extended ? " Waktu lelang diperpanjang." : ""),
      });
      await load();
    } catch (err) {
      setBidMsg({
        kind: "err",
        text: err instanceof ApiError ? err.message : "Gagal mengirim tawaran",
      });
      await load();
    } finally {
      setConfirmBid(false);
      setBusy(false);
    }
  }

  return (
    <div className="pub-page">
      <AuctionRulesModal />
      <div className="pub-card pub-card-xl">
        <div className="au-pub-head">
          <img className="pub-logo" src={logo} alt="PRIME" />
          <Link to="/lelang-umum" className="au-home-btn">&larr; Beranda lelang</Link>
        </div>

        {error && <p className="pub-error">{error}</p>}
        {!error && !a && <p className="pub-muted">Memuat...</p>}

        {a && (
          <>
            <div className="au-strip">
              {Array.from({ length: TILES }, (_, i) => {
                const p = a.photos[i];
                return p ? (
                  <button
                    key={p}
                    type="button"
                    className="au-tile"
                    onClick={() => setLb(i)}
                    aria-label={"Perbesar foto " + p}
                  >
                    <img src={publicPhotoUrl(a.id, p)} alt={a.title + " - " + p} />
                  </button>
                ) : (
                  <div key={"empty-" + i} className="au-tile au-tile-empty">
                    Belum ada foto
                  </div>
                );
              })}
            </div>

            <div className="au-cols">
              <section className="au-col">
                <h1 className="pub-name">{a.title}</h1>
                <span className={"au-st " + (PHASE_CLASS[phase] ?? "")}>
                  {PHASE_LABEL[phase] ?? phase}
                </span>

                <p className="au-lot-meta" style={{ marginTop: 14 }}>
                  {a.top_bid === null ? "Harga awal" : "Tawaran tertinggi"}
                </p>
                <p className="au-lot-price">
                  {formatRupiahFull(a.top_bid ?? a.start_price)}
                </p>

                <p className="au-lot-meta" style={{ marginTop: 10 }}>
                  {timerLabel}
                </p>
                {timerValue && <p className="au-timer">{timerValue}</p>}
                <p className="au-lot-meta">
                  {fmtDateTime(a.starts_at)} sampai {fmtDateTime(a.ends_at)}
                </p>

                <dl className="pub-grid" style={{ marginTop: 16 }}>
                  <div>
                    <dt>Kategori</dt>
                    <dd>{a.category}</dd>
                  </div>
                  <div>
                    <dt>{a.source === "vehicle" ? "Nopol" : "Kondisi"}</dt>
                    <dd>
                      {a.source === "vehicle" ? (a.plate_masked ?? "-") : (CONDITION_LABEL[a.asset_condition] ?? a.asset_condition)}
                    </dd>
                  </div>
                  <div>
                    <dt>Merek</dt>
                    <dd>{a.brand || "-"}</dd>
                  </div>
                  <div>
                    <dt>Model</dt>
                    <dd>{a.model || "-"}</dd>
                  </div>
                  {a.source === "vehicle" && (
                    <>
                      <div>
                        <dt>Tahun</dt>
                        <dd>{a.vehicle_year ?? "-"}</dd>
                      </div>
                      <div>
                        <dt>Warna</dt>
                        <dd>{a.vehicle_color || "-"}</dd>
                      </div>
                    </>
                  )}
                  <div className="pub-wide">
                    <dt>Lokasi pengambilan</dt>
                    <dd>{a.pickup_location || "-"}</dd>
                  </div>
                </dl>
                {a.description && <p>{a.description}</p>}
              </section>

              <section className="au-col">
                {phase === "running" ? (
                  <form className="au-form" onSubmit={onSubmit}>
                    <h2 className="au-sec">Ajukan tawaran</h2>
                    {iAmTop && (
                      <div className="au-note ok">
                        Tawaran Anda saat ini tertinggi.
                      </div>
                    )}
                    {outbid && (
                      <div className="au-note warn">
                        Tawaran Anda sudah terlampaui. Tawar lagi minimal{" "}
                        {formatRupiahFull(a.min_next_bid)}.
                      </div>
                    )}
                    {bidMsg && (
                      <div className={"au-note " + bidMsg.kind}>{bidMsg.text}</div>
                    )}
                    <div className="au-switch">
                      <button
                        type="button"
                        className={type === "personal" ? "on" : ""}
                        onClick={() => setType("personal")}
                      >
                        Perorangan
                      </button>
                      <button
                        type="button"
                        className={type === "company" ? "on" : ""}
                        onClick={() => setType("company")}
                      >
                        Perusahaan
                      </button>
                    </div>
                    {type === "company" && (
                      <>
                        <label className="au-field">
                          <span>Nama perusahaan</span>
                          <input
                            value={companyName}
                            maxLength={150}
                            onChange={(e) => setCompanyName(e.target.value)}
                            autoComplete="organization"
                          />
                        </label>
                        <label className="au-field">
                          <span>NPWP perusahaan</span>
                          <input
                            value={npwp}
                            maxLength={30}
                            inputMode="numeric"
                            placeholder="15 atau 16 digit"
                            onChange={(e) => setNpwp(e.target.value)}
                          />
                        </label>
                        <label className="au-field">
                          <span>Alamat perusahaan</span>
                          <input
                            value={companyAddress}
                            maxLength={255}
                            onChange={(e) => setCompanyAddress(e.target.value)}
                            autoComplete="street-address"
                          />
                        </label>
                      </>
                    )}
                    <label className="au-field">
                      <span>{type === "company" ? "Nama penanggung jawab (sesuai KTP)" : "Nama lengkap (sesuai KTP)"}</span>
                      <input
                        value={name}
                        maxLength={100}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="name"
                      />
                      <small className="au-hint">Tulis persis seperti di KTP.</small>
                    </label>
                    {name.trim() !== "" && !/\s/.test(name.trim()) && (
                      <label className="au-check">
                        <input
                          type="checkbox"
                          checked={singleName}
                          onChange={(e) => setSingleName(e.target.checked)}
                        />
                        <span>Nama di KTP saya memang hanya satu kata</span>
                      </label>
                    )}
                    {type === "company" && (
                      <label className="au-field">
                        <span>Jabatan penanggung jawab</span>
                        <input
                          value={picTitle}
                          maxLength={80}
                          placeholder="mis. Direktur, Manager Umum"
                          onChange={(e) => setPicTitle(e.target.value)}
                        />
                      </label>
                    )}
                    <label className="au-field">
                      <span>Nomor WA</span>
                      <input
                        value={phone}
                        maxLength={20}
                        inputMode="tel"
                        placeholder="0812xxxxxxxx"
                        onChange={(e) => setPhone(e.target.value)}
                        autoComplete="tel"
                      />
                    </label>
                    <label className="au-field">
                      <span>Email aktif</span>
                      <input
                        type="email"
                        value={email}
                        maxLength={150}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </label>
                    <label className="au-field">
                      <span>
                        Nominal tawaran (min. {formatRupiahFull(a.min_next_bid)},
                        kelipatan {formatRupiahFull(a.bid_step)})
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={a.min_next_bid}
                        step={a.bid_step}
                        value={amount}
                        onChange={(e) => {
                          setAmount(e.target.value);
                          setTouched(true);
                        }}
                      />
                    </label>
                    <button type="submit" className="au-bid-btn">
                      Kirim tawaran
                    </button>
                  </form>
                ) : (
                  <div className="au-form">
                    <h2 className="au-sec">Tawaran</h2>
                    <p className="pub-muted">
                      {phase === "upcoming"
                        ? "Lelang belum dimulai."
                        : "Lelang sudah berakhir."}
                    </p>
                  </div>
                )}
              </section>

              <section className="au-col">
                <h2 className="au-sec" style={{ marginTop: 0 }}>
                  Riwayat tawaran ({a.bid_count})
                </h2>
                {a.bids.length === 0 ? (
                  <p className="pub-muted">Belum ada tawaran.</p>
                ) : (
                  <div className="au-bidscroll">
                    <table className="au-bidlist">
                      <tbody>
                        {a.bids.map((b, i) => (
                          <tr key={b.id} className={i === 0 ? "au-bid-top" : "au-bid-out"}>
                            <td>
                              {b.name}
                              {i === 0 && <span className="au-tag top">Tertinggi</span>}
                              {mine.includes(b.id) && <span className="au-tag">Anda</span>}
                            </td>
                            <td>{formatRupiahFull(b.amount)}</td>
                            <td className="au-bid-time">
                              {fmtDateTime(new Date(b.created_ms).toISOString())}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        <AuctionContact />
      </div>

      {confirmBid && a && (
        <div
          className="modal-backdrop"
          onClick={() => !busy && setConfirmBid(false)}
        >
          <div
            className="modal-box"
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Kirim tawaran?</h2>
            <p>
              Anda akan menawar <strong>{formatRupiahFull(Number(amount))}</strong>{" "}
              untuk {a.title}. Tawaran tidak bisa dibatalkan.
            </p>
            <div className="modal-actions">
              <button type="button" disabled={busy} onClick={() => setConfirmBid(false)}>
                Batal
              </button>
              <button type="button" className="btn-receive" disabled={busy} onClick={doBid}>
                {busy ? "Mengirim..." : "Ya, kirim tawaran"}
              </button>
            </div>
          </div>
        </div>
      )}

      {lb !== null && a && a.photos[lb] && (
        <div
          className="au-lb"
          onClick={() => setLb(null)}
          onTouchStart={(e) => {
            touchX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            const sx = touchX.current;
            touchX.current = null;
            if (sx === null) return;
            const dx = e.changedTouches[0].clientX - sx;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
          }}
        >
          <img
            src={publicPhotoUrl(a.id, a.photos[lb])}
            alt={a.title}
            onClick={(e) => e.stopPropagation()}
          />
          {a.photos.length > 1 && (
            <>
              <button
                type="button"
                className="au-lb-nav prev"
                aria-label="Foto sebelumnya"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
              >
                &lsaquo;
              </button>
              <button
                type="button"
                className="au-lb-nav next"
                aria-label="Foto berikutnya"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
              >
                &rsaquo;
              </button>
            </>
          )}
          <button
            type="button"
            className="au-lb-close"
            aria-label="Tutup"
            onClick={() => setLb(null)}
          >
            &times;
          </button>
          <div className="au-lb-count">
            {lb + 1} / {a.photos.length}
          </div>
        </div>
      )}
    </div>
  );
}
