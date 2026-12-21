/**
 * Anfragen-Eingang ("Tickets"): alles, was von aussen hereinkommt und noch
 * keine Feier ist. Heute: das Kontaktformular der Website. Spaeter (Stufe 2)
 * auch Mails aus dem Postfach, die die KI vorsortiert.
 *
 * NUR server-seitig importieren.
 */

import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { getDb } from "@/lib/db";
import { CONTACT } from "@/lib/site";
import { createFeier, createKontakt, ensureCrmSchema, log } from "@/lib/crm";
import { mailBereit } from "@/lib/crm-post";
import { ANLAESSE, type Anlass } from "@/lib/crm-typen";

import { ANFRAGE_STATUS, type AnfrageStatus } from "@/lib/crm-anfragen-typen";
export { ANFRAGE_STATUS, type AnfrageStatus };
const istStatus = (x: unknown): x is AnfrageStatus => typeof x === "string" && x in ANFRAGE_STATUS;

export type AnfrageLog = { id: string; at: number; wer: string; art: "notiz" | "system"; text: string };

export type Anfrage = {
  id: string;
  quelle: string;
  name: string;
  email: string | null;
  telefon: string | null;
  betreff: string | null;
  text: string;
  status: AnfrageStatus;
  zustaendig: string | null;
  faellig: string | null;
  eventId: string | null;
  bestaetigtAm: number | null;
  at: number;
  messageId: string | null;
  kategorie: string | null;
  zusammenfassung: string | null;
  dringend: boolean;
  entwurf: string | null;
  eckdaten: { datum: string | null; personen: number | null; anlass: string | null } | null;
  beantwortetAm: number | null;
  /** Was ist zu tun? antworten | bezahlen | pruefen | info (null = noch nicht bewertet) */
  aktion: Aktion | null;
  /** Kurzer naechster Schritt, z. B. „Termin 18.12. bestaetigen“. */
  aufgabe: string | null;
};

export const AKTIONEN = { antworten: "Antworten", bezahlen: "Bezahlen", pruefen: "Prüfen", info: "Nur zur Info" } as const;
export type Aktion = keyof typeof AKTIONEN;

let _schema: Promise<void> | null = null;
async function db() {
  await ensureCrmSchema();
  if (!_schema)
    _schema = getDb()
      .execute(
        `CREATE TABLE IF NOT EXISTS crm_anfragen (
          id TEXT PRIMARY KEY,
          quelle TEXT NOT NULL,
          name TEXT NOT NULL,
          email TEXT,
          telefon TEXT,
          betreff TEXT,
          text TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'offen',
          event_id TEXT,
          bestaetigt_am INTEGER,
          wer TEXT,
          at INTEGER NOT NULL
        )`,
      )
      .then(async () => {
        // Felder fuer Postfach + KI (nachtraeglich).
        for (const sql of [
          "ALTER TABLE crm_anfragen ADD COLUMN message_id TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN kategorie TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN zusammenfassung TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN dringend INTEGER",
          "ALTER TABLE crm_anfragen ADD COLUMN entwurf TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN eckdaten TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN beantwortet_am INTEGER",
          "ALTER TABLE crm_anfragen ADD COLUMN zustaendig TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN faellig TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN aktion TEXT",
          "ALTER TABLE crm_anfragen ADD COLUMN aufgabe TEXT",
          `CREATE TABLE IF NOT EXISTS crm_anfrage_log (
            id TEXT PRIMARY KEY, anfrage_id TEXT NOT NULL, at INTEGER NOT NULL,
            wer TEXT NOT NULL, art TEXT NOT NULL DEFAULT 'system', text TEXT NOT NULL)`,
          "CREATE INDEX IF NOT EXISTS crm_anfrage_log_a ON crm_anfrage_log(anfrage_id)",
          "CREATE UNIQUE INDEX IF NOT EXISTS crm_anfragen_msgid ON crm_anfragen(message_id)",
        ]) {
          try {
            await getDb().execute(sql);
          } catch (e) {
            if (!String(e).includes("duplicate column")) throw e;
          }
        }
      });
  await _schema;
  return getDb();
}

/** Fuer Zusatz-Module (Anhaenge, Zahlungen): stellt das Anfragen-Schema sicher. */
export const anfragenDb = db;

const zu = (r: Record<string, unknown>): Anfrage => ({
  id: String(r.id),
  quelle: String(r.quelle),
  name: String(r.name),
  email: r.email ? String(r.email) : null,
  telefon: r.telefon ? String(r.telefon) : null,
  betreff: r.betreff ? String(r.betreff) : null,
  text: String(r.text),
  status: istStatus(r.status) ? r.status : "offen",
  zustaendig: r.zustaendig ? String(r.zustaendig) : null,
  faellig: r.faellig ? String(r.faellig) : null,
  eventId: r.event_id ? String(r.event_id) : null,
  bestaetigtAm: r.bestaetigt_am == null ? null : Number(r.bestaetigt_am),
  at: Number(r.at),
  messageId: r.message_id ? String(r.message_id) : null,
  kategorie: r.kategorie ? String(r.kategorie) : null,
  zusammenfassung: r.zusammenfassung ? String(r.zusammenfassung) : null,
  dringend: Number(r.dringend ?? 0) === 1,
  entwurf: r.entwurf ? String(r.entwurf) : null,
  eckdaten: r.eckdaten ? (JSON.parse(String(r.eckdaten)) as Anfrage["eckdaten"]) : null,
  beantwortetAm: r.beantwortet_am == null ? null : Number(r.beantwortet_am),
  aktion: r.aktion && String(r.aktion) in AKTIONEN ? (String(r.aktion) as Aktion) : null,
  aufgabe: r.aufgabe ? String(r.aufgabe) : null,
});

/** Setzt „Was ist zu tun“. Reine Info wird automatisch abgelegt (erledigt). */
export async function setAktion(id: string, aktion: Aktion, aufgabe: string | null, wer = "KI") {
  const d = await db();
  await d.execute({ sql: "UPDATE crm_anfragen SET aktion=?, aufgabe=? WHERE id=?", args: [aktion, aufgabe?.slice(0, 120) ?? null, id] });
  if (aktion === "info") {
    const r = await d.execute({ sql: "SELECT status FROM crm_anfragen WHERE id=?", args: [id] });
    if (r.rows[0] && r.rows[0].status !== "erledigt") {
      await d.execute({ sql: "UPDATE crm_anfragen SET status='erledigt', wer=? WHERE id=?", args: [wer, id] });
      await anfrageLog(id, wer, "Nur zur Info – automatisch abgelegt");
    }
  }
}

/** Offene Tickets, die noch keine Aktion haben (fuer die Nachbewertung). */
export async function ohneAktion(limit: number): Promise<Anfrage[]> {
  const r = await (await db()).execute({
    sql: "SELECT * FROM crm_anfragen WHERE status<>'erledigt' AND aktion IS NULL AND kategorie IS NOT NULL ORDER BY at DESC LIMIT ?",
    args: [limit],
  });
  return r.rows.map((x) => zu(x as unknown as Record<string, unknown>));
}

export async function addAnfrage(a: {
  quelle: string;
  name: string;
  email: string | null;
  telefon: string | null;
  betreff: string | null;
  text: string;
  messageId?: string | null;
  at?: number;
}): Promise<string> {
  const id = randomUUID();
  await (await db()).execute({
    sql: `INSERT INTO crm_anfragen (id,quelle,name,email,telefon,betreff,text,status,at,message_id)
          VALUES (?,?,?,?,?,?,?,'offen',?,?)`,
    args: [id, a.quelle, a.name, a.email, a.telefon, a.betreff, a.text, a.at ?? Date.now(), a.messageId ?? null],
  });
  return id;
}

/** Gibt es schon ein Website-Ticket dieser Adresse um diese Zeit? (gegen Doppel aus dem Postfach) */
export async function gibtWebsiteAnfrage(email: string, at: number): Promise<boolean> {
  const r = await (await db()).execute({
    sql: "SELECT 1 FROM crm_anfragen WHERE quelle='Website' AND lower(email)=? AND at BETWEEN ? AND ? LIMIT 1",
    args: [email.toLowerCase(), at - 15 * 60_000, at + 15 * 60_000],
  });
  return r.rows.length > 0;
}

export async function getAnfrageIdZuMessageId(messageId: string): Promise<string | null> {
  const r = await (await db()).execute({ sql: "SELECT id FROM crm_anfragen WHERE message_id=?", args: [messageId] });
  return r.rows[0] ? String(r.rows[0].id) : null;
}

export async function gibtMessageId(messageId: string): Promise<boolean> {
  const r = await (await db()).execute({ sql: "SELECT 1 FROM crm_anfragen WHERE message_id=?", args: [messageId] });
  return r.rows.length > 0;
}

/** Ergebnis der KI-Sortierung speichern. Werbung/Spam wird direkt erledigt. */
export async function setKiErgebnis(
  id: string,
  k: {
    kategorie: string;
    zusammenfassung: string;
    dringend: boolean;
    entwurf: string | null;
    eventId: string | null;
    eckdaten: Anfrage["eckdaten"];
  },
) {
  await (await db()).execute({
    sql: `UPDATE crm_anfragen SET kategorie=?, zusammenfassung=?, dringend=?, entwurf=?, eckdaten=?,
            event_id=COALESCE(event_id, ?), status=CASE WHEN ?='werbung' THEN 'erledigt' ELSE status END
          WHERE id=?`,
    args: [k.kategorie, k.zusammenfassung, k.dringend ? 1 : 0, k.entwurf, JSON.stringify(k.eckdaten), k.eventId, k.kategorie, id],
  });
}

export async function ohneKi(limit = 20): Promise<Anfrage[]> {
  const r = await (await db()).execute({
    sql: "SELECT * FROM crm_anfragen WHERE kategorie IS NULL ORDER BY at DESC LIMIT ?",
    args: [limit],
  });
  return r.rows.map((x) => zu(x as unknown as Record<string, unknown>));
}

export async function markiereBeantwortet(id: string, wer: string) {
  await (await db()).execute({
    sql: "UPDATE crm_anfragen SET beantwortet_am=?, status='wartet', wer=? WHERE id=?",
    args: [Date.now(), wer, id],
  });
}

export async function listAnfragen(): Promise<Anfrage[]> {
  const r = await (await db()).execute(
    "SELECT * FROM crm_anfragen ORDER BY status = 'erledigt', at DESC LIMIT 600",
  );
  return r.rows.map((x) => zu(x as unknown as Record<string, unknown>));
}

export async function zaehleOffeneAnfragen(): Promise<number> {
  const r = await (await db()).execute("SELECT COUNT(*) AS n FROM crm_anfragen WHERE status<>'erledigt'");
  return Number(r.rows[0]?.n ?? 0);
}

export async function getAnfrage(id: string): Promise<Anfrage | null> {
  const r = await (await db()).execute({ sql: "SELECT * FROM crm_anfragen WHERE id=?", args: [id] });
  return r.rows[0] ? zu(r.rows[0] as unknown as Record<string, unknown>) : null;
}

export async function setAnfrageStatus(id: string, status: AnfrageStatus, wer: string) {
  await aendereAnfrage(id, { status }, wer);
}

const FELD_TEXT: Record<string, string> = {
  status: "Status",
  kategorie: "Art",
  zustaendig: "Zuständig",
  dringend: "Dringend",
  faellig: "Wiedervorlage",
};

/** Ändert Eigenschaften eines Tickets und schreibt jede Änderung in den Verlauf. */
export async function aendereAnfrage(
  id: string,
  p: { status?: AnfrageStatus; kategorie?: string; zustaendig?: string | null; dringend?: boolean; faellig?: string | null },
  wer: string,
) {
  const alt = await getAnfrage(id);
  if (!alt) return;
  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  const eintraege: string[] = [];
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined) continue;
    const vorher = (alt as Record<string, unknown>)[k];
    if (vorher === v) continue;
    sets.push(`${k}=?`);
    args.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
    const zeig = (x: unknown) =>
      x == null || x === "" ? "–" : k === "faellig" ? String(x).split("-").reverse().join(".") : k === "status" ? ANFRAGE_STATUS[x as AnfrageStatus] : typeof x === "boolean" ? (x ? "ja" : "nein") : String(x);
    eintraege.push(`${FELD_TEXT[k] ?? k}: ${zeig(vorher)} → ${zeig(v)}`);
  }
  if (!sets.length) return;
  await (await db()).execute({ sql: `UPDATE crm_anfragen SET ${sets.join(",")}, wer=? WHERE id=?`, args: [...args, wer, id] });
  for (const t of eintraege) await anfrageLog(id, wer, t);
}

export async function anfrageLog(id: string, wer: string, text: string, art: "notiz" | "system" = "system") {
  await (await db()).execute({
    sql: "INSERT INTO crm_anfrage_log (id,anfrage_id,at,wer,art,text) VALUES (?,?,?,?,?,?)",
    args: [randomUUID(), id, Date.now(), wer, art, text],
  });
}

export async function listAnfrageLog(id: string): Promise<AnfrageLog[]> {
  const r = await (await db()).execute({
    sql: "SELECT * FROM crm_anfrage_log WHERE anfrage_id=? ORDER BY at DESC",
    args: [id],
  });
  return r.rows.map((x) => ({
    id: String(x.id),
    at: Number(x.at),
    wer: String(x.wer),
    art: x.art === "notiz" ? "notiz" : "system",
    text: String(x.text),
  }));
}

/** Andere Tickets desselben Absenders (neueste zuerst). */
export async function weitereVomAbsender(a: Anfrage): Promise<Anfrage[]> {
  if (!a.email) return [];
  const r = await (await db()).execute({
    sql: "SELECT * FROM crm_anfragen WHERE lower(email)=lower(?) AND id<>? ORDER BY at DESC LIMIT 20",
    args: [a.email, a.id],
  });
  return r.rows.map((x) => zu(x as unknown as Record<string, unknown>));
}

export async function setEntwurf(id: string, entwurf: string) {
  await (await db()).execute({ sql: "UPDATE crm_anfragen SET entwurf=? WHERE id=?", args: [entwurf, id] });
}

/** Ticket einer bestehenden Feier zuordnen (oder loesen mit null). */
export async function ordneFeierZu(id: string, eventId: string | null, wer: string) {
  await (await db()).execute({ sql: "UPDATE crm_anfragen SET event_id=?, wer=? WHERE id=?", args: [eventId, wer, id] });
  await anfrageLog(id, wer, eventId ? "Einer Feier zugeordnet" : "Zuordnung zur Feier gelöst");
  if (eventId) await log(eventId, wer, "Ticket aus dem Eingang zugeordnet");
}

/** Mehrere Tickets auf einmal auf einen Status setzen. */
export async function statusFuerViele(ids: string[], status: AnfrageStatus, wer: string) {
  for (const id of ids.slice(0, 500)) await aendereAnfrage(id, { status }, wer);
}

/** Macht aus einer Anfrage einen Kontakt + eine neue Feier und verknuepft beides. */
export async function anfrageZuFeier(id: string, wer: string): Promise<string | null> {
  const a = await getAnfrage(id);
  if (!a) return null;
  if (a.eventId) return a.eventId;
  const kontaktId = await createKontakt({
    name: a.name,
    firma: null,
    email: a.email,
    telefon: a.telefon,
    adresse: null,
    notiz: null,
  });
  const eventId = await createFeier(
    {
      titel: feierTitel(a),
      anlass: a.eckdaten?.anlass && a.eckdaten.anlass in ANLAESSE ? (a.eckdaten.anlass as Anlass) : "sonstiges",
      datum: a.eckdaten?.datum && /^\d{4}-\d{2}-\d{2}$/.test(a.eckdaten.datum) ? a.eckdaten.datum : null,
      zeitEinlass: null,
      zeitBeginn: null,
      zeitEssen: null,
      zeitEnde: null,
      personen: a.eckdaten?.personen ?? null,
      kinder: null,
      raum: null,
      kontaktId,
      zustaendig: wer,
      menueNotiz: null,
      allergien: null,
      notiz: `Anfrage über ${a.quelle}:\n\n${a.text}`,
      quelle: a.quelle,
      fristPersonen: null,
      schicht: null,
    },
    wer,
  );
  await (await db()).execute({
    sql: "UPDATE crm_anfragen SET event_id=?, status='erledigt', wer=? WHERE id=?",
    args: [eventId, wer, id],
  });
  await log(eventId, wer, "Aus Anfrage im Eingang angelegt");
  return eventId;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Automatische Eingangsbestaetigung an den Absender. Gibt true zurueck, wenn Resend sie angenommen hat. */
export async function sendeEingangsbestaetigung(anfrageId: string): Promise<boolean> {
  const a = await getAnfrage(anfrageId);
  const zugang = mailBereit();
  if (!a?.email || !zugang) return false;
  const vorname = a.name.split(/\s+/)[0];
  const text = [
    `Hallo ${vorname},`,
    "",
    "danke für deine Nachricht! Sie ist gut bei uns angekommen, und wir melden uns so bald wie möglich bei dir.",
    "",
    `Wenn es eilt, erreichst du uns telefonisch unter ${CONTACT.phone}.`,
    "",
    "Das hast du uns geschrieben:",
    "",
    ...a.text.split("\n").map((z) => `> ${z}`),
    "",
    "Herzliche Grüße",
    "dein Team von Wald & Wiese",
    `${CONTACT.street} · ${CONTACT.postalCode} ${CONTACT.city}`,
    "restaurant-waldwiese.de",
  ].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;color:#1a1a1a;line-height:1.6;max-width:560px">
    ${text
      .split("\n\n")
      .map((absatz) =>
        absatz.startsWith("> ")
          ? `<blockquote style="margin:0 0 16px;padding:10px 14px;border-left:3px solid #ccc;color:#555;white-space:pre-wrap">${esc(absatz.replace(/^> ?/gm, ""))}</blockquote>`
          : `<p style="margin:0 0 16px;white-space:pre-line">${esc(absatz)}</p>`,
      )
      .join("")}
  </div>`;
  try {
    const { error } = await new Resend(zugang.apiKey).emails.send({
      from: zugang.from,
      to: a.email,
      replyTo: CONTACT.email,
      subject: "Deine Nachricht an Wald & Wiese ist angekommen",
      text,
      html,
      tags: [{ name: "mail_type", value: "eingangsbestaetigung" }],
    });
    if (error) {
      console.error("[anfragen] Eingangsbestaetigung:", error);
      return false;
    }
    await (await db()).execute({
      sql: "UPDATE crm_anfragen SET bestaetigt_am=? WHERE id=?",
      args: [Date.now(), anfrageId],
    });
    return true;
  } catch (e) {
    console.error("[anfragen] Eingangsbestaetigung:", e);
    return false;
  }
}

/**
 * Antwort auf eine Anfrage senden (von info@, Kopie ins eigene Postfach).
 * Gehoert die Anfrage zu einer Feier, laeuft der Versand ueber die Akte und
 * steht dort im Verlauf.
 */
export async function antwortSenden(
  id: string,
  e: { an: string; betreff: string; text: string },
  wer: string,
): Promise<string | null> {
  const a = await getAnfrage(id);
  if (!a) return "Anfrage nicht gefunden.";
  if (a.eventId) {
    const { sendeMail } = await import("@/lib/crm-post");
    const f = await sendeMail(a.eventId, { ...e, dateiIds: [] }, wer);
    if (f) return f;
  } else {
    const zugang = mailBereit();
    if (!zugang) return "Der Mailversand ist nicht eingerichtet.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.an.trim())) return "Bitte eine gültige Empfänger-Adresse eintragen.";
    if (e.text.trim().length < 10) return "Der Text fehlt.";
    const { error } = await new Resend(zugang.apiKey).emails.send({
      from: zugang.from,
      to: e.an.trim(),
      bcc: CONTACT.email,
      replyTo: CONTACT.email,
      subject: e.betreff.trim(),
      text: e.text.trim(),
      html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#12201a">${esc(e.text.trim())
        .split(/\n{2,}/)
        .map((x) => `<p style="margin:0 0 14px">${x.replace(/\n/g, "<br>")}</p>`)
        .join("")}</div>`,
      tags: [{ name: "mail_type", value: "crm_antwort" }],
    });
    if (error) {
      console.error("[anfragen] Antwort:", error);
      return error.name === "daily_quota_exceeded"
        ? "Das Tageslimit des Mailversands ist erreicht. Bitte morgen senden oder den Resend-Tarif erhöhen."
        : "Senden hat nicht geklappt: " + error.message;
    }
  }
  await markiereBeantwortet(id, wer);
  await anfrageLog(id, wer, `Antwort gesendet an ${e.an.trim()}: „${e.betreff.trim()}“`);
  return null;
}

function feierTitel(a: Anfrage): string {
  const wer = a.name.includes("@") ? a.name.split("@")[0] : a.name;
  if (a.eckdaten?.anlass && a.eckdaten.anlass in ANLAESSE && a.eckdaten.anlass !== "sonstiges")
    return `${ANLAESSE[a.eckdaten.anlass as Anlass]} ${wer}`.slice(0, 160);
  const b = (a.betreff ?? "").replace(/^((re|aw|wg|fwd?)\s*:\s*)+/i, "").trim();
  return (b || `Anfrage ${wer}`).slice(0, 160);
}

/**
 * Legt fuer alle offenen Feier-Anfragen ohne Feier je Absender EINE Feier an
 * (mehrere Mails derselben Person landen an derselben Feier).
 */
export async function feierAnfragenAnlegen(wer: string): Promise<number> {
  const offen = (await listAnfragen()).filter(
    (a) => a.status === "offen" && !a.eventId && a.kategorie === "feier_anfrage",
  );
  const gruppen = new Map<string, Anfrage[]>();
  for (const a of offen) {
    const k = (a.email ?? a.id).toLowerCase();
    gruppen.set(k, [...(gruppen.get(k) ?? []), a]);
  }
  let n = 0;
  for (const g of gruppen.values()) {
    g.sort((x, y) => y.at - x.at);
    const haupt = g.find((x) => x.eckdaten?.datum) ?? g[0];
    const eventId = await anfrageZuFeier(haupt.id, wer);
    if (!eventId) continue;
    n++;
    for (const x of g) {
      if (x.id === haupt.id) continue;
      await (await db()).execute({
        sql: "UPDATE crm_anfragen SET event_id=?, status='erledigt', wer=? WHERE id=?",
        args: [eventId, wer, x.id],
      });
    }
  }
  return n;
}
