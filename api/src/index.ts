import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { pool } from "./db.js";
import { requireAuth } from "./auth.js";
import { denySo, soGuard } from "./soGuard.js";
import { denyRoles } from "./roleGuard.js";
import { prRouter } from "./routes/purchaseRequests.js";
import { prAdminRouter } from "./routes/procurementPr.js";
import { stockRouter } from "./routes/stock.js";
import { opnameRouter } from "./routes/opname.js";
import { opnameReportRouter } from "./routes/opnameReport.js";
import { auctionsRouter } from "./routes/auctions.js";
import { requireAdmin, usersRouter } from "./routes/users.js";
import { vendorsRouter } from "./routes/vendors.js";
import { authRouter } from "./routes/auth.js";
import { assetsRouter } from "./routes/assets.js";
import { publicAssetsRouter } from "./routes/publicAssets.js";
import { publicAuctionsRouter } from "./routes/publicAuctions.js";
import { publicVehiclesRouter } from "./routes/publicVehicles.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { vehiclesRouter } from "./routes/vehicles.js";
import { vehicleFilesRouter } from "./routes/vehicleFiles.js";
import { vehicleOpnameRouter, vehicleOpnameReportRouter } from "./routes/vehicleOpname.js";
import { fmsTechniciansRouter } from "./routes/fmsTechnicians.js";
import { fmsPartsRouter } from "./routes/fmsParts.js";
import { fmsStockRouter } from "./routes/fmsStock.js";

const app = express();

// Di server, request melewati 2 proxy (reverse proxy VPS dan nginx container).
// Isi TRUST_PROXY=2 di env server supaya IP pengunjung terbaca benar untuk pembatas login.
if (process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY));
}

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/auth", authRouter);
app.use("/api/public/auctions", publicAuctionsRouter);
app.use("/api/public/vehicles", publicVehiclesRouter);
app.use("/api/public", publicAssetsRouter);
app.use("/api/assets", requireAuth, denyRoles("peminta"), soGuard, opnameRouter, assetsRouter);
app.use("/api/dashboard", requireAuth, denySo, denyRoles("peminta"), dashboardRouter);
app.use("/api/users", requireAuth, usersRouter);
app.use("/api/vendors", requireAuth, requireAdmin, vendorsRouter);
app.use("/api/pr", requireAuth, denySo, prRouter);
app.use("/api/pr-admin", requireAuth, denySo, prAdminRouter);
app.use("/api/stock", requireAuth, denySo, stockRouter);
app.use("/api/opname-report/vehicles", requireAuth, vehicleOpnameReportRouter);
app.use("/api/opname-report", requireAuth, opnameReportRouter);
app.use("/api/auctions", requireAuth, auctionsRouter);
app.use("/api/vehicles", requireAuth, vehiclesRouter);
app.use("/api/vehicles", requireAuth, vehicleFilesRouter);
app.use("/api/vehicles", requireAuth, vehicleOpnameRouter);
app.use("/api/fms/technicians", requireAuth, fmsTechniciansRouter);
app.use("/api/fms/parts", requireAuth, fmsPartsRouter);
app.use("/api/fms/stock", requireAuth, fmsStockRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/health/db", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", db: "connected" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: "error", db: "unreachable" });
  }
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`API berjalan di http://localhost:${port}`);
});
