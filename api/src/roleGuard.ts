import type { NextFunction, Request, Response } from "express";

function roleOf(res: Response): string | undefined {
  return (res.locals.user as { role?: string } | undefined)?.role;
}

// Hanya role yang disebut boleh lewat
export function allowRoles(...roles: string[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const r = roleOf(res);
    if (!r || !roles.includes(r)) {
      res.status(403).json({ error: "Akses ditolak" });
      return;
    }
    next();
  };
}

// Role yang disebut ditolak, yang lain lewat
export function denyRoles(...roles: string[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const r = roleOf(res);
    if (r && roles.includes(r)) {
      res.status(403).json({ error: "Akses ditolak" });
      return;
    }
    next();
  };
}
