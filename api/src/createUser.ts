import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";

// Membaca input tanpa menampilkan ketikan (untuk password)
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let input = "";
    const onData = (chunk: string) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(input);
          return;
        }
        if (c === "\u0003") process.exit(1); // Ctrl+C
        if (c === "\u007f" || c === "\b") input = input.slice(0, -1);
        else input += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const [email, name, role = "admin"] = process.argv.slice(2);
  if (!email || !name || !["admin", "staff", "so", "peminta", "procurement", "mekanik", "manager"].includes(role)) {
    console.error('Pemakaian: createUser <email> "<nama>" [admin|staff]');
    process.exitCode = 1;
    return;
  }

  const password = await askHidden("Password (min 10 karakter): ");
  if (password.length < 10) {
    console.error("Password terlalu pendek.");
    process.exitCode = 1;
    return;
  }
  const again = await askHidden("Ulangi password: ");
  if (password !== again) {
    console.error("Password tidak sama.");
    process.exitCode = 1;
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  try {
    await pool.query(
      "INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)",
      [email.trim().toLowerCase(), name, hash, role],
    );
    console.log(`User ${email} (${role}) berhasil dibuat.`);
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") {
      console.error("Email itu sudah terdaftar.");
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
