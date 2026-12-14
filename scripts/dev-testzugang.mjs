// Legt in der LOKALEN Datenbank (.data/wald-wiese.db) zwei Test-Zugaenge an
// (oder setzt ihr Passwort neu) und schreibt die Zugangsdaten nach
// .data/dev-login.txt (nicht im Git). Aufruf: node scripts/dev-testzugang.mjs
import { createClient } from "@libsql/client";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync(".data", { recursive: true });
const db = createClient({ url: "file:./.data/wald-wiese.db" });
await db.execute(`CREATE TABLE IF NOT EXISTS crm_users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  rolle TEXT NOT NULL DEFAULT 'team', pw_hash TEXT NOT NULL,
  aktiv INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)`);

const zeilen = [];
for (const [name, email, rolle] of [
  ["Test Inhaber", "inhaber@test.localhost", "inhaber"],
  ["Test Küche", "kueche@test.localhost", "kueche"],
]) {
  const pw = randomBytes(12).toString("base64url");
  const salz = randomBytes(16);
  const hash = `scrypt$${salz.toString("base64url")}$${scryptSync(pw, salz, 64).toString("base64url")}`;
  await db.execute({
    sql: `INSERT INTO crm_users (id,name,email,rolle,pw_hash,aktiv,created_at) VALUES (?,?,?,?,?,1,?)
          ON CONFLICT(email) DO UPDATE SET pw_hash=excluded.pw_hash, rolle=excluded.rolle, aktiv=1`,
    args: [randomUUID(), name, email, rolle, hash, Date.now()],
  });
  zeilen.push(`${email} ${pw}`);
}
writeFileSync(".data/dev-login.txt", zeilen.join("\n") + "\n");
console.log("Test-Zugänge angelegt, Daten in .data/dev-login.txt");
