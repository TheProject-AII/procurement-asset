import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

// Label 40 x 12 mm @ 203 dpi
export const LABEL_W = 320;
export const LABEL_H = 96;

export interface LabelData {
  code: string;
  name: string;
}

export function drawLabel(canvas: HTMLCanvasElement, { code }: LabelData) {
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  ctx.fillStyle = "#000";

  // QR di kiri (skala bulat supaya tajam)
  const qr = QRCode.create(code, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const scale = n <= 25 ? 3 : 2;
  const qrSize = n * scale;
  const qx = 4;
  const qy = Math.floor((LABEL_H - qrSize) / 2);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) {
        ctx.fillRect(qx + c * scale, qy + r * scale, scale, scale);
      }
    }
  }

  // Code 128 di kanan, 1 titik per garis
  const bc = document.createElement("canvas");
  JsBarcode(bc, code, {
    format: "CODE128",
    width: 1,
    height: 48,
    displayValue: false,
    margin: 0,
  });
  const bx = qx + qrSize + 8;
  ctx.drawImage(bc, bx, 10);

  // Teks: kode aset + nama (dipotong kalau kepanjangan)
  ctx.textBaseline = "top";
  ctx.font = "bold 16px monospace";
  ctx.fillText(code, bx, 66);
}
