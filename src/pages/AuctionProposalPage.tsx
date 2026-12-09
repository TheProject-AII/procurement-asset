import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { getAuction } from "../api/auctions";
import type { AuctionBid, AuctionDetail } from "../api/auctions";
import { formatRupiahFull } from "../lib/format";
import LetterSignature from "../components/LetterSignature";

const LOGOS = ["aii", "ganbaru", "mak", "ias", "mui"];
const ROMAN = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];
import { DIRECTOR_NAME } from "../lib/letterSigner";
const DIRECTOR = DIRECTOR_NAME;
const LABELS = [
  "CALON PEMENANG",
  "CALON PEMENANG CADANGAN I",
  "CALON PEMENANG CADANGAN II",
];

const fmtLong = (d: Date) =>
  d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

// 3 penawar tertinggi yang berbeda orang (dibedakan lewat email).
function pickCandidates(bids: AuctionBid[]): AuctionBid[] {
  const seen = new Set<string>();
  const out: AuctionBid[] = [];
  for (const b of bids) {
    const k = b.bidder_email.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(b);
    if (out.length === 3) break;
  }
  return out;
}

function candRows(b: AuctionBid): [string, string][] {
  const contact = b.bidder_phone + " / " + b.bidder_email;
  if (b.bidder_type === "company") {
    return [
      ["Nama Perusahaan", b.company_name || "-"],
      ["Alamat Perusahaan", b.company_address || "-"],
      ["NPWP", b.npwp || "-"],
      [
        "Penanggung Jawab",
        b.bidder_name + (b.pic_title ? ", " + b.pic_title : ""),
      ],
      ["Kontak (WA / Email)", contact],
      ["Harga Penawaran", formatRupiahFull(b.amount)],
    ];
  }
  return [
    ["Nama (Perorangan)", b.bidder_name],
    ["Kontak (WA / Email)", contact],
    ["Harga Penawaran", formatRupiahFull(b.amount)],
  ];
}

export default function AuctionProposalPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const allowed = user?.role === "admin" || user?.role === "procurement";
  const [d, setD] = useState<AuctionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pengaju, setPengaju] = useState<{ name: string; title: string }>({
    name: "",
    title: "",
  });

  useEffect(() => {
    if (!allowed) return;
    getAuction(Number(id))
      .then(setD)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Gagal memuat lelang"),
      );
  }, [allowed, id]);

  if (!allowed) return <Navigate to="/" replace />;

  const ready =
    !!d && d.bids.length > 0 && (d.status === "closed" || d.status === "sold");
  const today = new Date();
  const cands = d ? pickCandidates(d.bids) : [];
  const nomor = d
    ? String(d.id).padStart(3, "0") +
      "/PROP-EPROC/" +
      ROMAN[today.getMonth()] +
      "/" +
      today.getFullYear()
    : "";
  const pickup = d?.pickup_location || "lokasi yang ditentukan panitia";
  const infoRows: [string, string][] = d
    ? [
        ["Satuan Kerja / Penjual", d.entity_name],
        ["Nama Paket", d.title],
        ["Lokasi Pengambilan", pickup],
        ["Sumber Dana", "Hasil penjualan aset melalui lelang"],
        ["Pagu / Harga Perkiraan Sendiri", formatRupiahFull(d.start_price)],
      ]
    : [];

  return (
    <div className="letter-page">
      <div className="letter-toolbar">
        <button
          type="button"
          className="btn-pdf"
          disabled={!ready}
          onClick={() => window.print()}
        >
          Cetak / simpan PDF
        </button>
        <button type="button" onClick={() => window.close()}>
          Tutup
        </button>
        <input
          value={pengaju.name}
          placeholder="Nama pengaju (kosong = PIC lot)"
          onChange={(e) => setPengaju({ ...pengaju, name: e.target.value })}
        />
        <input
          value={pengaju.title}
          placeholder="Jabatan pengaju (kosong = PIC lot)"
          onChange={(e) => setPengaju({ ...pengaju, title: e.target.value })}
        />
      </div>

      {error && <p className="error">{error}</p>}
      {!error && !d && <p>Memuat...</p>}
      {d && !ready && (
        <p className="error">
          Surat hanya tersedia untuk lelang yang sudah ditutup dan memiliki
          tawaran.
        </p>
      )}

      {d && ready && (
        <div className="letter-sheet letter-proposal">
          <div className="letter-logos">
            {LOGOS.map((n) => (
              <img key={n} src={"/logos/" + n + ".png"} alt={n.toUpperCase()} />
            ))}
          </div>

          <h1 className="letter-title">
            SURAT USULAN PENETAPAN PEMENANG LELANG
          </h1>

          <table className="letter-table">
            <tbody>
              <tr>
                <td>Nomor</td>
                <td>:</td>
                <td>{nomor}</td>
              </tr>
              <tr>
                <td>Sifat</td>
                <td>:</td>
                <td>Rahasia</td>
              </tr>
              <tr>
                <td>Lampiran</td>
                <td>:</td>
                <td>-</td>
              </tr>
              <tr>
                <td>Hal</td>
                <td>:</td>
                <td>Usulan Penetapan Pemenang Lelang</td>
              </tr>
            </tbody>
          </table>

          <p>
            Kepada Yth.
            <br />
            <strong>Direktur</strong>
            <br />
            Bapak {DIRECTOR}
            <br />
            di Tempat
          </p>

          <p>
            Sehubungan dengan hasil lelang <strong>{d.title}</strong> yang
            ditutup pada {fmtLong(new Date(d.ends_at))}, bersama surat ini kami
            sampaikan hal-hal sebagai berikut:
          </p>
          <table className="letter-table">
            <tbody>
              {infoRows.map(([k, v], i) => (
                <tr key={k}>
                  <td>
                    {i + 1}) {k}
                  </td>
                  <td>:</td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p>
            Selanjutnya berdasarkan hasil lelang tersebut, dengan ini kami
            mengusulkan calon pemenang dan calon pemenang cadangan sebagai
            berikut:
          </p>
          {cands.map((b, i) => (
            <div key={b.id} className="letter-cand">
              <p className="letter-sub">{LABELS[i]}</p>
              <table className="letter-table">
                <tbody>
                  {candRows(b).map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>:</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          <p>
            Demikian usulan kami, atas perhatian dan perkenan Bapak Direktur
            kami ucapkan terima kasih.
          </p>
          <LetterSignature
            date={today}
            left={{
              label: "Mengajukan",
              name: pengaju.name || d.pic_name,
              title: pengaju.title || d.pic_title,
            }}
          />
        </div>
      )}
    </div>
  );
}
