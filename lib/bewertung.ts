/**
 * Bewertungs-Einladungen nach dem Besuch (gewünscht von Emili am 18.12.2026).
 *
 * Quelle: die Benachrichtigungs-Mails von Lightspeed („Neue Online-Reservierung“),
 * die der Postfach-Abruf schon als Tickets ablegt. Daraus lesen wir Name,
 * E-Mail, Datum und Uhrzeit des Gastes. Ein paar Stunden nach dem Besuch geht
 * EINE kurze Mail mit dem Link zur Google-Bewertung raus.
 *
 * Schutzregeln:
 *  - Nur Reservierungen, deren Mail NACH dem Einschalten kam (Hinweis an die
 *    Gäste muss ab dann bei der Reservierung stehen, § 7 Abs. 3 UWG).
 *  - Jede Adresse höchstens alle 180 Tage, nie an gesperrte Adressen.
 *  - Abmeldelink in jeder Mail (sperrt die Adresse für jeden Versand).
 *  - Lightspeed meldet keine Stornos: im Admin kann man geplante Mails
 *    überspringen; ist der Besuch länger als 3 Tage her, wird nichts mehr gesendet.
 *
 * NUR server-seitig importieren.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { Resend } from "resend";
import { getDb } from "@/lib/db";
import { anfragenDb } from "@/lib/crm-anfragen";
import { mailBereit } from "@/lib/crm-post";
import { addSuppressions, getSuppressedEmails } from "@/lib/suppressions";
import { CONTACT, GOOGLE_PLACE_ID, SITE } from "@/lib/site";

export const GOOGLE_BEWERTEN_URL = `https://search.google.com/local/writereview?placeid=${GOOGLE_PLACE_ID}`;

export const EINLADUNG_STATUS = {
  geplant: "Geplant",
  gesendet: "Gesendet",
  uebersprungen: "Übersprungen",
  fehler: "Fehler",
} as const;
export type EinladungStatus = keyof typeof EINLADUNG_STATUS;

export type Einladung = {
  anfrageId: string;
  name: string;
  email: string;
  besuch: number;
  gaeste: number | null;
  sendenAb: number;
  status: EinladungStatus;
  grund: string | null;
  gesendetAm: number | null;
};

const STUNDE = 3_600_000;
const TAG = 24 * STUNDE;
const ABSTAND_TAGE = 180;

let _schema: Promise<void> | null = null;
async function db() {
  await anfragenDb();
  if (!_schema)
    _schema = (async () => {
      await getDb().execute(
        `CREATE TABLE IF NOT EXISTS bewertung_einladungen (
          anfrage_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          besuch INTEGER NOT NULL,
          gaeste INTEGER,
          senden_ab INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'geplant',
          grund TEXT,
          gesendet_am INTEGER,
          at INTEGER NOT NULL
        )`,
      );
      await getDb().execute("CREATE INDEX IF NOT EXISTS bewertung_einl_email ON bewertung_einladungen(email)");
      await getDb().execute("CREATE TABLE IF NOT EXISTS bewertung_einstellungen (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    })();
  await _schema;
  return getDb();
}

/* ------------------------------ Einstellung ----------------------------- */

/** Seit wann ist der Versand an? null = aus. */
export async function aktivSeit(): Promise<number | null> {
  const r = await (await db()).execute({ sql: "SELECT v FROM bewertung_einstellungen WHERE k='aktiv_seit'", args: [] });
  const v = r.rows[0]?.v;
  return v ? Number(v) : null;
}

export async function setAktiv(an: boolean) {
  const d = await db();
  if (an) {
    if ((await aktivSeit()) != null) return;
    await d.execute({ sql: "INSERT OR REPLACE INTO bewertung_einstellungen (k, v) VALUES ('aktiv_seit', ?)", args: [String(Date.now())] });
  } else {
    await d.execute("DELETE FROM bewertung_einstellungen WHERE k='aktiv_seit'");
  }
}

/* ------------------------------ Zeit (Berlin) ---------------------------- */

function berlinOffset(ms: number): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Berlin",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  const alsUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return alsUtc - Math.floor(ms / 1000) * 1000;
}

/** Berliner Ortszeit -> Zeitstempel. */
function berlin(j: number, m: number, t: number, h: number, min: number): number {
  const roh = Date.UTC(j, m - 1, t, h, min);
  return roh - berlinOffset(roh - berlinOffset(roh));
}

function berlinStunde(ms: number): number {
  return new Date(ms + berlinOffset(ms)).getUTCHours();
}

/** Mail ein paar Stunden nach dem Besuch, aber nur zwischen 10 und 20 Uhr. */
export function sendezeit(besuch: number): number {
  const ziel = besuch + 3 * STUNDE;
  const h = berlinStunde(ziel);
  const d = new Date(ziel + berlinOffset(ziel));
  const [j, m, t] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
  if (h < 10) return berlin(j, m, t, 10, 0);
  if (h >= 20) return berlin(j, m, t, 10, 0) + TAG;
  return ziel;
}

/* ------------------------- Lightspeed-Mail lesen ------------------------- */

const MONATE = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];

export type Reservierung = { name: string; email: string; besuch: number; gaeste: number | null };

/** Liest eine „Neue Reservierung“-Mail von Lightspeed. at = Eingang der Mail. */
export function leseReservierung(text: string, at: number): Reservierung | null {
  const datum = text.match(/Datum:\s*\S+,\s*(\d{1,2})\.\s*([A-Za-zäÄ]+)/);
  const zeit = text.match(/Zeit:\s*(\d{1,2}):(\d{2})/);
  const name = text.match(/Name des Gastes:\s*(.+)/)?.[1]?.trim();
  const email = text.match(/E-Mail:\s*([^\s<>]+@[^\s<>]+\.[a-z]{2,})/i)?.[1]?.toLowerCase();
  const gaeste = text.match(/Gäste:\s*(\d+)/)?.[1];
  if (!datum || !zeit || !name || !email) return null;
  const monat = MONATE.indexOf(datum[2].toLowerCase()) + 1;
  if (monat < 1) return null;
  const jahrMail = new Date(at).getUTCFullYear();
  let besuch = berlin(jahrMail, monat, Number(datum[1]), Number(zeit[1]), Number(zeit[2]));
  // Reservierung im Dezember für Januar: Jahr weiterzählen.
  if (besuch < at - 2 * TAG) besuch = berlin(jahrMail + 1, monat, Number(datum[1]), Number(zeit[1]), Number(zeit[2]));
  return { name, email, besuch, gaeste: gaeste ? Number(gaeste) : null };
}

/* ------------------------------- Abgleich -------------------------------- */

/** Neue Reservierungs-Tickets seit dem Einschalten übernehmen. */
export async function reservierungenUebernehmen(): Promise<number> {
  const seit = await aktivSeit();
  if (seit == null) return 0;
  const d = await db();
  const r = await d.execute({
    sql: `SELECT a.id, a.text, a.at FROM crm_anfragen a
          LEFT JOIN bewertung_einladungen b ON b.anfrage_id = a.id
          WHERE b.anfrage_id IS NULL AND a.at >= ? AND a.betreff LIKE 'Neue Online-Reservierung%'
          ORDER BY a.at LIMIT 200`,
    args: [seit],
  });
  let neu = 0;
  for (const row of r.rows) {
    const id = String(row.id);
    const res = leseReservierung(String(row.text), Number(row.at));
    if (!res) {
      await d.execute({
        sql: `INSERT OR IGNORE INTO bewertung_einladungen (anfrage_id, name, email, besuch, senden_ab, status, grund, at)
              VALUES (?, '-', '-', 0, 0, 'uebersprungen', 'Mail nicht lesbar', ?)`,
        args: [id, Date.now()],
      });
      continue;
    }
    await d.execute({
      sql: `INSERT OR IGNORE INTO bewertung_einladungen (anfrage_id, name, email, besuch, gaeste, senden_ab, status, at)
            VALUES (?, ?, ?, ?, ?, ?, 'geplant', ?)`,
      args: [id, res.name, res.email, res.besuch, res.gaeste, sendezeit(res.besuch), Date.now()],
    });
    neu++;
  }
  return neu;
}

const zu = (r: Record<string, unknown>): Einladung => ({
  anfrageId: String(r.anfrage_id),
  name: String(r.name),
  email: String(r.email),
  besuch: Number(r.besuch),
  gaeste: r.gaeste == null ? null : Number(r.gaeste),
  sendenAb: Number(r.senden_ab),
  status: (String(r.status) in EINLADUNG_STATUS ? String(r.status) : "fehler") as EinladungStatus,
  grund: r.grund ? String(r.grund) : null,
  gesendetAm: r.gesendet_am == null ? null : Number(r.gesendet_am),
});

export async function listEinladungen(limit = 150): Promise<Einladung[]> {
  const r = await (await db()).execute({
    sql: "SELECT * FROM bewertung_einladungen WHERE email <> '-' ORDER BY besuch DESC LIMIT ?",
    args: [limit],
  });
  return r.rows.map((x) => zu(x as unknown as Record<string, unknown>));
}

export async function ueberspringen(anfrageId: string, grund = "Im Admin übersprungen") {
  await (await db()).execute({
    sql: "UPDATE bewertung_einladungen SET status='uebersprungen', grund=? WHERE anfrage_id=? AND status='geplant'",
    args: [grund, anfrageId],
  });
}

export async function wiederPlanen(anfrageId: string) {
  await (await db()).execute({
    sql: "UPDATE bewertung_einladungen SET status='geplant', grund=NULL WHERE anfrage_id=? AND status='uebersprungen' AND email <> '-'",
    args: [anfrageId],
  });
}

/* -------------------------------- Abmelden ------------------------------- */

function secret(): string {
  return (process.env.NEWSLETTER_SECRET ?? "").trim();
}
const sig = (email: string) => createHmac("sha256", secret()).update(`bewertung-ab:${email}`).digest("base64url");

export function abmeldeToken(email: string): string {
  return `${Buffer.from(email.toLowerCase()).toString("base64url")}.${sig(email.toLowerCase())}`;
}

export function pruefeAbmeldeToken(t: string): string | null {
  if (!secret()) return null;
  const [b, s] = t.split(".");
  if (!b || !s) return null;
  const email = Buffer.from(b, "base64url").toString();
  const a = Buffer.from(s);
  const e = Buffer.from(sig(email));
  return a.length === e.length && timingSafeEqual(a, e) ? email : null;
}

export async function abmelden(email: string) {
  await addSuppressions([{ email, reason: "Bewertungs-Mail abgemeldet" }]);
  await (await db()).execute({
    sql: "UPDATE bewertung_einladungen SET status='uebersprungen', grund='Abgemeldet' WHERE email=? AND status='geplant'",
    args: [email.toLowerCase()],
  });
}

/* --------------------------------- Mail ---------------------------------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function einladungMail(name: string, email: string) {
  const vorname = name.split(/\s+/)[0] || "";
  const basis = SITE.url.replace(/\/$/, "");
  const link = `${basis}/bewerten?q=mail`;
  const ab = `${basis}/api/bewertung/abmelden?t=${abmeldeToken(email)}`;
  const betreff = "Danke für deinen Besuch bei Wald & Wiese";
  const text = [
    `Hallo ${vorname},`,
    "",
    "schön, dass du bei uns warst! Wir hoffen, es hat dir geschmeckt.",
    "",
    "Wenn du magst, erzähl anderen davon: Eine kurze Google-Bewertung dauert eine Minute und hilft uns als kleinem Familienbetrieb wirklich sehr.",
    "",
    `Jetzt bewerten: ${link}`,
    "",
    "Und falls etwas nicht gepasst hat, antworte einfach auf diese Mail. Das lesen wir selbst.",
    "",
    "Herzliche Grüße",
    "dein Team von Wald & Wiese",
    `${CONTACT.street} · ${CONTACT.postalCode} ${CONTACT.city}`,
    "",
    `Du möchtest solche Mails nicht mehr bekommen? Hier abmelden: ${ab}`,
  ].join("\n");
  const p = (s: string) => `<p style="margin:0 0 16px">${s}</p>`;
  const html = `<div style="font-family:system-ui,-apple-system,sans-serif;color:#1a1a1a;line-height:1.6;max-width:520px;font-size:15px">
${p(`Hallo ${esc(vorname)},`)}
${p("schön, dass du bei uns warst! Wir hoffen, es hat dir geschmeckt.")}
${p("Wenn du magst, erzähl anderen davon: Eine kurze Google-Bewertung dauert eine Minute und hilft uns als kleinem Familienbetrieb wirklich sehr.")}
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#022914;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;display:inline-block">Jetzt auf Google bewerten</a></p>
${p("Und falls etwas nicht gepasst hat, antworte einfach auf diese Mail. Das lesen wir selbst.")}
${p(`Herzliche Grüße<br>dein Team von Wald &amp; Wiese<br><span style="color:#666;font-size:13px">${esc(CONTACT.street)} · ${esc(CONTACT.postalCode)} ${esc(CONTACT.city)}</span>`)}
<p style="margin:32px 0 0;color:#888;font-size:12px">Du möchtest solche Mails nicht mehr bekommen? <a href="${esc(ab)}" style="color:#888">Hier abmelden</a>.</p>
</div>`;
  return { betreff, text, html, ab };
}

/** Fällige Einladungen senden. Höchstens `max` pro Lauf. */
export async function faelligeSenden(max = 20): Promise<{ gesendet: number; uebersprungen: number; fehler: string | null }> {
  if ((await aktivSeit()) == null) return { gesendet: 0, uebersprungen: 0, fehler: null };
  const zugang = mailBereit();
  if (!zugang) return { gesendet: 0, uebersprungen: 0, fehler: "Mailversand nicht eingerichtet" };
  // Ohne Signatur-Schlüssel funktioniert der Abmeldelink nicht: dann gar nicht senden.
  if (!secret()) return { gesendet: 0, uebersprungen: 0, fehler: "NEWSLETTER_SECRET fehlt (Abmeldelink)" };
  const d = await db();
  const jetzt = Date.now();
  // Laut Datenschutzerklärung: Einladungsdaten nach 12 Monaten löschen.
  await d.execute({ sql: 'DELETE FROM bewertung_einladungen WHERE at < ?', args: [jetzt - 365 * TAG] });
  const r = await d.execute({
    sql: "SELECT * FROM bewertung_einladungen WHERE status='geplant' AND senden_ab <= ? ORDER BY senden_ab LIMIT ?",
    args: [jetzt, max],
  });
  const gesperrt = await getSuppressedEmails();
  const resend = new Resend(zugang.apiKey);
  let gesendet = 0;
  let ueber = 0;
  let fehler: string | null = null;
  for (const row of r.rows) {
    const e = zu(row as unknown as Record<string, unknown>);
    const skip = async (grund: string) => {
      await ueberspringen(e.anfrageId, grund);
      ueber++;
    };
    if (jetzt - e.besuch > 3 * TAG) { await skip("Besuch zu lange her"); continue; }
    if (gesperrt.has(e.email)) { await skip("Adresse gesperrt/abgemeldet"); continue; }
    const vorher = await d.execute({
      sql: "SELECT 1 FROM bewertung_einladungen WHERE email=? AND status='gesendet' AND gesendet_am > ? LIMIT 1",
      args: [e.email, jetzt - ABSTAND_TAGE * TAG],
    });
    if (vorher.rows.length) { await skip(`Schon in den letzten ${ABSTAND_TAGE} Tagen eingeladen`); continue; }

    const m = einladungMail(e.name, e.email);
    try {
      const { error } = await resend.emails.send({
        from: zugang.from,
        to: e.email,
        replyTo: CONTACT.email,
        subject: m.betreff,
        text: m.text,
        html: m.html,
        headers: { "List-Unsubscribe": `<${m.ab}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        tags: [{ name: "mail_type", value: "bewertung" }],
      });
      if (error) throw new Error(error.message);
      await d.execute({
        sql: "UPDATE bewertung_einladungen SET status='gesendet', gesendet_am=? WHERE anfrage_id=?",
        args: [Date.now(), e.anfrageId],
      });
      gesendet++;
    } catch (err) {
      fehler = err instanceof Error ? err.message : String(err);
      await d.execute({
        sql: "UPDATE bewertung_einladungen SET status='fehler', grund=? WHERE anfrage_id=?",
        args: [fehler.slice(0, 300), e.anfrageId],
      });
    }
  }
  return { gesendet, uebersprungen: ueber, fehler };
}
