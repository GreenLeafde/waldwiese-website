/**
 * CRM / Leitstand: Feiern (Events), Kontakte, Extras-Katalog, Termine,
 * Aufgaben und das Aenderungsprotokoll.
 *
 * Die Tabellen heissen crm_*, weil "events" schon die Website-Auswertung ist.
 * Geldbetraege liegen in Cent, Daten als "JJJJ-MM-TT", Uhrzeiten als "HH:MM".
 *
 * NUR server-seitig importieren.
 */

import { randomUUID } from "node:crypto";
import { SCHICHTEN, type Schicht } from "@/lib/konditionen";
import { ensureSchema, getDb } from "./db";
import {
  ANLAESSE,
  STATUS,
  type Ablaufpunkt,
  type Anlass,
  type Aufgabe,
  type Extra,
  type Feier,
  type Kontakt,
  type LogEintrag,
  type Position,
  type PositionArt,
  type Status,
  type Termin,
  type TerminArt,
} from "./crm-typen";

export * from "./crm-typen";

type Wert = string | number | null;
type Zeile = Record<string, unknown>;

let _schema: Promise<void> | null = null;

export async function ensureCrmSchema(): Promise<void> {
  if (_schema) return _schema;
  _schema = (async () => {
    await ensureSchema();
    const db = getDb();
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS crm_users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          rolle TEXT NOT NULL DEFAULT 'team',
          pw_hash TEXT NOT NULL,
          aktiv INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_kontakte (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          firma TEXT,
          email TEXT,
          telefon TEXT,
          adresse TEXT,
          notiz TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_events (
          id TEXT PRIMARY KEY,
          titel TEXT NOT NULL,
          anlass TEXT NOT NULL DEFAULT 'sonstiges',
          status TEXT NOT NULL DEFAULT 'neu',
          datum TEXT,
          zeit_einlass TEXT,
          zeit_beginn TEXT,
          zeit_essen TEXT,
          zeit_ende TEXT,
          personen INTEGER,
          kinder INTEGER,
          raum TEXT,
          kontakt_id TEXT,
          zustaendig TEXT,
          menue_notiz TEXT,
          allergien TEXT,
          notiz TEXT,
          quelle TEXT,
          frist_personen TEXT,
          anzahlung_cents INTEGER,
          anzahlung_bezahlt_am TEXT,
          rechnung_nr TEXT,
          rechnung_datum TEXT,
          zahlungshinweis TEXT,
          verloren_grund TEXT,
          status_seit INTEGER NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )`,
        `CREATE INDEX IF NOT EXISTS crm_events_datum ON crm_events(datum)`,
        `CREATE TABLE IF NOT EXISTS crm_ablauf (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          zeit TEXT NOT NULL,
          titel TEXT NOT NULL,
          notiz TEXT
        )`,
        `CREATE TABLE IF NOT EXISTS crm_positionen (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          art TEXT NOT NULL,
          bezeichnung TEXT NOT NULL,
          menge REAL NOT NULL DEFAULT 1,
          einheit TEXT,
          preis_cents INTEGER,
          ust INTEGER NOT NULL DEFAULT 19,
          notiz TEXT,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_extras (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          art TEXT NOT NULL DEFAULT 'extra',
          einheit TEXT,
          preis_cents INTEGER,
          ust INTEGER NOT NULL DEFAULT 19,
          aktiv INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_termine (
          id TEXT PRIMARY KEY,
          event_id TEXT,
          art TEXT NOT NULL DEFAULT 'besprechung',
          titel TEXT NOT NULL,
          datum TEXT NOT NULL,
          zeit TEXT,
          ort TEXT,
          notiz TEXT,
          erledigt INTEGER NOT NULL DEFAULT 0
        )`,
        `CREATE TABLE IF NOT EXISTS crm_aufgaben (
          id TEXT PRIMARY KEY,
          event_id TEXT,
          titel TEXT NOT NULL,
          zustaendig TEXT,
          faellig TEXT,
          erledigt_am INTEGER,
          erledigt_von TEXT,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_log (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          at INTEGER NOT NULL,
          wer TEXT NOT NULL,
          text TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_dateien (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          name TEXT NOT NULL,
          mime TEXT NOT NULL,
          groesse INTEGER NOT NULL,
          daten TEXT NOT NULL,
          wer TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS crm_mails (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          an TEXT NOT NULL,
          betreff TEXT NOT NULL,
          text TEXT NOT NULL,
          anhaenge TEXT,
          resend_id TEXT,
          wer TEXT NOT NULL,
          at INTEGER NOT NULL
        )`,
      ],
      "write",
    );
    // Spalten, die nachtraeglich dazugekommen sind.
    for (const sql of [
      "ALTER TABLE crm_events ADD COLUMN schicht TEXT",
      "ALTER TABLE crm_events ADD COLUMN gebucht_am TEXT",
    ]) {
      try {
        await db.execute(sql);
      } catch (e) {
        if (!String(e).includes("duplicate column")) throw e;
      }
    }
  })().catch((e) => {
    _schema = null;
    throw e;
  });
  return _schema;
}

async function q(sql: string, args: Wert[] = []): Promise<Zeile[]> {
  await ensureCrmSchema();
  const r = await getDb().execute({ sql, args });
  return r.rows as unknown as Zeile[];
}

const text = (v: unknown): string | null => {
  const s = v == null ? "" : String(v).trim();
  return s ? s : null;
};
const zahl = (v: unknown): number | null =>
  v == null || v === "" ? null : Number(v);

/* ------------------------------ Datum ----------------------------------- */

/** Heute in Europe/Berlin als JJJJ-MM-TT. */
export function heute(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
    new Date(),
  );
}

export function plusTage(datum: string, tage: number): string {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + tage);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------ Kontakte -------------------------------- */

function zuKontakt(r: Zeile): Kontakt {
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    firma: text(r.firma),
    email: text(r.email),
    telefon: text(r.telefon),
    adresse: text(r.adresse),
    notiz: text(r.notiz),
    events: zahl(r.events) ?? 0,
  };
}

export async function listKontakte(suche = ""): Promise<Kontakt[]> {
  const s = `%${suche.trim().toLowerCase()}%`;
  const rows = await q(
    `SELECT k.*, (SELECT COUNT(*) FROM crm_events e WHERE e.kontakt_id = k.id) AS events
     FROM crm_kontakte k
     WHERE ? = '%%' OR lower(k.name) LIKE ? OR lower(coalesce(k.firma,'')) LIKE ?
        OR lower(coalesce(k.email,'')) LIKE ?
     ORDER BY lower(coalesce(k.firma, k.name)), lower(k.name)`,
    [s, s, s, s],
  );
  return rows.map(zuKontakt);
}

export async function getKontakt(id: string): Promise<Kontakt | null> {
  const rows = await q(
    `SELECT k.*, (SELECT COUNT(*) FROM crm_events e WHERE e.kontakt_id = k.id) AS events
     FROM crm_kontakte k WHERE k.id = ?`,
    [id],
  );
  return rows[0] ? zuKontakt(rows[0]) : null;
}

export type KontaktEingabe = {
  name: string;
  firma: string | null;
  email: string | null;
  telefon: string | null;
  adresse: string | null;
  notiz: string | null;
};

export async function createKontakt(e: KontaktEingabe): Promise<string> {
  const id = randomUUID();
  const now = Date.now();
  await q(
    `INSERT INTO crm_kontakte (id,name,firma,email,telefon,adresse,notiz,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [id, e.name, e.firma, e.email, e.telefon, e.adresse, e.notiz, now, now],
  );
  return id;
}

export async function updateKontakt(id: string, e: KontaktEingabe) {
  await q(
    `UPDATE crm_kontakte SET name=?,firma=?,email=?,telefon=?,adresse=?,notiz=?,updated_at=?
     WHERE id=?`,
    [e.name, e.firma, e.email, e.telefon, e.adresse, e.notiz, Date.now(), id],
  );
}

/* -------------------------------- Feiern -------------------------------- */

function zuFeier(r: Zeile): Feier {
  const anlass = String(r.anlass ?? "sonstiges") as Anlass;
  const status = String(r.status ?? "neu") as Status;
  return {
    id: String(r.id),
    titel: String(r.titel ?? ""),
    anlass: anlass in ANLAESSE ? anlass : "sonstiges",
    status: STATUS.some((s) => s.id === status) ? status : "neu",
    datum: text(r.datum),
    zeitEinlass: text(r.zeit_einlass),
    zeitBeginn: text(r.zeit_beginn),
    zeitEssen: text(r.zeit_essen),
    zeitEnde: text(r.zeit_ende),
    personen: zahl(r.personen),
    kinder: zahl(r.kinder),
    raum: text(r.raum),
    kontaktId: text(r.kontakt_id),
    kontaktName: text(r.kontakt_name),
    kontaktFirma: text(r.kontakt_firma),
    zustaendig: text(r.zustaendig),
    menueNotiz: text(r.menue_notiz),
    allergien: text(r.allergien),
    notiz: text(r.notiz),
    quelle: text(r.quelle),
    fristPersonen: text(r.frist_personen),
    schicht: r.schicht && String(r.schicht) in SCHICHTEN ? (String(r.schicht) as Schicht) : null,
    gebuchtAm: text(r.gebucht_am),
    anzahlungCents: zahl(r.anzahlung_cents),
    anzahlungBezahltAm: text(r.anzahlung_bezahlt_am),
    rechnungNr: text(r.rechnung_nr),
    rechnungDatum: text(r.rechnung_datum),
    zahlungshinweis: text(r.zahlungshinweis),
    verlorenGrund: text(r.verloren_grund),
    statusSeit: zahl(r.status_seit) ?? 0,
    createdAt: zahl(r.created_at) ?? 0,
    positionen: zahl(r.positionen) ?? 0,
    summeCents: zahl(r.summe_cents) ?? 0,
  };
}

const FEIER_SELECT = `
  SELECT e.*, k.name AS kontakt_name, k.firma AS kontakt_firma,
    (SELECT COUNT(*) FROM crm_positionen p WHERE p.event_id = e.id) AS positionen,
    (SELECT COALESCE(SUM(ROUND(p.menge * p.preis_cents)),0) FROM crm_positionen p
       WHERE p.event_id = e.id AND p.preis_cents IS NOT NULL) AS summe_cents
  FROM crm_events e LEFT JOIN crm_kontakte k ON k.id = e.kontakt_id`;

export async function listFeiern(): Promise<Feier[]> {
  const rows = await q(
    `${FEIER_SELECT} ORDER BY e.datum IS NULL, e.datum, e.zeit_beginn`,
  );
  return rows.map(zuFeier);
}

export async function feiernZwischen(von: string, bis: string): Promise<Feier[]> {
  const rows = await q(
    `${FEIER_SELECT} WHERE e.datum >= ? AND e.datum <= ? AND e.status != 'verloren'
     ORDER BY e.datum, e.zeit_beginn`,
    [von, bis],
  );
  return rows.map(zuFeier);
}

export async function feiernVonKontakt(kontaktId: string): Promise<Feier[]> {
  const rows = await q(
    `${FEIER_SELECT} WHERE e.kontakt_id = ? ORDER BY e.datum DESC`,
    [kontaktId],
  );
  return rows.map(zuFeier);
}

export async function getFeier(id: string): Promise<Feier | null> {
  const rows = await q(`${FEIER_SELECT} WHERE e.id = ?`, [id]);
  return rows[0] ? zuFeier(rows[0]) : null;
}

export type FeierEingabe = {
  titel: string;
  anlass: Anlass;
  datum: string | null;
  zeitEinlass: string | null;
  zeitBeginn: string | null;
  zeitEssen: string | null;
  zeitEnde: string | null;
  personen: number | null;
  kinder: number | null;
  raum: string | null;
  kontaktId: string | null;
  zustaendig: string | null;
  menueNotiz: string | null;
  allergien: string | null;
  notiz: string | null;
  quelle: string | null;
  fristPersonen: string | null;
  schicht: Schicht | null;
};

export async function createFeier(e: FeierEingabe, wer: string): Promise<string> {
  const id = randomUUID();
  const now = Date.now();
  await q(
    `INSERT INTO crm_events (id,titel,anlass,status,datum,zeit_einlass,zeit_beginn,zeit_essen,
       zeit_ende,personen,kinder,raum,kontakt_id,zustaendig,menue_notiz,allergien,notiz,quelle,
       frist_personen,schicht,status_seit,created_at,updated_at)
     VALUES (?,?,?,'neu',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id, e.titel, e.anlass, e.datum, e.zeitEinlass, e.zeitBeginn, e.zeitEssen,
      e.zeitEnde, e.personen, e.kinder, e.raum, e.kontaktId, e.zustaendig,
      e.menueNotiz, e.allergien, e.notiz, e.quelle, e.fristPersonen, e.schicht, now, now, now,
    ],
  );
  await log(id, wer, "Feier angelegt");
  return id;
}

const FELD_NAMEN: Record<keyof FeierEingabe, string> = {
  titel: "Titel",
  anlass: "Anlass",
  datum: "Datum",
  zeitEinlass: "Einlass",
  zeitBeginn: "Beginn",
  zeitEssen: "Essen",
  zeitEnde: "Ende",
  personen: "Personen",
  kinder: "Kinder",
  raum: "Raum",
  kontaktId: "Kontakt",
  zustaendig: "Zuständig",
  menueNotiz: "Menü-Hinweise",
  allergien: "Allergien",
  notiz: "Notiz",
  quelle: "Quelle",
  fristPersonen: "Frist Personenzahl",
  schicht: "Schicht",
};

export async function updateFeier(id: string, e: FeierEingabe, wer: string) {
  const alt = await getFeier(id);
  if (!alt) return;
  await q(
    `UPDATE crm_events SET titel=?,anlass=?,datum=?,zeit_einlass=?,zeit_beginn=?,zeit_essen=?,
       zeit_ende=?,personen=?,kinder=?,raum=?,kontakt_id=?,zustaendig=?,menue_notiz=?,
       allergien=?,notiz=?,quelle=?,frist_personen=?,schicht=?,updated_at=? WHERE id=?`,
    [
      e.titel, e.anlass, e.datum, e.zeitEinlass, e.zeitBeginn, e.zeitEssen, e.zeitEnde,
      e.personen, e.kinder, e.raum, e.kontaktId, e.zustaendig, e.menueNotiz,
      e.allergien, e.notiz, e.quelle, e.fristPersonen, e.schicht, Date.now(), id,
    ],
  );
  const geaendert: string[] = [];
  for (const k of Object.keys(FELD_NAMEN) as (keyof FeierEingabe)[]) {
    const vorher = (alt as unknown as Record<string, unknown>)[k] ?? null;
    const jetzt = e[k] ?? null;
    if (String(vorher ?? "") === String(jetzt ?? "")) continue;
    const kurz = k === "notiz" || k === "menueNotiz" || k === "allergien" || k === "kontaktId";
    geaendert.push(
      kurz
        ? FELD_NAMEN[k]
        : `${FELD_NAMEN[k]}: ${vorher ?? "–"} → ${jetzt ?? "–"}`,
    );
  }
  if (geaendert.length) await log(id, wer, `Geändert – ${geaendert.join(" · ")}`);
}

export async function setStatus(
  id: string,
  status: Status,
  wer: string,
  grund: string | null = null,
) {
  const alt = await getFeier(id);
  if (!alt || alt.status === status) return;
  const now = Date.now();
  await q(
    `UPDATE crm_events SET status=?, status_seit=?, verloren_grund=?, updated_at=? WHERE id=?`,
    [status, now, status === "verloren" ? grund : null, now, id],
  );
  // Ab der Bestaetigung laeuft die kostenfreie Stornofrist.
  if ((status === "bestaetigt" || status === "anzahlung") && !alt.gebuchtAm)
    await q("UPDATE crm_events SET gebucht_am=? WHERE id=?", [heute(), id]);
  const name = (s: Status) => STATUS.find((x) => x.id === s)?.label ?? s;
  await log(
    id,
    wer,
    `Status: ${name(alt.status)} → ${name(status)}${grund ? ` (${grund})` : ""}`,
  );
}

export async function setGeld(
  id: string,
  g: {
    anzahlungCents: number | null;
    bezahltAm: string | null;
    rechnungNr: string | null;
    rechnungDatum: string | null;
    zahlungshinweis: string | null;
  },
  wer: string,
) {
  await q(
    `UPDATE crm_events SET anzahlung_cents=?, anzahlung_bezahlt_am=?, rechnung_nr=?,
       rechnung_datum=?, zahlungshinweis=?, updated_at=?
     WHERE id=?`,
    [g.anzahlungCents, g.bezahltAm, g.rechnungNr, g.rechnungDatum, g.zahlungshinweis, Date.now(), id],
  );
  await log(id, wer, "Anzahlung/Rechnung aktualisiert");
}

export async function deleteFeier(id: string) {
  await ensureCrmSchema();
  await getDb().batch(
    [
      { sql: "DELETE FROM crm_ablauf WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_positionen WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_termine WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_aufgaben WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_log WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_dateien WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_mails WHERE event_id=?", args: [id] },
      { sql: "DELETE FROM crm_events WHERE id=?", args: [id] },
    ],
    "write",
  );
}

/* -------------------------------- Ablauf -------------------------------- */

export async function listAblauf(eventId: string): Promise<Ablaufpunkt[]> {
  const rows = await q(
    "SELECT * FROM crm_ablauf WHERE event_id=? ORDER BY zeit, titel",
    [eventId],
  );
  return rows.map((r) => ({
    id: String(r.id),
    zeit: String(r.zeit),
    titel: String(r.titel),
    notiz: text(r.notiz),
  }));
}

export async function addAblauf(
  eventId: string,
  a: { zeit: string; titel: string; notiz: string | null },
  wer: string,
) {
  await q("INSERT INTO crm_ablauf (id,event_id,zeit,titel,notiz) VALUES (?,?,?,?,?)", [
    randomUUID(), eventId, a.zeit, a.titel, a.notiz,
  ]);
  await log(eventId, wer, `Ablauf: ${a.zeit} ${a.titel} hinzugefügt`);
}

export async function deleteAblauf(eventId: string, id: string, wer: string) {
  const rows = await q("SELECT zeit,titel FROM crm_ablauf WHERE id=? AND event_id=?", [id, eventId]);
  if (!rows[0]) return;
  await q("DELETE FROM crm_ablauf WHERE id=?", [id]);
  await log(eventId, wer, `Ablauf: ${rows[0].zeit} ${rows[0].titel} entfernt`);
}

/* ------------------------------ Positionen ------------------------------ */

function zuPosition(r: Zeile): Position {
  return {
    id: String(r.id),
    art: String(r.art) as PositionArt,
    bezeichnung: String(r.bezeichnung),
    menge: Number(r.menge ?? 1),
    einheit: text(r.einheit),
    preisCents: zahl(r.preis_cents),
    ust: Number(r.ust ?? 19),
    notiz: text(r.notiz),
  };
}

export async function listPositionen(eventId: string): Promise<Position[]> {
  const rows = await q(
    "SELECT * FROM crm_positionen WHERE event_id=? ORDER BY created_at",
    [eventId],
  );
  return rows.map(zuPosition);
}

export async function addPosition(
  eventId: string,
  p: Omit<Position, "id">,
  wer: string,
) {
  await q(
    `INSERT INTO crm_positionen (id,event_id,art,bezeichnung,menge,einheit,preis_cents,ust,notiz,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [randomUUID(), eventId, p.art, p.bezeichnung, p.menge, p.einheit, p.preisCents, p.ust, p.notiz, Date.now()],
  );
  await log(eventId, wer, `Bestellung: ${p.menge}× ${p.bezeichnung} hinzugefügt`);
}

export async function deletePosition(eventId: string, id: string, wer: string) {
  const rows = await q("SELECT menge,bezeichnung FROM crm_positionen WHERE id=? AND event_id=?", [id, eventId]);
  if (!rows[0]) return;
  await q("DELETE FROM crm_positionen WHERE id=?", [id]);
  await log(eventId, wer, `Bestellung: ${rows[0].menge}× ${rows[0].bezeichnung} entfernt`);
}

/* -------------------------------- Extras -------------------------------- */

export async function listExtras(nurAktive = false): Promise<Extra[]> {
  const rows = await q(
    `SELECT * FROM crm_extras ${nurAktive ? "WHERE aktiv=1" : ""} ORDER BY art, lower(name)`,
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    art: String(r.art) as PositionArt,
    einheit: text(r.einheit),
    preisCents: zahl(r.preis_cents),
    ust: Number(r.ust ?? 19),
    aktiv: Number(r.aktiv) === 1,
  }));
}

export async function saveExtra(e: Omit<Extra, "id" | "aktiv">, id?: string) {
  if (id) {
    await q("UPDATE crm_extras SET name=?,art=?,einheit=?,preis_cents=?,ust=? WHERE id=?", [
      e.name, e.art, e.einheit, e.preisCents, e.ust, id,
    ]);
  } else {
    await q(
      "INSERT INTO crm_extras (id,name,art,einheit,preis_cents,ust,aktiv,created_at) VALUES (?,?,?,?,?,?,1,?)",
      [randomUUID(), e.name, e.art, e.einheit, e.preisCents, e.ust, Date.now()],
    );
  }
}

export async function setExtraAktiv(id: string, aktiv: boolean) {
  await q("UPDATE crm_extras SET aktiv=? WHERE id=?", [aktiv ? 1 : 0, id]);
}

/* -------------------------------- Termine ------------------------------- */

function zuTermin(r: Zeile): Termin {
  return {
    id: String(r.id),
    eventId: text(r.event_id),
    eventTitel: text(r.event_titel),
    art: String(r.art) as TerminArt,
    titel: String(r.titel),
    datum: String(r.datum),
    zeit: text(r.zeit),
    ort: text(r.ort),
    notiz: text(r.notiz),
    erledigt: Number(r.erledigt) === 1,
  };
}

const TERMIN_SELECT = `SELECT t.*, e.titel AS event_titel FROM crm_termine t
  LEFT JOIN crm_events e ON e.id = t.event_id`;

export async function termineVonFeier(eventId: string): Promise<Termin[]> {
  return (await q(`${TERMIN_SELECT} WHERE t.event_id=? ORDER BY t.datum, t.zeit`, [eventId])).map(zuTermin);
}

export async function termineZwischen(von: string, bis: string): Promise<Termin[]> {
  return (
    await q(`${TERMIN_SELECT} WHERE t.datum >= ? AND t.datum <= ? ORDER BY t.datum, t.zeit`, [von, bis])
  ).map(zuTermin);
}

export async function addTermin(
  t: Omit<Termin, "id" | "erledigt" | "eventTitel">,
  wer: string,
) {
  await q(
    "INSERT INTO crm_termine (id,event_id,art,titel,datum,zeit,ort,notiz,erledigt) VALUES (?,?,?,?,?,?,?,?,0)",
    [randomUUID(), t.eventId, t.art, t.titel, t.datum, t.zeit, t.ort, t.notiz],
  );
  if (t.eventId) await log(t.eventId, wer, `Termin: ${t.titel} am ${t.datum} angelegt`);
}

export async function toggleTermin(id: string) {
  await q("UPDATE crm_termine SET erledigt = 1 - erledigt WHERE id=?", [id]);
}

export async function deleteTermin(id: string) {
  await q("DELETE FROM crm_termine WHERE id=?", [id]);
}

/* ------------------------------- Aufgaben ------------------------------- */

function zuAufgabe(r: Zeile): Aufgabe {
  return {
    id: String(r.id),
    eventId: text(r.event_id),
    eventTitel: text(r.event_titel),
    titel: String(r.titel),
    zustaendig: text(r.zustaendig),
    faellig: text(r.faellig),
    erledigtAm: zahl(r.erledigt_am),
    erledigtVon: text(r.erledigt_von),
  };
}

const AUFGABE_SELECT = `SELECT a.*, e.titel AS event_titel FROM crm_aufgaben a
  LEFT JOIN crm_events e ON e.id = a.event_id`;

export async function aufgabenVonFeier(eventId: string): Promise<Aufgabe[]> {
  return (
    await q(`${AUFGABE_SELECT} WHERE a.event_id=? ORDER BY a.erledigt_am IS NOT NULL, a.faellig IS NULL, a.faellig, a.created_at`, [eventId])
  ).map(zuAufgabe);
}

export async function offeneAufgaben(): Promise<Aufgabe[]> {
  return (
    await q(`${AUFGABE_SELECT} WHERE a.erledigt_am IS NULL ORDER BY a.faellig IS NULL, a.faellig, a.created_at`)
  ).map(zuAufgabe);
}

export async function addAufgabe(
  a: { eventId: string | null; titel: string; zustaendig: string | null; faellig: string | null },
  wer: string,
) {
  await q(
    "INSERT INTO crm_aufgaben (id,event_id,titel,zustaendig,faellig,created_at) VALUES (?,?,?,?,?,?)",
    [randomUUID(), a.eventId, a.titel, a.zustaendig, a.faellig, Date.now()],
  );
  if (a.eventId) await log(a.eventId, wer, `Aufgabe: ${a.titel}${a.zustaendig ? ` (${a.zustaendig})` : ""}`);
}

export async function toggleAufgabe(id: string, wer: string) {
  const rows = await q("SELECT event_id,titel,erledigt_am FROM crm_aufgaben WHERE id=?", [id]);
  const r = rows[0];
  if (!r) return;
  const offen = r.erledigt_am == null;
  await q("UPDATE crm_aufgaben SET erledigt_am=?, erledigt_von=? WHERE id=?", [
    offen ? Date.now() : null, offen ? wer : null, id,
  ]);
  if (r.event_id)
    await log(String(r.event_id), wer, `Aufgabe ${offen ? "erledigt" : "wieder offen"}: ${r.titel}`);
}

export async function deleteAufgabe(id: string) {
  await q("DELETE FROM crm_aufgaben WHERE id=?", [id]);
}

/* ------------------------------ Protokoll ------------------------------- */

export async function log(eventId: string, wer: string, eintrag: string) {
  await q("INSERT INTO crm_log (id,event_id,at,wer,text) VALUES (?,?,?,?,?)", [
    randomUUID(), eventId, Date.now(), wer, eintrag.slice(0, 600),
  ]);
}

export async function listLog(eventId: string): Promise<LogEintrag[]> {
  const rows = await q("SELECT * FROM crm_log WHERE event_id=? ORDER BY at DESC LIMIT 200", [eventId]);
  return rows.map((r) => ({
    id: String(r.id),
    at: Number(r.at),
    wer: String(r.wer),
    text: String(r.text),
  }));
}

/* ------------------------------- Hinweise ------------------------------- */

export type Hinweis = {
  eventId: string;
  titel: string;
  text: string;
  dringend: boolean;
};

/**
 * Was gerade Aufmerksamkeit braucht. Reine Regeln, keine KI: Alles hier laesst
 * sich an den Daten der Feier nachvollziehen.
 */
export async function hinweise(): Promise<Hinweis[]> {
  const t = heute();
  const feiern = (await listFeiern()).filter(
    (f) => !["verloren", "abgerechnet"].includes(f.status),
  );
  const aus: Hinweis[] = [];
  const proTag = new Map<string, Feier[]>();
  const now = Date.now();

  for (const f of feiern) {
    const h = (text: string, dringend = false) =>
      aus.push({ eventId: f.id, titel: f.titel, text, dringend });
    const kommt = f.datum != null && f.datum >= t;
    const tageBis = f.datum
      ? Math.round((Date.parse(f.datum) - Date.parse(t)) / 86_400_000)
      : null;

    if (f.status === "neu" && now - f.statusSeit > 86_400_000)
      h(`Seit ${Math.floor((now - f.statusSeit) / 86_400_000)} Tag(en) neu und ohne Angebot`, true);
    if (f.status === "angebot" && now - f.statusSeit > 5 * 86_400_000)
      h("Angebot ist seit über 5 Tagen raus – nachfassen");
    if (!f.datum) h("Noch kein Datum eingetragen");
    if (kommt && tageBis != null && tageBis <= 7) {
      if (f.positionen === 0) h(`In ${tageBis} Tag(en) – noch keine Bestellung eingetragen`, true);
      if (f.personen == null) h(`In ${tageBis} Tag(en) – Personenzahl fehlt`, true);
      if (!f.zeitBeginn) h(`In ${tageBis} Tag(en) – Beginn fehlt`, true);
      if (f.status === "neu" || f.status === "angebot")
        h(`In ${tageBis} Tag(en) – noch nicht bestätigt`, true);
    }
    if (f.fristPersonen && f.fristPersonen < t && kommt && f.personen == null)
      h("Frist für die endgültige Personenzahl ist abgelaufen", true);
    if (f.anzahlungCents && !f.anzahlungBezahltAm && f.status !== "neu")
      h("Anzahlung vereinbart, aber noch nicht als bezahlt markiert");
    if (f.datum && f.datum < t && ["neu", "angebot", "bestaetigt", "anzahlung"].includes(f.status))
      h("Termin ist vorbei – Status auf „Durchgeführt“ oder „Verloren“ setzen");
    if (f.status === "durchgefuehrt" && !f.rechnungNr)
      h("Durchgeführt, aber noch keine Rechnungsnummer eingetragen");

    if (kommt && f.datum) {
      const liste = proTag.get(f.datum) ?? [];
      liste.push(f);
      proTag.set(f.datum, liste);
    }
  }

  for (const [, liste] of proTag) {
    if (liste.length < 2) continue;
    for (const f of liste)
      aus.push({
        eventId: f.id,
        titel: f.titel,
        text: `Am selben Tag wie ${liste.filter((x) => x.id !== f.id).map((x) => x.titel).join(", ")}`,
        dringend: false,
      });
  }

  return aus.sort((a, b) => Number(b.dringend) - Number(a.dringend));
}

/* -------------------------------- Suche --------------------------------- */

export type Treffer = { art: "feier" | "kontakt"; id: string; titel: string; zusatz: string };

export async function suche(begriff: string): Promise<Treffer[]> {
  const s = begriff.trim().toLowerCase();
  if (s.length < 2) return [];
  const like = `%${s}%`;
  const [f, k] = await Promise.all([
    q(
      `SELECT e.id, e.titel, e.datum FROM crm_events e LEFT JOIN crm_kontakte k ON k.id=e.kontakt_id
       WHERE lower(e.titel) LIKE ? OR lower(coalesce(k.name,'')) LIKE ? OR lower(coalesce(k.firma,'')) LIKE ?
       ORDER BY e.datum DESC LIMIT 8`,
      [like, like, like],
    ),
    q(
      `SELECT id, name, firma FROM crm_kontakte
       WHERE lower(name) LIKE ? OR lower(coalesce(firma,'')) LIKE ? OR lower(coalesce(email,'')) LIKE ?
       LIMIT 6`,
      [like, like, like],
    ),
  ]);
  return [
    ...f.map((r) => ({
      art: "feier" as const,
      id: String(r.id),
      titel: String(r.titel),
      zusatz: text(r.datum) ?? "ohne Datum",
    })),
    ...k.map((r) => ({
      art: "kontakt" as const,
      id: String(r.id),
      titel: String(r.name),
      zusatz: text(r.firma) ?? "",
    })),
  ];
}
