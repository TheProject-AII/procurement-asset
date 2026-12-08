const idNumber = new Intl.NumberFormat("id-ID");

export const formatNumber = (n: number) => idNumber.format(n);

export function formatRupiahShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9)
    return `Rp ${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 2 })} M`;
  if (abs >= 1e6) return `Rp ${Math.round(n / 1e6).toLocaleString("id-ID")} jt`;
  return `Rp ${idNumber.format(Math.round(n))}`;
}

export function formatRupiahFull(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}