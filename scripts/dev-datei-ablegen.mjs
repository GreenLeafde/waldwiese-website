// Legt eine Datei aus dem Dateisystem in der LOKALEN Datenbank an einer Feier ab.
// Aufruf: node scripts/dev-datei-ablegen.mjs <eventId> <pfad> [wer]
import { createClient } from "@libsql/client";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const [eventId, pfad, wer = "System"] = process.argv.slice(2);
if (!eventId || !pfad) throw new Error("eventId und pfad angeben");
const buf = readFileSync(pfad);
if (buf.length > 3 * 1024 * 1024) throw new Error("größer als 3 MB");
const name = basename(pfad);
const db = createClient({ url: "file:./.data/wald-wiese.db" });
const ev = await db.execute({ sql: "SELECT titel FROM crm_events WHERE id=?", args: [eventId] });
if (!ev.rows[0]) throw new Error("Feier nicht gefunden");
await db.execute({
  sql: "INSERT INTO crm_dateien (id,event_id,name,mime,groesse,daten,wer,created_at) VALUES (?,?,?,?,?,?,?,?)",
  args: [randomUUID(), eventId, name, "application/pdf", buf.length, buf.toString("base64"), wer, Date.now()],
});
await db.execute({
  sql: "INSERT INTO crm_log (id,event_id,at,wer,text) VALUES (?,?,?,?,?)",
  args: [randomUUID(), eventId, Date.now(), wer, `Datei „${name}“ abgelegt`],
});
console.log(`abgelegt: ${name} (${Math.round(buf.length / 1024)} KB) an „${ev.rows[0].titel}“`);
