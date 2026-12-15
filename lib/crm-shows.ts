/**
 * Eigene Events (Krimi-Dinner, Magic Dinner, Italienischer Abend …).
 *
 * Jedes eigene Event ist intern eine Feier mit Anlass "eigenes_event" —
 * dadurch funktionieren Ablauf, Menü-Rechner, Bestellung, Laufzettel,
 * Kalender und Küchenplan ohne Extra-Arbeit. Dazu kommen hier:
 * Plätze & Verkäufe (von Hand eingetragen, Tickets laufen extern z. B. über
 * okticket), Künstler mit Vertrag/Gage und ein Marketing-Plan.
 *
 * NUR server-seitig importieren.
 */

import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { createFeier, ensureCrmSchema, getFeier, heute, log, setStatus } from "@/lib/crm";
import type { Feier } from "@/lib/crm-typen";

export const FORMATE = {
  krimi: "Krimi-Dinner",
  magic: "Magic Dinner",
  italienisch: "Italienischer Abend",
  sonstiges: "Sonstiges",
} as const;
export type Format = keyof typeof FORMATE;

export const VERKAUF_KANAELE = ["okticket", "Vor Ort", "Telefon", "Gutschein", "Freikarte", "Sonstiges"] as const;

export const VERTRAG = { offen: "Vertrag offen", gesendet: "Vertrag gesendet", unterschrieben: "Unterschrieben" } as const;
export type VertragStand = keyof typeof VERTRAG;

export const MARKETING_KANAELE = [
  "Instagram",
  "Facebook",
  "Newsletter",
  "Google-Anzeige",
  "Meta-Anzeige",
  "Website",
  "Plakat / Flyer",
  "Presse",
  "Radio",
  "Sonstiges",
] as const;

/** Vorschlag für einen leeren Marketing-Plan — Termine tragt ihr selbst ein. */
const STANDARD_PLAN: [string, string][] = [
  ["Website", "Event-Seite mit Ticket-Link online"],
  ["Plakat / Flyer", "Plakat und Tischaufsteller"],
  ["Instagram", "Ankündigungs-Post"],
  ["Instagram", "Reel"],
  ["Instagram", "Storys mit Ticket-Link"],
  ["Newsletter", "Newsletter an alle Empfänger"],
  ["Google-Anzeige", "Suchanzeige"],
  ["Meta-Anzeige", "Anzeige Instagram/Facebook"],
  ["Instagram", "Letzte Plätze – Erinnerung"],
];

let _schema: Promise<void> | null = null;
async function db() {
  await ensureCrmSchema();
  if (!_schema)
    _schema = getDb()
      .batch(
        [
          `CREATE TABLE IF NOT EXISTS crm_show (
            event_id TEXT PRIMARY KEY,
            format TEXT NOT NULL DEFAULT 'sonstiges',
            plaetze INTEGER,
            preis_cents INTEGER,
            ticket_url TEXT,
            website_slug TEXT
          )`,
          `CREATE TABLE IF NOT EXISTS crm_show_verkauf (
            id TEXT PRIMARY KEY,
            event_id TEXT NOT NULL,
            datum TEXT NOT NULL,
            anzahl INTEGER NOT NULL,
            betrag_cents INTEGER,
            kanal TEXT,
            notiz TEXT,
            wer TEXT,
            at INTEGER NOT NULL
          )`,
          `CREATE INDEX IF NOT EXISTS crm_show_verkauf_e ON crm_show_verkauf(event_id)`,
          `CREATE TABLE IF NOT EXISTS crm_show_kuenstler (
            id TEXT PRIMARY KEY,
            event_id TEXT NOT NULL,
            name TEXT NOT NULL,
            rolle TEXT,
            telefon TEXT,
            email TEXT,
            gage_cents INTEGER,
            vertrag TEXT NOT NULL DEFAULT 'offen',
            technik TEXT,
            notiz TEXT,
            at INTEGER NOT NULL
          )`,
          `CREATE INDEX IF NOT EXISTS crm_show_kuenstler_e ON crm_show_kuenstler(event_id)`,
          `CREATE TABLE IF NOT EXISTS crm_show_marketing (
            id TEXT PRIMARY KEY,
            event_id TEXT NOT NULL,
            kanal TEXT NOT NULL,
            titel TEXT NOT NULL,
            datum TEXT,
            budget_cents INTEGER,
            erledigt INTEGER NOT NULL DEFAULT 0,
            at INTEGER NOT NULL
          )`,
          `CREATE INDEX IF NOT EXISTS crm_show_marketing_e ON crm_show_marketing(event_id)`,
        ],
        "write",
      )
      .then(() => undefined);
  await _schema;
  return getDb();
}

type Z = Record<string, unknown>;
const n = (v: unknown) => (v == null ? null : Number(v));
const t = (v: unknown) => (v == null ? null : String(v));

export type ShowDaten = {
  eventId: string;
  format: Format;
  plaetze: number | null;
  preisCents: number | null;
  ticketUrl: string | null;
  websiteSlug: string | null;
};
export type Verkauf = { id: string; datum: string; anzahl: number; betragCents: number | null; kanal: string | null; notiz: string | null; wer: string | null };
export type Kuenstler = {
  id: string;
  name: string;
  rolle: string | null;
  telefon: string | null;
  email: string | null;
  gageCents: number | null;
  vertrag: VertragStand;
  technik: string | null;
  notiz: string | null;
};
export type MarketingPunkt = { id: string; kanal: string; titel: string; datum: string | null; budgetCents: number | null; erledigt: boolean };

export type ShowUebersicht = {
  feier: Feier;
  show: ShowDaten;
  verkauft: number;
  umsatzCents: number;
  kuenstler: number;
  vertraegeOffen: number;
  gagenCents: number;
  marketingGesamt: number;
  marketingErledigt: number;
  budgetCents: number;
  naechsterPunkt: MarketingPunkt | null;
};

const zuShow = (r: Z, eventId: string): ShowDaten => ({
  eventId,
  format: (r.format && String(r.format) in FORMATE ? String(r.format) : "sonstiges") as Format,
  plaetze: n(r.plaetze),
  preisCents: n(r.preis_cents),
  ticketUrl: t(r.ticket_url),
  websiteSlug: t(r.website_slug),
});
const zuMarketing = (r: Z): MarketingPunkt => ({
  id: String(r.id),
  kanal: String(r.kanal),
  titel: String(r.titel),
  datum: t(r.datum),
  budgetCents: n(r.budget_cents),
  erledigt: Number(r.erledigt) === 1,
});

export async function getShow(eventId: string): Promise<ShowDaten> {
  const d = await db();
  const r = await d.execute({ sql: "SELECT * FROM crm_show WHERE event_id=?", args: [eventId] });
  return zuShow((r.rows[0] as unknown as Z) ?? {}, eventId);
}

export async function listVerkaeufe(eventId: string): Promise<Verkauf[]> {
  const d = await db();
  const r = await d.execute({ sql: "SELECT * FROM crm_show_verkauf WHERE event_id=? ORDER BY datum DESC, at DESC", args: [eventId] });
  return r.rows.map((x) => {
    const z = x as unknown as Z;
    return { id: String(z.id), datum: String(z.datum), anzahl: Number(z.anzahl), betragCents: n(z.betrag_cents), kanal: t(z.kanal), notiz: t(z.notiz), wer: t(z.wer) };
  });
}

export async function listKuenstler(eventId: string): Promise<Kuenstler[]> {
  const d = await db();
  const r = await d.execute({ sql: "SELECT * FROM crm_show_kuenstler WHERE event_id=? ORDER BY at", args: [eventId] });
  return r.rows.map((x) => {
    const z = x as unknown as Z;
    return {
      id: String(z.id),
      name: String(z.name),
      rolle: t(z.rolle),
      telefon: t(z.telefon),
      email: t(z.email),
      gageCents: n(z.gage_cents),
      vertrag: (String(z.vertrag) in VERTRAG ? String(z.vertrag) : "offen") as VertragStand,
      technik: t(z.technik),
      notiz: t(z.notiz),
    };
  });
}

export async function listMarketing(eventId: string): Promise<MarketingPunkt[]> {
  const d = await db();
  const r = await d.execute({
    sql: "SELECT * FROM crm_show_marketing WHERE event_id=? ORDER BY erledigt, datum IS NULL, datum, at",
    args: [eventId],
  });
  return r.rows.map((x) => zuMarketing(x as unknown as Z));
}

/** Alle eigenen Events mit Kennzahlen für die Übersicht. */
export async function listShows(feiern: Feier[]): Promise<ShowUebersicht[]> {
  const eigene = feiern.filter((f) => f.anlass === "eigenes_event");
  if (!eigene.length) return [];
  const d = await db();
  const [shows, verk, kue, mar] = await Promise.all([
    d.execute("SELECT * FROM crm_show"),
    d.execute("SELECT event_id, SUM(anzahl) AS n, SUM(COALESCE(betrag_cents,0)) AS c FROM crm_show_verkauf GROUP BY event_id"),
    d.execute(
      "SELECT event_id, COUNT(*) AS n, SUM(CASE WHEN vertrag!='unterschrieben' THEN 1 ELSE 0 END) AS offen, SUM(COALESCE(gage_cents,0)) AS g FROM crm_show_kuenstler GROUP BY event_id",
    ),
    d.execute("SELECT * FROM crm_show_marketing ORDER BY erledigt, datum IS NULL, datum, at"),
  ]);
  const by = <T,>(rows: unknown[], f: (z: Z) => T) => new Map(rows.map((x) => [String((x as Z).event_id), f(x as Z)]));
  const showMap = by(shows.rows, (z) => z);
  const verkMap = by(verk.rows, (z) => ({ n: Number(z.n) || 0, c: Number(z.c) || 0 }));
  const kueMap = by(kue.rows, (z) => ({ n: Number(z.n) || 0, offen: Number(z.offen) || 0, g: Number(z.g) || 0 }));
  const marMap = new Map<string, MarketingPunkt[]>();
  for (const x of mar.rows) {
    const z = x as unknown as Z;
    const k = String(z.event_id);
    marMap.set(k, [...(marMap.get(k) ?? []), zuMarketing(z)]);
  }
  return eigene.map((f) => {
    const m = marMap.get(f.id) ?? [];
    return {
      feier: f,
      show: zuShow(showMap.get(f.id) ?? {}, f.id),
      verkauft: verkMap.get(f.id)?.n ?? 0,
      umsatzCents: verkMap.get(f.id)?.c ?? 0,
      kuenstler: kueMap.get(f.id)?.n ?? 0,
      vertraegeOffen: kueMap.get(f.id)?.offen ?? 0,
      gagenCents: kueMap.get(f.id)?.g ?? 0,
      marketingGesamt: m.length,
      marketingErledigt: m.filter((x) => x.erledigt).length,
      budgetCents: m.reduce((a, x) => a + (x.budgetCents ?? 0), 0),
      naechsterPunkt: m.find((x) => !x.erledigt) ?? null,
    };
  });
}

/* ------------------------------ Schreiben ------------------------------ */

export async function createShow(
  e: { titel: string; format: Format; datum: string | null; zeitEinlass: string | null; zeitBeginn: string | null; plaetze: number | null; preisCents: number | null; ticketUrl: string | null; websiteSlug?: string | null },
  wer: string,
): Promise<string> {
  const id = await createFeier(
    {
      titel: e.titel,
      anlass: "eigenes_event",
      datum: e.datum,
      zeitEinlass: e.zeitEinlass,
      zeitBeginn: e.zeitBeginn,
      zeitEssen: null,
      zeitEnde: null,
      personen: 0,
      kinder: null,
      raum: null,
      kontaktId: null,
      zustaendig: null,
      menueNotiz: null,
      allergien: null,
      notiz: null,
      quelle: "Eigenes Event",
      fristPersonen: null,
      schicht: null,
    },
    wer,
  );
  // Eigene Events stehen fest — keine Angebotsphase.
  await setStatus(id, "bestaetigt", wer);
  await saveShow(id, { format: e.format, plaetze: e.plaetze, preisCents: e.preisCents, ticketUrl: e.ticketUrl, websiteSlug: e.websiteSlug ?? null });
  return id;
}

export async function saveShow(eventId: string, s: Omit<ShowDaten, "eventId">) {
  const d = await db();
  await d.execute({
    sql: `INSERT INTO crm_show (event_id,format,plaetze,preis_cents,ticket_url,website_slug) VALUES (?,?,?,?,?,?)
          ON CONFLICT(event_id) DO UPDATE SET format=excluded.format, plaetze=excluded.plaetze, preis_cents=excluded.preis_cents,
          ticket_url=excluded.ticket_url, website_slug=COALESCE(excluded.website_slug, crm_show.website_slug)`,
    args: [eventId, s.format, s.plaetze, s.preisCents, s.ticketUrl, s.websiteSlug],
  });
}

/** Verkaufte Plätze = Personen der Feier (für Küchenplan und Laufzettel). */
async function personenAbgleichen(eventId: string) {
  const d = await db();
  const r = await d.execute({ sql: "SELECT COALESCE(SUM(anzahl),0) AS n FROM crm_show_verkauf WHERE event_id=?", args: [eventId] });
  await d.execute({ sql: "UPDATE crm_events SET personen=?, updated_at=? WHERE id=?", args: [Number(r.rows[0]?.n ?? 0), Date.now(), eventId] });
}

export async function addVerkauf(eventId: string, v: { datum: string | null; anzahl: number; betragCents: number | null; kanal: string | null; notiz: string | null }, wer: string) {
  const d = await db();
  await d.execute({
    sql: "INSERT INTO crm_show_verkauf (id,event_id,datum,anzahl,betrag_cents,kanal,notiz,wer,at) VALUES (?,?,?,?,?,?,?,?,?)",
    args: [randomUUID(), eventId, v.datum ?? heute(), v.anzahl, v.betragCents, v.kanal, v.notiz, wer, Date.now()],
  });
  await personenAbgleichen(eventId);
  await log(eventId, wer, `${v.anzahl} Platz/Plätze verkauft${v.kanal ? ` (${v.kanal})` : ""}`);
}

export async function deleteVerkauf(eventId: string, id: string, wer: string) {
  const d = await db();
  await d.execute({ sql: "DELETE FROM crm_show_verkauf WHERE id=? AND event_id=?", args: [id, eventId] });
  await personenAbgleichen(eventId);
  await log(eventId, wer, "Verkauf entfernt");
}

export async function addKuenstler(eventId: string, k: Omit<Kuenstler, "id" | "vertrag">, wer: string) {
  const d = await db();
  await d.execute({
    sql: "INSERT INTO crm_show_kuenstler (id,event_id,name,rolle,telefon,email,gage_cents,vertrag,technik,notiz,at) VALUES (?,?,?,?,?,?,?,'offen',?,?,?)",
    args: [randomUUID(), eventId, k.name, k.rolle, k.telefon, k.email, k.gageCents, k.technik, k.notiz, Date.now()],
  });
  await log(eventId, wer, `Künstler eingetragen: ${k.name}`);
}

export async function setVertrag(eventId: string, id: string, v: VertragStand, wer: string) {
  const d = await db();
  const r = await d.execute({ sql: "SELECT name FROM crm_show_kuenstler WHERE id=? AND event_id=?", args: [id, eventId] });
  if (!r.rows[0]) return;
  await d.execute({ sql: "UPDATE crm_show_kuenstler SET vertrag=? WHERE id=?", args: [v, id] });
  await log(eventId, wer, `${String(r.rows[0].name)}: ${VERTRAG[v]}`);
}

export async function deleteKuenstler(eventId: string, id: string, wer: string) {
  const d = await db();
  await d.execute({ sql: "DELETE FROM crm_show_kuenstler WHERE id=? AND event_id=?", args: [id, eventId] });
  await log(eventId, wer, "Künstler entfernt");
}

export async function addMarketing(eventId: string, m: { kanal: string; titel: string; datum: string | null; budgetCents: number | null }) {
  const d = await db();
  await d.execute({
    sql: "INSERT INTO crm_show_marketing (id,event_id,kanal,titel,datum,budget_cents,erledigt,at) VALUES (?,?,?,?,?,?,0,?)",
    args: [randomUUID(), eventId, m.kanal, m.titel, m.datum, m.budgetCents, Date.now()],
  });
}

export async function standardPlan(eventId: string) {
  const d = await db();
  const r = await d.execute({ sql: "SELECT COUNT(*) AS n FROM crm_show_marketing WHERE event_id=?", args: [eventId] });
  if (Number(r.rows[0]?.n) > 0) return;
  const jetzt = Date.now();
  await d.batch(
    STANDARD_PLAN.map(([kanal, titel], i) => ({
      sql: "INSERT INTO crm_show_marketing (id,event_id,kanal,titel,datum,budget_cents,erledigt,at) VALUES (?,?,?,?,NULL,NULL,0,?)",
      args: [randomUUID(), eventId, kanal, titel, jetzt + i],
    })),
    "write",
  );
}

export async function toggleMarketing(eventId: string, id: string) {
  const d = await db();
  await d.execute({ sql: "UPDATE crm_show_marketing SET erledigt=1-erledigt WHERE id=? AND event_id=?", args: [id, eventId] });
}

export async function deleteMarketing(eventId: string, id: string) {
  const d = await db();
  await d.execute({ sql: "DELETE FROM crm_show_marketing WHERE id=? AND event_id=?", args: [id, eventId] });
}

export async function istShow(eventId: string): Promise<boolean> {
  const f = await getFeier(eventId);
  return f?.anlass === "eigenes_event";
}
