import { DIRECTOR_NAME, DIRECTOR_TITLE } from "../lib/letterSigner";

interface Signer {
  label: string;
  name?: string;
  title?: string;
  materai?: boolean;
}

const DOTS = "...................................";

const fmtDate = (d: Date) =>
  d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });

// Blok tanda tangan bersama semua surat lelang.
// Tanpa `left` = satu tanda tangan (Direktur di kanan).
export default function LetterSignature({ date, left }: { date: Date; left?: Signer }) {
  return (
    <div className="letter-sign2">
      <div className={"letter-sign2-row" + (left ? "" : " single")}>
        {left && (
          <div className="letter-sign2-col">
            <p>&nbsp;</p>
            <p>{left.label}</p>
            {left.materai ? (
              <div
                className="letter-sign-space"
                style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <div className="letter-materai">Materai Rp10.000</div>
              </div>
            ) : (
              <div className="letter-sign-space" />
            )}
            <p className="letter-sign2-name">{left.name || DOTS}</p>
            <p className="letter-sign2-title">{left.title || DOTS}</p>
          </div>
        )}
        <div className="letter-sign2-col">
          <p>Jakarta, {fmtDate(date)}</p>
          <p>{left ? "Mengetahui" : "Hormat kami,"}</p>
          <div className="letter-sign-space" />
          <p className="letter-sign2-name">{DIRECTOR_NAME}</p>
          <p className="letter-sign2-title">{DIRECTOR_TITLE}</p>
        </div>
      </div>
    </div>
  );
}
