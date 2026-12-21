import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { getAuction } from "../api/auctions";
import type { AuctionDetail } from "../api/auctions";
import { AUCTION_CONTACT } from "../lib/auctionContact";
import { formatRupiahFull } from "../lib/format";
import LetterSignature from "../components/LetterSignature";

const LOGOS = ["aii", "ganbaru", "mak", "ias", "mui"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const SATUAN = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
const WORK_DAYS = 3;

function terbilang(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return terbilang(n - 10) + " belas";
  if (n < 100) return terbilang(Math.floor(n / 10)) + " puluh" + (n % 10 ? " " + terbilang(n % 10) : "");
  if (n < 200) return "seratus" + (n % 100 ? " " + terbilang(n - 100) : "");
  if (n < 1000) return terbilang(Math.floor(n / 100)) + " ratus" + (n % 100 ? " " + terbilang(n % 100) : "");
  if (n < 2000) return "seribu" + (n % 1000 ? " " + terbilang(n - 1000) : "");
  if (n < 1e6) return terbilang(Math.floor(n / 1000)) + " ribu" + (n % 1000 ? " " + terbilang(n % 1000) : "");
  if (n < 1e9) return terbilang(Math.floor(n / 1e6)) + " juta" + (n % 1e6 ? " " + terbilang(n % 1e6) : "");
  if (n < 1e12) return terbilang(Math.floor(n / 1e9)) + " miliar" + (n % 1e9 ? " " + terbilang(n % 1e9) : "");
  return terbilang(Math.floor(n / 1e12)) + " triliun" + (n % 1e12 ? " " + terbilang(n % 1e12) : "");
}

function rupiahWords(n: number): string {
  const w = n <= 0 ? "nol" : terbilang(Math.floor(n));
  return w.charAt(0).toUpperCase() + w.slice(1) + " rupiah";
}

function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from.getTime());
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left -= 1;
  }
  return d;
}

const fmtLong = (d: Date) =>
  d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const fmtLongTime = (d: Date) =>
  d.toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });

export default function AuctionLetterPage() {
  const { id = "", jenis = "" } = useParams();
  const { user } = useAuth();
  const allowed = user?.role === "admin" || user?.role === "procurement";
  const [d, setD] = useState<AuctionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) return;
    getAuction(Number(id))
      .then(setD)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Gagal memuat lelang"),
      );
  }, [allowed, id]);

  if (!allowed) return <Navigate to="/" replace />;
  if (jenis !== "konfirmasi" && jenis !== "sanggup-bayar") {
    return <Navigate to="/lelang" replace />;
  }

  const w = d?.bids[0];
  const ready = !!d && !!w && (d.status === "closed" || d.status === "sold");
  const today = new Date();
  const deadline = addWorkingDays(d ? new Date(d.ends_at) : today, WORK_DAYS);
  const kode = jenis === "konfirmasi" ? "KFR-EPROC" : "SSB-EPROC";
  const nomor = d
    ? String(d.id).padStart(3, "0") + "/" + kode + "/" + ROMAN[today.getMonth()] + "/" + today.getFullYear()
    : "";
  const amount = w ? w.amount : 0;
  const pickup = d?.pickup_location || "lokasi yang ditentukan panitia";
  const itemRows: [string, string][] = d
    ? [
        ["Barang", d.asset_name],
        [d.source === "vehicle" ? "Nopol" : "Kode aset", d.asset_code],
        ["Merek / model", [d.brand, d.model].filter(Boolean).join(" / ") || "-"],
        ["Nomor seri", d.serial_number || "-"],
        ["Penjual", d.entity_name],
        ["Harga akhir", formatRupiahFull(amount) + " (" + rupiahWords(amount) + ")"],
        ["Lokasi pengambilan", pickup],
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
      </div>

      {error && <p className="error">{error}</p>}
      {!error && !d && <p>Memuat...</p>}
      {d && !ready && (
        <p className="error">
          Surat hanya tersedia untuk lelang yang sudah ditutup dan memiliki pemenang.
        </p>
      )}

      {d && w && ready && (
        <div className="letter-sheet">
          <div className="letter-logos">
            {LOGOS.map((n) => (
              <img key={n} src={"/logos/" + n + ".png"} alt={n.toUpperCase()} />
            ))}
          </div>

          <h1 className="letter-title">
            {jenis === "konfirmasi"
              ? "SURAT KONFIRMASI PEMENANG LELANG"
              : "SURAT PERNYATAAN SANGGUP BAYAR"}
          </h1>
          <p className="letter-no">Nomor: {nomor}</p>

          {jenis === "konfirmasi" ? (
            <>
              <p>
                Kepada Yth.
                <br />
                {w.bidder_type === "company" ? (
                  <>
                    <strong>{w.company_name}</strong>
                    <br />
                    {w.company_address}
                    <br />
                    NPWP: {w.npwp}
                    <br />
                    u.p. {w.bidder_name} ({w.pic_title})
                    <br />
                    WA: {w.bidder_phone} | Email: {w.bidder_email}
                  </>
                ) : (
                  <>
                    <strong>{w.bidder_name}</strong>
                    <br />
                    WA: {w.bidder_phone} | Email: {w.bidder_email}
                  </>
                )}
              </p>
              <p>Dengan hormat,</p>
              <p>
                Berdasarkan hasil lelang <strong>{d.title}</strong> yang ditutup
                pada {fmtLongTime(new Date(d.ends_at))}, kami selaku penyelenggara
                lelang untuk {d.entity_name} menyatakan bahwa Saudara/i ditetapkan
                sebagai <strong>PEMENANG LELANG</strong> dengan rincian sebagai
                berikut:
              </p>
              <table className="letter-table">
                <tbody>
                  {itemRows.map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>:</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>Ketentuan setelah penetapan pemenang:</p>
              <ol className="letter-list">
                <li>
                  Pembayaran dan pengambilan barang dilakukan di lokasi
                  pengambilan yang tertera di atas. Pembayaran dapat berupa tunai
                  atau transfer, namun harus dilakukan di lokasi pada saat
                  pengambilan barang.
                </li>
                <li>
                  Batas waktu pembayaran dan pengambilan barang adalah{" "}
                  <strong>{fmtLong(deadline)}</strong> ({WORK_DAYS} hari kerja
                  setelah lelang ditutup).
                </li>
                <li>
                  Pemenang wajib membawa KTP asli sesuai nama yang didaftarkan
                  dan menandatangani Surat Pernyataan Sanggup Bayar sebelum
                  pengambilan barang.
                </li>
                <li>
                  Barang diserahkan setelah pembayaran lunas dan diterima dalam
                  kondisi apa adanya sesuai yang ditampilkan pada lot lelang.
                </li>
                <li>
                  Apabila sampai batas waktu pembayaran tidak dilakukan, panitia
                  berhak membatalkan penetapan pemenang dan menawarkan barang
                  kepada penawar berikutnya tanpa kewajiban apa pun kepada
                  pemenang.
                </li>
              </ol>
              <p>
                Untuk konfirmasi terkait lelang ini, silakan hubungi{" "}
                {AUCTION_CONTACT.phoneLabel} atau {AUCTION_CONTACT.email}.
              </p>
              <p>
                Demikian surat ini disampaikan. Atas perhatian dan kerja samanya
                kami ucapkan terima kasih.
              </p>
              <LetterSignature date={today} right={{ label: "Panitia Lelang", name: d.pic_name, title: d.pic_title }} />
            </>
          ) : (
            <>
              <p>Yang bertanda tangan di bawah ini:</p>
              <table className="letter-table">
                <tbody>
                  <tr>
                    <td>Nama</td>
                    <td>:</td>
                    <td>
                      <strong>{w.bidder_name}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>NIK</td>
                    <td>:</td>
                    <td>
                      <span className="letter-blank" />
                    </td>
                  </tr>
                  <tr>
                    <td>Alamat</td>
                    <td>:</td>
                    <td>
                      <span className="letter-blank" />
                    </td>
                  </tr>
                  <tr>
                    <td>Nomor WA</td>
                    <td>:</td>
                    <td>{w.bidder_phone}</td>
                  </tr>
                  <tr>
                    <td>Email</td>
                    <td>:</td>
                    <td>{w.bidder_email}</td>
                  </tr>
                  {w.bidder_type === "company" && (
                    <>
                      <tr>
                        <td>Jabatan</td>
                        <td>:</td>
                        <td>{w.pic_title}</td>
                      </tr>
                      <tr>
                        <td>Mewakili perusahaan</td>
                        <td>:</td>
                        <td>
                          <strong>{w.company_name}</strong>
                        </td>
                      </tr>
                      <tr>
                        <td>NPWP</td>
                        <td>:</td>
                        <td>{w.npwp}</td>
                      </tr>
                      <tr>
                        <td>Alamat perusahaan</td>
                        <td>:</td>
                        <td>{w.company_address}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
              <p>
                Selaku pemenang lelang <strong>{d.title}</strong> dengan rincian:
              </p>
              <table className="letter-table">
                <tbody>
                  {itemRows.map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>:</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>dengan ini menyatakan dengan sebenarnya bahwa:</p>
              <ol className="letter-list">
                <li>
                  Saya sanggup dan bersedia membayar harga lelang sebesar{" "}
                  <strong>{formatRupiahFull(amount)}</strong> ({rupiahWords(amount)})
                  secara penuh dan sekaligus.
                </li>
                <li>
                  Pembayaran saya lakukan di lokasi pengambilan ({pickup}),
                  secara tunai atau transfer yang dilakukan di lokasi, pada saat
                  pengambilan barang, paling lambat <strong>{fmtLong(deadline)}</strong>.
                </li>
                <li>
                  Saya akan membawa KTP asli sesuai nama yang saya daftarkan
                  pada saat lelang.
                </li>
                <li>
                  Saya menerima barang dalam kondisi apa adanya sesuai yang
                  ditampilkan pada lot lelang dan tidak akan mengajukan keberatan
                  setelah barang diterima.
                </li>
                <li>
                  Apabila saya tidak melakukan pembayaran sampai batas waktu
                  tersebut, saya menerima pembatalan penetapan pemenang oleh
                  panitia tanpa menuntut apa pun.
                </li>
              </ol>
              <p>
                Demikian pernyataan ini saya buat dengan sebenarnya dan tanpa
                paksaan dari pihak mana pun.
              </p>
              <LetterSignature date={today} left={{ label: "Yang menyatakan", name: w.bidder_name, title: "Pemenang Lelang", materai: true }} right={{ label: "Panitia Lelang", name: d.pic_name, title: d.pic_title }} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
