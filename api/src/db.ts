import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY === "true",
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: ["DATE"],
});
