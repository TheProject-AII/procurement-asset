import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CONDITION_LABEL,
  PHASE_CLASS,
  PHASE_LABEL,
  fmtDateTime,
  fmtLeft,
  getPublicAuctions,
  publicPhotoUrl,
} from "../api/publicAuctions";
import type { PublicAuction } from "../api/publicAuctions";
import { formatRupiahFull } from "../lib/format";
import logo from "../assets/prime-logo.png";
import AuctionRulesModal from "../components/AuctionRulesModal";
import AuctionContact from "../components/AuctionContact";
import logoWhite from "../assets/prime-logo-white.png";

const COMPANY_LOGOS = [
  { src: "/logos/aii.png", alt: "AII" },
  { src: "/logos/ganbaru.png", alt: "Ganbaru" },
  { src: "/logos/mak.png", alt: "MAK" },
  { src: "/logos/ias.png", alt: "IAS" },
  { src: "/logos/mui.png", alt: "MUI" },
];

const SORTS = [
  { key: "ends", label: "Tutup terdekat" },
  { key: "price_asc", label: "Harga terendah" },
  { key: "price_desc", label: "Harga tertinggi" },
  { key: "bids", label: "Tawaran terbanyak" },
];

const priceOf = (a: PublicAuction) => a.top_bid ?? a.start_price;

function leftText(a: PublicAuction, serverNow: number): string {
  const starts = Date.parse(a.starts_at);
  const ends = Date.parse(a.ends_at);
  if (serverNow < starts) return "Mulai dalam " + fmtLeft(starts - serverNow);
  if (serverNow < ends) return "Berakhir dalam " + fmtLeft(ends - serverNow);
  return "Lelang berakhir";
}

export default function PublicAuctionsPage() {
  const [items, setItems] = useState<PublicAuction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [cond, setCond] = useState("");
  const [sort, setSort] = useState("ends");

  useEffect(() => {
    getPublicAuctions()
      .then((r) => {
        setItems(r.items);
        setOffset(Date.parse(r.server_time) - Date.now());
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Gagal memuat lelang"),
      );
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const categories = useMemo(
    () => Array.from(new Set((items ?? []).map((a) => a.category))).sort(),
    [items],
  );
  const conditions = useMemo(
    () => Array.from(new Set((items ?? []).map((a) => a.asset_condition).filter(Boolean))),
    [items],
  );

  const visible = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = (items ?? []).filter((a) => {
      if (cat && a.category !== cat) return false;
      if (cond && a.asset_condition !== cond) return false;
      if (kw) {
        const hay = [a.title, a.category, a.brand ?? "", a.model ?? ""]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    return [...list].sort((x, y) => {
      if (sort === "price_asc") return priceOf(x) - priceOf(y);
      if (sort === "price_desc") return priceOf(y) - priceOf(x);
      if (sort === "bids") return y.bid_count - x.bid_count;
      return Date.parse(x.ends_at) - Date.parse(y.ends_at);
    });
  }, [items, q, cat, cond, sort]);

  const filtered = q.trim() !== "" || cat !== "" || cond !== "";

  return (
    <div className="pub-page">
      <AuctionRulesModal />
      <div className="au-pub-col">
        <div className="pub-card pub-card-xl">
          <div className="au-pub-top">
            <div className="au-filters">
              <input
                type="search"
                placeholder="Cari barang..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Cari barang"
              />
              <select
                value={cat}
                onChange={(e) => setCat(e.target.value)}
                aria-label="Kategori"
              >
                <option value="">Semua kategori</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={cond}
                onChange={(e) => setCond(e.target.value)}
                aria-label="Kondisi"
              >
                <option value="">Semua kondisi</option>
                {conditions.map((c) => (
                  <option key={c} value={c}>
                    {CONDITION_LABEL[c] ?? c}
                  </option>
                ))}
              </select>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Urutkan"
              >
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="au-company-logos">
              {COMPANY_LOGOS.map((l) => (
                <img
                  key={l.src}
                  src={l.src}
                  alt={l.alt}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ))}
            </div>
          </div>

          <div className="au-list-head">
            <h1 className="au-list-title">Lelang aset</h1>
            {items && <span className="pub-muted">{visible.length} lot</span>}
          </div>

          {error && <p className="pub-error">{error}</p>}
          {!error && !items && <p className="pub-muted">Memuat...</p>}
          {items && items.length === 0 && (
            <p className="pub-muted">Belum ada lelang yang berlangsung.</p>
          )}
          {items && items.length > 0 && visible.length === 0 && (
            <p className="pub-muted">
              Tidak ada lot yang cocok dengan filter.{" "}
              {filtered && (
                <button
                  type="button"
                  className="au-link-btn"
                  onClick={() => {
                    setQ("");
                    setCat("");
                    setCond("");
                  }}
                >
                  Reset filter
                </button>
              )}
            </p>
          )}

          {visible.length > 0 && (
            <div className="au-pub-grid">
              {visible.map((a) => (
                <Link key={a.id} to={"/lelang-umum/" + a.id} className="au-lot">
                  {a.cover_slot ? (
                    <img
                      className="au-lot-img"
                      src={publicPhotoUrl(a.id, a.cover_slot)}
                      alt={a.title}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.visibility = "hidden";
                      }}
                    />
                  ) : (
                    <div className="au-lot-noimg">Belum ada foto</div>
                  )}
                  <div className="au-lot-body">
                    <p className="au-lot-title">{a.title}</p>
                    <span className={"au-st " + (PHASE_CLASS[a.phase] ?? "")}>
                      {PHASE_LABEL[a.phase] ?? a.phase}
                    </span>
                    <p className="au-lot-price">
                      {formatRupiahFull(priceOf(a))}
                    </p>
                    <p className="au-lot-meta">
                      {a.top_bid === null ? "Harga awal" : "Tawaran tertinggi"}
                      {" · "}
                      {a.bid_count} tawaran
                    </p>
                    <p className="au-lot-left">{leftText(a, now + offset)}</p>
                    <p className="au-lot-meta">
                      {a.phase === "upcoming"
                        ? "Mulai " + fmtDateTime(a.starts_at)
                        : "Tutup " + fmtDateTime(a.ends_at)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        <AuctionContact />
        </div>

        <div className="au-powered">
          <span>Auction powered by</span>
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet={logoWhite} />
            <img src={logo} alt="PRIME" />
          </picture>
        </div>
      </div>
    </div>
  );
}
