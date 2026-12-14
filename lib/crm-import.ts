/**
 * Einmaliger Import von CRM-Daten aus einer Export-Datei
 * (scripts/crm-export.mjs). Vorhandene Zeilen (gleiche id) bleiben unberuehrt,
 * Zugaenge (crm_users) werden nie importiert.
 */
import { gunzipSync } from "node:zlib";
import { getDb } from "@/lib/db";
import { ensureCrmSchema } from "@/lib/crm";
import { zaehleOffeneAnfragen } from "@/lib/crm-anfragen";

const ERLAUBT = new Set([
  "crm_kontakte", "crm_events", "crm_ablauf", "crm_positionen", "crm_extras", "crm_termine",
  "crm_aufgaben", "crm_log", "crm_dateien", "crm_mails", "crm_anfragen",
]);

type Wert = string | number | null | { $b64: string };

export async function crmImport(datei: Uint8Array): Promise<{ neu: number; vorhanden: number; tabellen: number }> {
  let roh: Buffer;
  try {
    roh = gunzipSync(datei);
  } catch {
    roh = Buffer.from(datei);
  }
  const daten = JSON.parse(roh.toString("utf8")) as { art?: string; tabellen?: Record<string, Record<string, Wert>[]> };
  if (daten.art !== "waldwiese-crm-export" || !daten.tabellen) throw new Error("Das ist keine CRM-Export-Datei.");

  await ensureCrmSchema();
  await zaehleOffeneAnfragen(); // legt crm_anfragen an
  const db = getDb();
  let neu = 0;
  let vorhanden = 0;
  let tabellen = 0;
  for (const [name, zeilen] of Object.entries(daten.tabellen)) {
    if (!ERLAUBT.has(name) || !Array.isArray(zeilen) || !zeilen.length) continue;
    tabellen++;
    const spalten = new Set((await db.execute(`PRAGMA table_info(${name})`)).rows.map((r) => String(r.name)));
    for (let i = 0; i < zeilen.length; i += 50) {
      const stmts = zeilen.slice(i, i + 50).map((z) => {
        const cols = Object.keys(z).filter((c) => spalten.has(c));
        return {
          sql: `INSERT OR IGNORE INTO ${name} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`,
          args: cols.map((c) => {
            const v = z[c];
            return v && typeof v === "object" ? Buffer.from(v.$b64, "base64") : v;
          }),
        };
      });
      const res = await db.batch(stmts, "write");
      for (const r of res) r.rowsAffected ? neu++ : vorhanden++;
    }
  }
  return { neu, vorhanden, tabellen };
}
