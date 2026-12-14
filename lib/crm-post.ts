/**
 * Dateien an einer Feier und Mails aus der Akte (Versand ueber Resend).
 * Dateien liegen als Base64 in der Datenbank — gedacht fuer Rechnungen,
 * Angebote und Menuekarten als PDF, nicht fuer grosse Bildersammlungen.
 */
import { randomUUID } from "node:crypto";
import { Resend } from "resend";
import { getDb } from "@/lib/db";
import { CONTACT } from "@/lib/site";
import { ensureCrmSchema, log } from "@/lib/crm";

export const DATEI_MAX_BYTES = 3 * 1024 * 1024;
const ERLAUBT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Datei = { id: string; name: string; mime: string; groesse: number; wer: string; at: number };
export type Mail = {
  id: string;
  an: string;
  betreff: string;
  text: string;
  anhaenge: string[];
  wer: string;
  at: number;
};

async function db() {
  await ensureCrmSchema();
  return getDb();
}

export async function listDateien(eventId: string): Promise<Datei[]> {
  const r = await (await db()).execute({
    sql: "SELECT id,name,mime,groesse,wer,created_at FROM crm_dateien WHERE event_id=? ORDER BY created_at DESC",
    args: [eventId],
  });
  return r.rows.map((x) => ({
    id: String(x.id),
    name: String(x.name),
    mime: String(x.mime),
    groesse: Number(x.groesse),
    wer: String(x.wer),
    at: Number(x.created_at),
  }));
}

export async function addDatei(eventId: string, file: File, wer: string): Promise<string | null> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = ERLAUBT[ext];
  if (!mime) return "Erlaubt sind PDF, JPG, PNG, DOCX und XLSX.";
  if (file.size === 0) return "Die Datei ist leer.";
  if (file.size > DATEI_MAX_BYTES) return "Die Datei ist größer als 3 MB.";
  const name = file.name.replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 160);
  const daten = Buffer.from(await file.arrayBuffer()).toString("base64");
  await (await db()).execute({
    sql: "INSERT INTO crm_dateien (id,event_id,name,mime,groesse,daten,wer,created_at) VALUES (?,?,?,?,?,?,?,?)",
    args: [randomUUID(), eventId, name, mime, file.size, daten, wer, Date.now()],
  });
  await log(eventId, wer, `Datei „${name}“ abgelegt`);
  return null;
}

export async function getDatei(eventId: string, id: string) {
  const r = await (await db()).execute({
    sql: "SELECT name,mime,daten FROM crm_dateien WHERE id=? AND event_id=?",
    args: [id, eventId],
  });
  const x = r.rows[0];
  return x ? { name: String(x.name), mime: String(x.mime), daten: String(x.daten) } : null;
}

export async function deleteDatei(eventId: string, id: string, wer: string) {
  const d = await getDatei(eventId, id);
  if (!d) return;
  await (await db()).execute({ sql: "DELETE FROM crm_dateien WHERE id=? AND event_id=?", args: [id, eventId] });
  await log(eventId, wer, `Datei „${d.name}“ entfernt`);
}

export async function listMails(eventId: string): Promise<Mail[]> {
  const r = await (await db()).execute({
    sql: "SELECT * FROM crm_mails WHERE event_id=? ORDER BY at DESC",
    args: [eventId],
  });
  return r.rows.map((x) => ({
    id: String(x.id),
    an: String(x.an),
    betreff: String(x.betreff),
    text: String(x.text),
    anhaenge: x.anhaenge ? (JSON.parse(String(x.anhaenge)) as string[]) : [],
    wer: String(x.wer),
    at: Number(x.at),
  }));
}

/** Absender: info@ auf der bei Resend bestaetigten Domain. `null` = nicht eingerichtet. */
export function mailBereit(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const roh = (process.env.CONTACT_FROM_EMAIL ?? "").trim();
  const adresse = roh.match(/<([^>]+)>/)?.[1] ?? (EMAIL_RE.test(roh) ? roh : "");
  if (!apiKey || !adresse) return null;
  const domain = adresse.split("@")[1];
  const von = CONTACT.email.endsWith(`@${domain}`) ? CONTACT.email : adresse;
  return { apiKey, from: `Wald & Wiese <${von}>` };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function sendeMail(
  eventId: string,
  e: { an: string; betreff: string; text: string; dateiIds: string[] },
  wer: string,
): Promise<string | null> {
  const an = e.an.trim().toLowerCase();
  if (!EMAIL_RE.test(an)) return "Bitte eine gültige Empfänger-Adresse eintragen.";
  if (e.betreff.trim().length < 3) return "Der Betreff fehlt.";
  if (e.text.trim().length < 10) return "Der Text fehlt.";
  const zugang = mailBereit();
  if (!zugang) return "Der Mailversand ist nicht eingerichtet (RESEND_API_KEY, CONTACT_FROM_EMAIL).";

  const anhaenge: { filename: string; content: string }[] = [];
  for (const id of e.dateiIds) {
    const d = await getDatei(eventId, id);
    if (!d) return "Ein Anhang wurde nicht gefunden. Bitte Seite neu laden.";
    anhaenge.push({ filename: d.name, content: d.daten });
  }

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#12201a">${esc(e.text.trim())
    .split(/\n{2,}/)
    .map((a) => `<p style="margin:0 0 14px">${a.replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`;

  try {
    const { data, error } = await new Resend(zugang.apiKey).emails.send({
      from: zugang.from,
      to: [an],
      // Kopie ins eigene Postfach, damit die Mail auch dort im Verlauf steht.
      bcc: [CONTACT.email],
      replyTo: CONTACT.email,
      subject: e.betreff.trim(),
      html,
      text: e.text.trim(),
      ...(anhaenge.length ? { attachments: anhaenge } : {}),
      tags: [{ name: "mail_type", value: "crm" }],
    });
    if (error || !data) return `Resend hat die Mail abgelehnt: ${error?.message ?? "unbekannter Fehler"}`;
    await (await db()).execute({
      sql: "INSERT INTO crm_mails (id,event_id,an,betreff,text,anhaenge,resend_id,wer,at) VALUES (?,?,?,?,?,?,?,?,?)",
      args: [
        randomUUID(), eventId, an, e.betreff.trim(), e.text.trim(),
        JSON.stringify(anhaenge.map((a) => a.filename)), data.id, wer, Date.now(),
      ],
    });
    await log(eventId, wer, `Mail an ${an}: „${e.betreff.trim()}“${anhaenge.length ? ` (${anhaenge.length} Anhang)` : ""}`);
    return null;
  } catch (err) {
    return `Versand fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`;
  }
}
