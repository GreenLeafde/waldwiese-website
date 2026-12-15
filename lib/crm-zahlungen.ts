/**
 * Rechnungen aus dem Postfach: PDF-Anhaenge speichern, Zahlungsdaten per KI
 * auslesen, offene Zahlungen mit GiroCode (EPC-QR) zum Ueberweisen anzeigen.
 *
 * NUR server-seitig importieren.
 */

import { randomUUID } from "node:crypto";
import { anfragenDb, anfrageLog, setAktion, setAnfrageStatus } from "@/lib/crm-anfragen";

export const MAX_ANHANG = 8 * 1024 * 1024;
const ERLAUBT = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "text/calendar",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);
/** Stand der Anhang-Regeln: Mails mit kleinerem Wert werden noch einmal geprüft. */
export const ANHANG_REGEL = 2;

/** Kurzes Etikett für die Anzeige. */
export function anhangArt(mime: string): { text: string; ton: string } {
  if (mime === "application/pdf") return { text: "PDF", ton: "bg-rose-100 text-rose-700" };
  if (mime.startsWith("image/")) return { text: "BILD", ton: "bg-sky-100 text-sky-700" };
  if (mime === "text/calendar") return { text: "TERMIN", ton: "bg-violet-100 text-violet-700" };
  if (mime.includes("word")) return { text: "WORD", ton: "bg-blue-100 text-blue-700" };
  if (mime.includes("excel") || mime.includes("sheet")) return { text: "EXCEL", ton: "bg-emerald-100 text-emerald-700" };
  if (mime.includes("powerpoint") || mime.includes("presentation")) return { text: "FOLIEN", ton: "bg-orange-100 text-orange-700" };
  return { text: "DATEI", ton: "bg-zinc-100 text-zinc-700" };
}

export type Anhang = { id: string; anfrageId: string; name: string; mime: string; groesse: number; createdAt: number };

export type ZahlArt = "ueberweisung" | "lastschrift" | "bereits_bezahlt" | "keine";
export type ZahlStatus = "offen" | "bezahlt" | "erledigt";

export type Zahlung = {
  id: string;
  anfrageId: string;
  anhangId: string | null;
  empfaenger: string | null;
  iban: string | null;
  bic: string | null;
  betragCents: number | null;
  waehrung: string;
  faellig: string | null;
  rechnungsdatum: string | null;
  rechnungsnr: string | null;
  zweck: string | null;
  art: ZahlArt;
  status: ZahlStatus;
  bezahltAm: number | null;
  bezahltVon: string | null;
  hinweis: string | null;
  createdAt: number;
  // aus der Anfrage
  absender?: string;
  absenderEmail?: string | null;
  betreff?: string | null;
};

let _schema: Promise<void> | null = null;
async function db() {
  const d = await anfragenDb();
  if (!_schema)
    _schema = (async () => {
      for (const sql of [
        `CREATE TABLE IF NOT EXISTS crm_anfrage_anhaenge (
          id TEXT PRIMARY KEY, anfrage_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL,
          groesse INTEGER NOT NULL, daten TEXT NOT NULL, created_at INTEGER NOT NULL)`,
        "CREATE INDEX IF NOT EXISTS crm_anfrage_anhaenge_a ON crm_anfrage_anhaenge(anfrage_id)",
        `CREATE TABLE IF NOT EXISTS crm_zahlungen (
          id TEXT PRIMARY KEY, anfrage_id TEXT NOT NULL, anhang_id TEXT,
          empfaenger TEXT, iban TEXT, bic TEXT, betrag_cents INTEGER, waehrung TEXT NOT NULL DEFAULT 'EUR',
          faellig TEXT, rechnungsdatum TEXT, rechnungsnr TEXT, zweck TEXT,
          art TEXT NOT NULL, status TEXT NOT NULL, bezahlt_am INTEGER, bezahlt_von TEXT,
          hinweis TEXT, created_at INTEGER NOT NULL)`,
        "CREATE INDEX IF NOT EXISTS crm_zahlungen_a ON crm_zahlungen(anfrage_id)",
        "ALTER TABLE crm_anfragen ADD COLUMN anhaenge_geprueft INTEGER",
        "ALTER TABLE crm_anfragen ADD COLUMN zahlung_geprueft INTEGER",
      ]) {
        try {
          await d.execute(sql);
        } catch (e) {
          if (!String(e).includes("duplicate column")) throw e;
        }
      }
    })();
  await _schema;
  return d;
}

/* ---------- Anhaenge ---------- */

export function anhangErlaubt(mime: string, groesse: number) {
  return ERLAUBT.has(mime) && groesse > 0 && groesse <= MAX_ANHANG;
}

export async function anhaengeGeprueft(anfrageId: string): Promise<boolean> {
  const r = await (await db()).execute({ sql: "SELECT anhaenge_geprueft FROM crm_anfragen WHERE id=?", args: [anfrageId] });
  return Number(r.rows[0]?.anhaenge_geprueft ?? 0) >= ANHANG_REGEL;
}

/** Anfragen aus dem Postfach, deren Anhänge noch nach alter Regel (oder gar nicht) geprüft sind. */
export async function anhangOffeneMessageIds(): Promise<Map<string, string>> {
  const r = await (await db()).execute({
    sql: "SELECT id, message_id FROM crm_anfragen WHERE message_id IS NOT NULL AND COALESCE(anhaenge_geprueft,0) < ?",
    args: [ANHANG_REGEL],
  });
  return new Map(r.rows.map((x) => [String(x.message_id), String(x.id)]));
}

export async function anhaengeAlsGeprueft(anfrageId: string) {
  await (await db()).execute({ sql: "UPDATE crm_anfragen SET anhaenge_geprueft=? WHERE id=?", args: [ANHANG_REGEL, anfrageId] });
}

/** Speichert die erlaubten Anhaenge einer Mail (einmalig je Anfrage). */
export async function speichereAnhaenge(
  anfrageId: string,
  dateien: { name: string; mime: string; inhalt: Buffer }[],
): Promise<number> {
  const d = await db();
  let n = 0;
  const da = await d.execute({ sql: "SELECT name, groesse FROM crm_anfrage_anhaenge WHERE anfrage_id=?", args: [anfrageId] });
  const schon = new Set(da.rows.map((r) => `${r.name}|${r.groesse}`));
  for (const f of dateien) {
    if (!anhangErlaubt(f.mime, f.inhalt.length)) continue;
    if (schon.has(`${f.name.slice(0, 200)}|${f.inhalt.length}`)) continue;
    await d.execute({
      sql: "INSERT INTO crm_anfrage_anhaenge (id,anfrage_id,name,mime,groesse,daten,created_at) VALUES (?,?,?,?,?,?,?)",
      args: [randomUUID(), anfrageId, f.name.slice(0, 200), f.mime, f.inhalt.length, f.inhalt.toString("base64"), Date.now()],
    });
    n++;
  }
  await d.execute({ sql: "UPDATE crm_anfragen SET anhaenge_geprueft=? WHERE id=?", args: [ANHANG_REGEL, anfrageId] });
  return n;
}

const zuAnhang = (r: Record<string, unknown>): Anhang => ({
  id: String(r.id),
  anfrageId: String(r.anfrage_id),
  name: String(r.name),
  mime: String(r.mime),
  groesse: Number(r.groesse),
  createdAt: Number(r.created_at),
});

export async function listAnhaenge(anfrageId: string): Promise<Anhang[]> {
  const r = await (await db()).execute({
    sql: "SELECT id,anfrage_id,name,mime,groesse,created_at FROM crm_anfrage_anhaenge WHERE anfrage_id=? ORDER BY created_at",
    args: [anfrageId],
  });
  return r.rows.map((x) => zuAnhang(x as unknown as Record<string, unknown>));
}

/** Anzahl Anhaenge je Anfrage (fuer die Liste). */
export async function anhangZaehler(): Promise<Map<string, number>> {
  const r = await (await db()).execute("SELECT anfrage_id, COUNT(*) AS n FROM crm_anfrage_anhaenge GROUP BY anfrage_id");
  return new Map(r.rows.map((x) => [String(x.anfrage_id), Number(x.n)]));
}

export async function getAnhangDaten(id: string): Promise<(Anhang & { daten: string }) | null> {
  const r = await (await db()).execute({ sql: "SELECT * FROM crm_anfrage_anhaenge WHERE id=?", args: [id] });
  const x = r.rows[0] as unknown as Record<string, unknown> | undefined;
  return x ? { ...zuAnhang(x), daten: String(x.daten) } : null;
}

/* ---------- Zahlungen ---------- */

const zuZahlung = (r: Record<string, unknown>): Zahlung => ({
  id: String(r.id),
  anfrageId: String(r.anfrage_id),
  anhangId: r.anhang_id ? String(r.anhang_id) : null,
  empfaenger: r.empfaenger ? String(r.empfaenger) : null,
  iban: r.iban ? String(r.iban) : null,
  bic: r.bic ? String(r.bic) : null,
  betragCents: r.betrag_cents == null ? null : Number(r.betrag_cents),
  waehrung: String(r.waehrung ?? "EUR"),
  faellig: r.faellig ? String(r.faellig) : null,
  rechnungsdatum: r.rechnungsdatum ? String(r.rechnungsdatum) : null,
  rechnungsnr: r.rechnungsnr ? String(r.rechnungsnr) : null,
  zweck: r.zweck ? String(r.zweck) : null,
  art: (["ueberweisung", "lastschrift", "bereits_bezahlt", "keine"].includes(String(r.art)) ? r.art : "ueberweisung") as ZahlArt,
  status: (["offen", "bezahlt", "erledigt"].includes(String(r.status)) ? r.status : "offen") as ZahlStatus,
  bezahltAm: r.bezahlt_am == null ? null : Number(r.bezahlt_am),
  bezahltVon: r.bezahlt_von ? String(r.bezahlt_von) : null,
  hinweis: r.hinweis ? String(r.hinweis) : null,
  createdAt: Number(r.created_at),
  absender: r.a_name ? String(r.a_name) : undefined,
  absenderEmail: r.a_email ? String(r.a_email) : null,
  betreff: r.a_betreff ? String(r.a_betreff) : null,
});

const SELECT = `SELECT z.*, a.name AS a_name, a.email AS a_email, a.betreff AS a_betreff
  FROM crm_zahlungen z JOIN crm_anfragen a ON a.id = z.anfrage_id`;

export async function listZahlungen(): Promise<Zahlung[]> {
  const r = await (await db()).execute(
    `${SELECT} ORDER BY z.status <> 'offen', COALESCE(z.faellig, '9999-12-31'), z.created_at DESC LIMIT 500`,
  );
  return r.rows.map((x) => zuZahlung(x as unknown as Record<string, unknown>));
}

export async function zahlungenZuAnfrage(anfrageId: string): Promise<Zahlung[]> {
  const r = await (await db()).execute({ sql: `${SELECT} WHERE z.anfrage_id=? ORDER BY z.created_at`, args: [anfrageId] });
  return r.rows.map((x) => zuZahlung(x as unknown as Record<string, unknown>));
}

export async function zaehleOffeneZahlungen(): Promise<{ anzahl: number; summeCents: number; ueberfaellig: number }> {
  const heute = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const r = await (await db()).execute({
    sql: `SELECT COUNT(*) AS n, COALESCE(SUM(betrag_cents),0) AS s,
            SUM(CASE WHEN faellig IS NOT NULL AND faellig < ? THEN 1 ELSE 0 END) AS u
          FROM crm_zahlungen WHERE status='offen' AND art='ueberweisung'`,
    args: [heute],
  });
  const x = r.rows[0];
  return { anzahl: Number(x?.n ?? 0), summeCents: Number(x?.s ?? 0), ueberfaellig: Number(x?.u ?? 0) };
}

/** Normalisiert eine IBAN (Leerzeichen raus, gross) und prueft die Pruefziffer. */
export function ibanNormal(iban: string | null): string | null {
  if (!iban) return null;
  const s = iban.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s) ? s : null;
}
export function ibanGueltig(iban: string): boolean {
  const s = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of s) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}

export async function speichereZahlung(
  z: Omit<Zahlung, "id" | "status" | "bezahltAm" | "bezahltVon" | "createdAt" | "absender" | "absenderEmail" | "betreff">,
  wer: string,
): Promise<string> {
  const id = randomUUID();
  const status: ZahlStatus = z.art === "ueberweisung" ? "offen" : "erledigt";
  const d = await db();
  await d.execute({
    sql: `INSERT INTO crm_zahlungen (id,anfrage_id,anhang_id,empfaenger,iban,bic,betrag_cents,waehrung,faellig,rechnungsdatum,rechnungsnr,zweck,art,status,hinweis,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [
      id, z.anfrageId, z.anhangId, z.empfaenger, z.iban, z.bic, z.betragCents, z.waehrung || "EUR",
      z.faellig, z.rechnungsdatum, z.rechnungsnr, z.zweck, z.art, status, z.hinweis, Date.now(),
    ],
  });
  await d.execute({ sql: "UPDATE crm_anfragen SET zahlung_geprueft=1 WHERE id=?", args: [z.anfrageId] });
  const betrag = z.betragCents != null ? ` über ${(z.betragCents / 100).toFixed(2).replace(".", ",")} €` : "";
  const text =
    z.art === "ueberweisung"
      ? `Rechnung erkannt${betrag} – zu überweisen${z.faellig ? ` bis ${z.faellig.split("-").reverse().join(".")}` : ""}`
      : z.art === "lastschrift"
        ? `Rechnung erkannt${betrag} – wird per Lastschrift eingezogen`
        : z.art === "bereits_bezahlt"
          ? `Rechnung erkannt${betrag} – laut Beleg bereits bezahlt`
          : "Keine Zahlung nötig";
  await anfrageLog(z.anfrageId, wer, text);
  if (z.art === "ueberweisung") {
    const euro = z.betragCents != null ? `${(z.betragCents / 100).toFixed(2).replace(".", ",")} € ` : "";
    await setAktion(z.anfrageId, "bezahlen", `${euro}an ${z.empfaenger ?? "Lieferant"} überweisen${z.faellig ? ` bis ${z.faellig.split("-").reverse().slice(0, 2).join(".")}.` : ""}`, wer);
  } else {
    await setAktion(z.anfrageId, "info", null, wer);
  }
  return id;
}

export async function markiereZahlungGeprueft(anfrageId: string) {
  await (await db()).execute({ sql: "UPDATE crm_anfragen SET zahlung_geprueft=1 WHERE id=?", args: [anfrageId] });
}

/** Anfragen mit PDF, deren Zahlung noch nicht ausgelesen wurde. */
export async function rechnungenOhneAuslesung(limit: number): Promise<{ anfrageId: string; anhangId: string }[]> {
  const r = await (await db()).execute({
    sql: `SELECT a.id AS anfrage_id, MIN(h.id) AS anhang_id FROM crm_anfragen a
          JOIN crm_anfrage_anhaenge h ON h.anfrage_id=a.id AND h.mime='application/pdf'
          WHERE a.kategorie='lieferant' AND COALESCE(a.zahlung_geprueft,0)=0
          GROUP BY a.id ORDER BY a.at DESC LIMIT ?`,
    args: [limit],
  });
  return r.rows.map((x) => ({ anfrageId: String(x.anfrage_id), anhangId: String(x.anhang_id) }));
}

export async function getZahlung(id: string): Promise<Zahlung | null> {
  const r = await (await db()).execute({ sql: `${SELECT} WHERE z.id=?`, args: [id] });
  const x = r.rows[0] as unknown as Record<string, unknown> | undefined;
  return x ? zuZahlung(x) : null;
}

export async function setZahlungStatus(id: string, status: ZahlStatus, art: ZahlArt | null, wer: string) {
  const z = await getZahlung(id);
  if (!z) return;
  const d = await db();
  await d.execute({
    sql: "UPDATE crm_zahlungen SET status=?, art=COALESCE(?,art), bezahlt_am=?, bezahlt_von=? WHERE id=?",
    args: [status, art, status === "bezahlt" ? Date.now() : null, status === "bezahlt" ? wer : null, id],
  });
  const text =
    status === "bezahlt"
      ? "Als bezahlt markiert"
      : status === "offen"
        ? "Zahlung wieder offen"
        : art === "lastschrift"
          ? "Wird per Lastschrift eingezogen"
          : "Keine Zahlung nötig";
  await anfrageLog(z.anfrageId, wer, text);
  // Ticket mitziehen: bezahlt / nichts zu tun -> erledigt, wieder offen -> In Arbeit
  await setAnfrageStatus(z.anfrageId, status === "offen" ? "in_arbeit" : "erledigt", wer);
}

export async function aendereZahlung(
  id: string,
  p: { empfaenger: string | null; iban: string | null; bic: string | null; betragCents: number | null; faellig: string | null; zweck: string | null },
  wer: string,
) {
  const z = await getZahlung(id);
  if (!z) return;
  await (await db()).execute({
    sql: "UPDATE crm_zahlungen SET empfaenger=?, iban=?, bic=?, betrag_cents=?, faellig=?, zweck=? WHERE id=?",
    args: [p.empfaenger, p.iban, p.bic, p.betragCents, p.faellig, p.zweck, id],
  });
  await anfrageLog(z.anfrageId, wer, "Zahlungsdaten von Hand korrigiert");
}

/** Warnungen: andere IBAN als frueher beim selben Empfaenger/Absender, doppelte Rechnungsnummer. */
export async function warnungen(z: Zahlung): Promise<string[]> {
  const w: string[] = [];
  if (z.iban && !ibanGueltig(z.iban)) w.push("Die IBAN hat eine falsche Prüfziffer – bitte mit der PDF vergleichen.");
  const d = await db();
  if (z.iban && z.absenderEmail) {
    const domain = z.absenderEmail.split("@")[1] ?? "";
    const r = await d.execute({
      sql: `SELECT DISTINCT z.iban FROM crm_zahlungen z JOIN crm_anfragen a ON a.id=z.anfrage_id
            WHERE z.id<>? AND z.iban IS NOT NULL AND (lower(a.email) LIKE ? OR lower(COALESCE(z.empfaenger,''))=lower(?))`,
      args: [z.id, `%@${domain.toLowerCase()}`, z.empfaenger ?? "\u0000"],
    });
    const frueher = r.rows.map((x) => String(x.iban)).filter((i) => i !== z.iban);
    if (frueher.length)
      w.push(
        `Achtung: Frühere Rechnungen dieses Absenders hatten eine andere IBAN (${frueher.map((i) => "…" + i.slice(-4)).join(", ")}). Vor dem Überweisen telefonisch bestätigen – so laufen Rechnungsbetrüge.`,
      );
  }
  if (z.rechnungsnr) {
    const r = await d.execute({
      sql: "SELECT COUNT(*) AS n FROM crm_zahlungen WHERE id<>? AND rechnungsnr=? AND COALESCE(empfaenger,'')=COALESCE(?,'')",
      args: [z.id, z.rechnungsnr, z.empfaenger],
    });
    if (Number(r.rows[0]?.n ?? 0) > 0) w.push("Diese Rechnungsnummer gibt es schon einmal – vielleicht doppelt (z. B. Mahnung oder Kopie).");
  }
  return w;
}

/** EPC-QR („GiroCode“), den Banking-Apps zum Überweisen scannen. */
export function girocodeText(z: Zahlung): string | null {
  if (!z.iban || !z.empfaenger || z.waehrung !== "EUR") return null;
  const betrag = z.betragCents != null && z.betragCents > 0 ? `EUR${(z.betragCents / 100).toFixed(2)}` : "";
  return ["BCD", "002", "1", "SCT", z.bic ?? "", z.empfaenger.slice(0, 70), z.iban, betrag, "", "", (z.zweck ?? z.rechnungsnr ?? "").slice(0, 140)].join("\n");
}

/** Vor erneutem Auslesen: noch offene, automatisch erkannte Zahlungen zu diesem PDF entfernen. */
export async function verwerfeOffeneZuAnhang(anhangId: string) {
  await (await db()).execute({ sql: "DELETE FROM crm_zahlungen WHERE anhang_id=? AND status='offen'", args: [anhangId] });
}
