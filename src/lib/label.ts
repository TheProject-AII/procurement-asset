import QRCode from "qrcode";

// Label T15*30 = 15 x 30 mm. D110 mencetak lebar 12 mm (96 titik) @ 203 dpi.
// Kalau ganti gulungan, ubah LABEL_W (panjang label, 8 titik per mm).
export const LABEL_W = 240; // 30 mm
export const LABEL_H = 96; // 12 mm
// Jarak aman kiri-kanan (titik). Kalau posisi label bergeser, isi tetap tidak terpotong.
export const MARGIN_X = 16; // 2 mm

export const PUBLIC_URL = "https://eproc.so-mak.com";

export interface LabelData {
  code: string;
  serial?: string | null;
}

// Isi QR: alamat halaman publik aset (tanpa login), langsung jadi link di kamera HP
function qrPayload(code: string): string {
  return PUBLIC_URL + "/aset/external/" + code;
}

const FONT = "Consolas, 'Courier New', monospace";

// Ukuran font terbesar (maxPx..minPx) yang membuat semua teks muat di maxW
function fitFont(
  ctx: CanvasRenderingContext2D,
  texts: string[],
  maxPx: number,
  minPx: number,
  maxW: number,
): number {
  for (let px = maxPx; px >= minPx; px--) {
    ctx.font = `bold ${px}px ${FONT}`;
    if (texts.every((t) => ctx.measureText(t).width <= maxW)) return px;
  }
  return minPx;
}

export function drawLabel(
  canvas: HTMLCanvasElement,
  { code, serial }: LabelData,
) {
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);
  ctx.fillStyle = "#000";

  // QR di kiri, skala bulat supaya tajam
  const qr = QRCode.create(qrPayload(code), { errorCorrectionLevel: "L" });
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
  const sn = serial && serial.trim() ? serial.trim() : "";
  const snText = sn ? "SN: " + sn : "SN not found";

  // ID aset tanpa tanda "-", dua baris: entity+kategori, lalu tahun+bulan+urutan
  const parts = code.split("-");
  const lines =
    parts.length === 5
      ? [parts.slice(0, 2).join(""), parts.slice(2).join("")]
      : [parts.join("")];

  const idPx = fitFont(ctx, lines, lines.length === 2 ? 28 : 22, 12, maxW);
  const snPx = fitFont(ctx, [snText], 14, 9, maxW);
  const gap = 4;
  const block = idPx * lines.length + gap * (lines.length - 1) + 8 + snPx;
  let y = Math.round((LABEL_H - block) / 2);

  ctx.textBaseline = "top";
  ctx.font = `bold ${idPx}px ${FONT}`;
  for (const line of lines) {
    ctx.fillText(line, tx, y);
    y += idPx + gap;
  }
  y += 8 - gap;

  ctx.font = `bold ${snPx}px ${FONT}`;
  let shown = snText;
  if (ctx.measureText(shown).width > maxW) {
    while (shown.length > 5 && ctx.measureText(shown + "...").width > maxW) {
      shown = shown.slice(0, -1);
    }
    shown += "...";
  }
  ctx.fillText(shown, tx, y);

  // Hitam-putih murni: tepi huruf tidak abu-abu, jadi tidak blur saat dicetak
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
