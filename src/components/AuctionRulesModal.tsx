import { useState } from "react";
import { AUCTION_RULES } from "../lib/auctionRules";

const KEY = "prime-auction-rules-ok";

function alreadyAccepted(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export default function AuctionRulesModal() {
  const [open, setOpen] = useState(() => !alreadyAccepted());
  const [agree, setAgree] = useState(false);

  if (!open) return null;

  function accept() {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      // penyimpanan browser tidak tersedia, abaikan
    }
    setOpen(false);
  }

  return (
    <div className="modal-backdrop au-rules-backdrop">
      <div
        className="modal-box au-rules"
        role="dialog"
        aria-modal="true"
        aria-labelledby="au-rules-title"
      >
        <h2 id="au-rules-title">Peraturan lelang</h2>
        <p className="pub-muted">
          Baca dan setujui peraturan berikut sebelum melihat atau mengikuti
          lelang.
        </p>
        <ol className="au-rules-list">
          {AUCTION_RULES.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ol>
        <label className="au-check">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
          />
          <span>Saya sudah membaca dan menyetujui peraturan lelang</span>
        </label>
        <div className="modal-actions">
          <button
            type="button"
            className="au-bid-btn"
            disabled={!agree}
            onClick={accept}
          >
            Lanjut ke lelang
          </button>
        </div>
      </div>
    </div>
  );
}
