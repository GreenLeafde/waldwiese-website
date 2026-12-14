// Exportiert die CRM-Daten der LOKALEN Datenbank als .json.gz fuer den
// Import-Knopf unter /admin/zugaenge. Ohne Zugaenge (crm_users) und ohne die
// lokalen Test-Feiern. Aufruf: node scripts/crm-export.mjs [ausgabe]
import { createClient } from "@libsql/client";
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const TEST_EVENTS = new Set(["eed8718e-8067-4126-b0a0-169a8eb1e253", "9b04f555-4beb-4b46-bfe2-d2aa62e985f7"]);
const TEST_KONTAKTE = new Set(["3358d77c-0f25-4edf-9333-f7d867d1ebe4", "57fdc02d-fa3f-48c1-8da5-326e0417932b"]);
const aus = process.argv[2] ?? ".data/crm-export.json.gz";

const db = createClient({ url: "file:./.data/wald-wiese.db" });
const namen = (await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'crm_%' AND name <> 'crm_users'")).rows.map((r) => String(r.name));
const tabellen = {};
for (const n of namen) {
  const rows = (await db.execute(`SELECT * FROM ${n}`)).rows.filter((r) => {
    if (TEST_EVENTS.has(r.event_id) || (n === "crm_events" && TEST_EVENTS.has(r.id))) return false;
    if (n === "crm_kontakte" && TEST_KONTAKTE.has(r.id)) return false;
    if (n === "crm_anfragen" && /TEST CRM/.test(String(r.betreff ?? ""))) return false;
    return true;
  });
  tabellen[n] = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? { $b64: Buffer.from(v instanceof ArrayBuffer ? v : v.buffer).toString("base64") } : typeof v === "bigint" ? Number(v) : v])));
  console.log(n, tabellen[n].length);
}
const gz = gzipSync(JSON.stringify({ art: "waldwiese-crm-export", version: 1, am: new Date().toISOString(), tabellen }));
writeFileSync(aus, gz);
console.log(aus, Math.round(gz.length / 1024), "KB");
