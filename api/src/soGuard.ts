import type { NextFunction, Request, Response } from "express";

// Akun role "so" (petugas stok opname) hanya boleh memakai rute di bawah ini.
const SO_ALLOWED: { method: string; re: RegExp }[] = [
  { method: "GET", re: /^\/[^/]+$/ }, // detail aset dan /master
  { method: "GET", re: /^\/$/ }, // daftar aset
  { method: "PATCH", re: /^\/[^/]+$/ }, // ubah aset
  { method: "POST", re: /^\/[^/]+\/opname$/ }, // catat opname
  { method: "GET", re: /^\/[^/]+\/photos(\/[^/]+)?$/ },
  { method: "PUT", re: /^\/[^/]+\/photos\/[^/]+$/ },
  { method: "DELETE", re: /^\/[^/]+\/photos\/[^/]+$/ },
];

function roleOf(res: Response): string | undefined {
  return (res.locals.user as { role?: string } | undefined)?.role;
}

// Dipasang di /api/assets: batasi akun SO ke rute yang diizinkan
export function soGuard(req: Request, res: Response, next: NextFunction) {
  if (roleOf(res) !== "so") {
    next();
    return;
  }
  const ok = SO_ALLOWED.some((r) => r.method === req.method && r.re.test(req.path));
  if (!ok) {
    res.status(403).json({ error: "Akses ditolak" });
    return;
  }
  next();
}

// Dipasang di rute yang tidak boleh diakses akun SO sama sekali
export function denySo(_req: Request, res: Response, next: NextFunction) {
  if (roleOf(res) === "so") {
    res.status(403).json({ error: "Akses ditolak" });
    return;
  }
  next();
}