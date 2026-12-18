import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getPublicVehicle } from "../api/publicVehicles";
import type { PublicVehicle } from "../api/publicVehicles";
import logo from "../assets/prime-logo.png";

export default function PublicVehiclePage() {
  const { plate = "" } = useParams();
  const [v, setV] = useState<PublicVehicle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getPublicVehicle(plate)
      .then(setV)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Gagal memuat data kendaraan"),
      );
  }, [plate]);

  return (
    <div className="pub-page">
      <div className="pub-card">
        <img className="pub-logo" src={logo} alt="PRIME" />

        {error && <p className="pub-error">{error}</p>}
        {!error && !v && <p className="pub-muted">Memuat...</p>}

        {v && (
          <>
            <p className="pub-code">{v.plate_number}</p>
            <h1 className="pub-name">{v.model ?? "Kendaraan"}</h1>
            <dl className="pub-grid">
              <div>
                <dt>Tahun</dt>
                <dd>{v.model_year ?? "-"}</dd>
              </div>
              <div>
                <dt>Warna</dt>
                <dd>{v.color ?? "-"}</dd>
              </div>
              <div className="pub-wide">
                <dt>Pemilik</dt>
                <dd>{v.owner ?? "-"}</dd>
              </div>
            </dl>
          </>
        )}

        <div className="pub-contact">
          <p className="pub-contact-title">
            Hubungi kami segera saat menemukan kendaraan ini
          </p>
          <p>
            <a href="tel:+6285954498220">0859-5449-8220</a>
          </p>
          <p>
            <a href="mailto:it-support@mui.co.id">it-support@mui.co.id</a>
          </p>
          <p className="pub-muted">
            HQ-AII, Plaza Asia Lt. 16, Jl. Sudirman Kav. 59
          </p>
        </div>
      </div>
    </div>
  );
}
