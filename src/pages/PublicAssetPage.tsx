import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getPublicAsset } from "../api/public";
import type { PublicAsset } from "../api/public";
import logo from "../assets/prime-logo.png";

export default function PublicAssetPage() {
  const { code = "" } = useParams();
  const [asset, setAsset] = useState<PublicAsset | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getPublicAsset(code)
      .then(setAsset)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Gagal memuat data aset"),
      );
  }, [code]);

  return (
    <div className="pub-page">
      <div className="pub-card">
        <img className="pub-logo" src={logo} alt="PRIME" />

        {error && <p className="pub-error">{error}</p>}
        {!error && !asset && <p className="pub-muted">Memuat...</p>}

        {asset && (
          <>
            <p className="pub-code">{asset.asset_code}</p>
            <h1 className="pub-name">{asset.asset_name}</h1>
            <dl className="pub-grid">
              <div>
                <dt>Entity</dt>
                <dd>{asset.entity}</dd>
              </div>
              <div>
                <dt>Kategori</dt>
                <dd>{asset.category}</dd>
              </div>
              <div>
                <dt>Lokasi</dt>
                <dd>{asset.location ?? "-"}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{asset.status}</dd>
              </div>
              <div className="pub-wide">
                <dt>Serial number (SN)</dt>
                <dd>{asset.serial_number ?? "SN not found"}</dd>
              </div>
            </dl>
          </>
        )}

        <div className="pub-contact">
          <p className="pub-contact-title">
            Hubungi kami segera saat menemukan aset ini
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
