export interface AssetCodeParts {
  entity: string;
  category: string;
  year: number; // 2 digit, mis. 26
  month: number; // 1-12
  sequence: number; // 1-9999
}

const ASSET_CODE_REGEX = /^([A-Z]{3})-([A-Z]{2,3})-(\d{2})-(\d{2})-(\d{4})$/;

const pad = (n: number, len: number) => String(n).padStart(len, "0");

export function buildAssetCode(parts: AssetCodeParts): string {
  const { entity, category, year, month, sequence } = parts;
  const code = [
    entity.toUpperCase(),
    category.toUpperCase(),
    pad(year % 100, 2),
    pad(month, 2),
    pad(sequence, 4),
  ].join("-");

  if (!ASSET_CODE_REGEX.test(code) || month < 1 || month > 12 || sequence < 1) {
    throw new Error(`Kode aset tidak valid: ${code}`);
  }
  return code;
}

export function isValidAssetCode(code: string): boolean {
  const m = ASSET_CODE_REGEX.exec(code);
  if (!m) return false;
  const month = Number(m[4]);
  const sequence = Number(m[5]);
  return month >= 1 && month <= 12 && sequence >= 1;
}

export function parseAssetCode(code: string): AssetCodeParts | null {
  if (!isValidAssetCode(code)) return null;
  const m = ASSET_CODE_REGEX.exec(code)!;
  return {
    entity: m[1],
    category: m[2],
    year: Number(m[3]),
    month: Number(m[4]),
    sequence: Number(m[5]),
  };
}
