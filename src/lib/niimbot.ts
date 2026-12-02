import { NiimbotBluetoothClient, ImageEncoder, PageColorType } from "@mmote/niimbluelib";

// Kalau hasil cetak terpotong / terputar, ubah dua nilai ini dulu
const PRINT_DIRECTION = "left" as const;
const DENSITY = 3;

let client: NiimbotBluetoothClient | null = null;

export function isBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

async function getClient(): Promise<NiimbotBluetoothClient> {
  if (client) return client;
  const c = new NiimbotBluetoothClient();
  await c.connect(); // memunculkan pilihan perangkat Bluetooth di browser
  client = c;
  return c;
}

export async function printLabel(canvas: HTMLCanvasElement, quantity = 1) {
  const c = await getClient();
  try {
    const taskName = c.getPrintTaskType() ?? "D110";
    const task = c.protocol.newPrintTask(taskName, {
      totalPages: quantity,
      statusPollIntervalMs: 100,
      statusTimeoutMs: 8000,
      pageColor: PageColorType.SingleColor,
      density: DENSITY,
    });
    const encoded = ImageEncoder.encodeCanvas(
      canvas,
      PageColorType.SingleColor,
      PRINT_DIRECTION,
    );
    try {
      await task.printInit();
      await task.printPage(encoded, quantity);
      await task.waitForPageFinished();
      await task.waitForFinished();
    } finally {
      await task.printEnd();
    }
  } catch (e) {
    // Sambungan mungkin putus; buang supaya klik berikutnya menyambung ulang
    try {
      c.disconnect();
    } catch {
      /* abaikan */
    }
    client = null;
    throw e;
  }
}
