import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import { getPr } from "../api/pr";
import type { PrDetail } from "../api/pr";
import { fmtDate, rupiah } from "./prStatus";
import PdfIcon from "../components/PdfIcon";

export default function MemoFinancePage() {
  const { id } = useParams();
  const [pr, setPr] = useState<PrDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getPr(Number(id))
      .then(setPr)
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Gagal memuat permintaan"),
      );
  }, [id]);

  if (error) {
    return (
      <div className="page">
        <p className="error">{error}</p>
        <Link to="/procurement">Kembali</Link>
      </div>
    );
  }
  if (!pr) return <div className="page">Memuat...</div>;

  const total = pr.items.reduce(
    (s, i) => s + (i.est_price !== null ? i.qty * i.est_price : 0),
    0,
  );
  const today = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const mark = (on: boolean) => (on ? "[x]" : "[ ]");

  return (
    <div className="page">
      <div className="memo-actions">
        <Link to="/procurement">Kembali ke Procurement</Link>
        <button type="button" className="btn-pdf" onClick={() => window.print()}><PdfIcon size={18} /> Cetak / Simpan PDF</button>
      </div>

      <div className="memo-sheet">
        <div className="memo-logos">
          <img src="/logos/aii.png" alt="Asia Investment Indonesia" />
          <img src="/logos/ganbaru.png" alt="Ganbaru Training" />
          <img src="/logos/mak.png" alt="Meraki Asa Khatulistiwa" />
          <img src="/logos/ias.png" alt="Indo Auto Servis" />
          <img src="/logos/mui.png" alt="Mitra Untuk Indonesia" />
        </div>
        <h1 className="memo-title">MEMO INTERNAL</h1>
        <table className="memo-head">
          <tbody>
            <tr><td>Kepada</td><td>: Finance (untuk diteruskan ke Direksi)</td></tr>
            <tr><td>Dari</td><td>: Procurement</td></tr>
            <tr><td>Tanggal</td><td>: {today}</td></tr>
            <tr><td>No. PR</td><td>: {pr.code}</td></tr>
            <tr><td>Perihal</td><td>: Permohonan persetujuan dan pencairan dana pembelian barang</td></tr>
          </tbody>
        </table>
        <hr />

        <p>Bersama memo ini, Procurement mengajukan pembelian barang sesuai permintaan sebagai berikut:</p>
        <table className="memo-head memo-req">
          <tbody>
            <tr><td>Nama Peminta</td><td>: {pr.requester_name}</td></tr>
            <tr><td>Site</td><td>: {pr.site}</td></tr>
            <tr><td>Divisi</td><td>: {pr.division_name ?? "-"}</td></tr>
            {pr.reason && (<tr><td>Alasan permintaan</td><td>: {pr.reason}</td></tr>)}
            {pr.needed_date && (<tr><td>Dibutuhkan paling lambat</td><td>: {fmtDate(pr.needed_date)}</td></tr>)}
          </tbody>
        </table>
        <p>Harga telah diperiksa dan dibandingkan oleh Procurement.</p>
        <p>Rincian sebagai berikut:</p>

        <table className="memo-items">
          <thead>
            <tr>
              <th>No</th>
              <th>Barang</th>
              <th>Jenis</th>
              <th>Jumlah</th>
              <th>Harga satuan</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {pr.items.map((i, n) => (
              <tr key={i.id}>
                <td>{n + 1}</td>
                <td>
                  {i.item_name}
                  {i.note ? " (" + i.note + ")" : ""}
                </td>
                <td>{i.item_type === "asset" ? "Aset" : "Habis pakai"}</td>
                <td>{i.qty} {i.unit}</td>
                <td>{i.est_price !== null ? rupiah(i.est_price) : "-"}</td>
                <td>{i.est_price !== null ? rupiah(i.qty * i.est_price) : "-"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5}>Total</td>
              <td>{total > 0 ? rupiah(total) : "-"}</td>
            </tr>
          </tfoot>
        </table>

        <p>Mohon persetujuan pembelian dan pengaturan dana dengan cara:</p>
        <p className="memo-funding">
          {mark(pr.funding_mode === "advance")} Dana dicairkan terlebih dahulu kepada Procurement
          <br />
          {mark(pr.funding_mode === "reimburse")} Procurement membeli terlebih dahulu, kemudian diganti (reimburse)
        </p>
        <p>Demikian memo ini disampaikan. Terima kasih.</p>

        <div className="memo-sign">
          <div>
            <p>Dibuat oleh,</p>
            <p>Procurement</p>
            <div className="memo-line" />
            
          </div>
          <div>
            <p>Diperiksa,</p>
            <p>Finance</p>
            <div className="memo-line" />
            
          </div>
          <div>
            <p>Disetujui,</p>
            <p>Direktur</p>
            <div className="memo-line" />
            
          </div>
        </div>
        <p className="memo-note">*Nama jelas dan tanda tangan jelas</p>
      </div>
    </div>
  );
}
