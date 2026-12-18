import QRCode from "qrcode";
import { LABEL_H, LABEL_W, MARGIN_X, PUBLIC_URL, fitFont } from "./label";

export interface VehicleLabelData {
  plate: string;
  owner?: string | null;
}

// Isi QR: halaman publik kendaraan, nopol tanpa spasi (pendek supaya QR tetap kecil kotaknya)
function qrPayload(plate: string): string {
  return PUBLIC_URL + "/k/" + plate.replace(/\s+/g, "").toUpperCase();
}

const FONT = "Consolas, 'Courier New', monospace";

// Bungkus teks per kata jadi paling banyak maxLines baris selebar maxW; null kalau tidak muat
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines: number,
): string[] | null {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (ctx.measureText(next).width <= maxW) {
      cur = next;
    } else {
      if (!cur) return null;
      lines.push(cur);
      cur = w;
      if (ctx.measureText(cur).width > maxW) return null;
    }
  }
  if (cur) lines.push(cur);
  return lines.length <= maxLines ? lines : null;
}

export function drawVehicleLabel(
  canvas: HTMLCanvasElement,
  { plate, owner }: VehicleLabelData,
) {
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  ctx.fillStyle = "#000";

  const qr = QRCode.create(qrPayload(plate), { errorCorrectionLevel: "L" });
  const n = qr.modules.size;
  const scale = Math.max(1, Math.floor(88 / n));
  const qrSize = n * scale;
  const qx = MARGIN_X;
  const qy = Math.floor((LABEL_H - qrSize) / 2);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) {
        ctx.fillRect(qx + c * scale, qy + r * scale, scale, scale);
      }
    }
  }

  const tx = qx + qrSize + 8;
  const maxW = LABEL_W - tx - MARGIN_X;
  const own = owner && owner.trim() ? owner.trim() : "";

  const platePx = fitFont(ctx, [plate], own ? 28 : 32, 12, maxW);
  let ownerPx = 0;
  let ownerLines: string[] = [];
  if (own) {
    for (let px = 14; px >= 9; px--) {
      ctx.font = `bold ${px}px ${FONT}`;
      const w = wrap(ctx, own, maxW, 2);
      if (w) {
        ownerPx = px;
        ownerLines = w;
        break;
      }
    }
    if (ownerLines.length === 0) {
      ownerPx = 9;
      ctx.font = `bold 9px ${FONT}`;
      let shown = own;
      while (shown.length > 5 && ctx.measureText(shown + "...").width > maxW) {
        shown = shown.slice(0, -1);
      }
      ownerLines = [shown + "..."];
    }
  }

  const lineGap = 2;
  const block =
    platePx +
    (ownerLines.length > 0
      ? 6 + ownerPx * ownerLines.length + lineGap * (ownerLines.length - 1)
      : 0);
  let y = Math.round((LABEL_H - block) / 2);

  ctx.textBaseline = "top";
  ctx.font = `bold ${platePx}px ${FONT}`;
  ctx.fillText(plate, tx, y);
  y += platePx + 6;
  ctx.font = `bold ${ownerPx}px ${FONT}`;
  for (const ln of ownerLines) {
    ctx.fillText(ln, tx, y);
    y += ownerPx + lineGap;
  }

  // Hitam-putih murni, sama seperti label aset
  const img = ctx.getImageData(0, 0, LABEL_W, LABEL_H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    const v = lum < 165 ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
