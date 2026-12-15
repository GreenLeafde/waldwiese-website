import type { Schicht } from "./konditionen";
/**
 * Typen, Listen und Formatierer des CRM — ohne Datenbank, deshalb auch in
 * Client-Komponenten importierbar.
 */

export const STATUS = [
  { id: "neu", label: "Neu" },
  { id: "angebot", label: "Angebot raus" },
  { id: "bestaetigt", label: "Bestätigt" },
  { id: "anzahlung", label: "Anzahlung da" },
  { id: "durchgefuehrt", label: "Durchgeführt" },
  { id: "abgerechnet", label: "Abgerechnet" },
  { id: "verloren", label: "Verloren" },
] as const;

export type Status = (typeof STATUS)[number]["id"];

export const ANLAESSE = {
  weihnachtsfeier: "Weihnachtsfeier",
  firmenfeier: "Firmenfeier",
  hochzeit: "Hochzeit",
  geburtstag: "Geburtstag",
  familienfeier: "Familienfeier",
  trauerfeier: "Trauerfeier",
  eigenes_event: "Eigenes Event",
  sonstiges: "Sonstiges",
} as const;

export type Anlass = keyof typeof ANLAESSE;

export const POSITION_ARTEN = {
  menue: "Essen",
  getraenk: "Getränke",
  extra: "Extras",
} as const;

export type PositionArt = keyof typeof POSITION_ARTEN;

export const TERMIN_ARTEN = {
  besprechung: "Besprechung",
  menueprobe: "Menüprobe",
  telefonat: "Telefonat",
  frist: "Frist",
  sonstiges: "Sonstiges",
} as const;

export type TerminArt = keyof typeof TERMIN_ARTEN;

export const ROLLEN = {
  inhaber: "Inhaber (alles, auch Zugänge)",
  team: "Team (alles außer Zugänge)",
  kueche: "Küche (nur lesen: Feiern, Kalender, Laufzettel)",
} as const;

export type Rolle = keyof typeof ROLLEN;

export type Kontakt = {
  id: string;
  name: string;
  firma: string | null;
  email: string | null;
  telefon: string | null;
  adresse: string | null;
  notiz: string | null;
  events: number;
};

export type Feier = {
  id: string;
  titel: string;
  anlass: Anlass;
  status: Status;
  datum: string | null;
  zeitEinlass: string | null;
  zeitBeginn: string | null;
  zeitEssen: string | null;
  zeitEnde: string | null;
  personen: number | null;
  kinder: number | null;
  raum: string | null;
  kontaktId: string | null;
  kontaktName: string | null;
  kontaktFirma: string | null;
  zustaendig: string | null;
  menueNotiz: string | null;
  allergien: string | null;
  notiz: string | null;
  quelle: string | null;
  fristPersonen: string | null;
  schicht: Schicht | null;
  gebuchtAm: string | null;
  anzahlungCents: number | null;
  anzahlungBezahltAm: string | null;
  rechnungNr: string | null;
  rechnungDatum: string | null;
  zahlungshinweis: string | null;
  verlorenGrund: string | null;
  statusSeit: number;
  createdAt: number;
  positionen: number;
  summeCents: number;
};

export type Ablaufpunkt = { id: string; zeit: string; titel: string; notiz: string | null };

export type Position = {
  id: string;
  art: PositionArt;
  bezeichnung: string;
  menge: number;
  einheit: string | null;
  preisCents: number | null;
  /** Umsatzsteuersatz in Prozent (7 Speisen, 19 Getränke/Sonstiges). */
  ust: number;
  notiz: string | null;
};

export type Extra = {
  id: string;
  name: string;
  art: PositionArt;
  einheit: string | null;
  preisCents: number | null;
  /** Umsatzsteuersatz in Prozent (7 Speisen, 19 Getränke/Sonstiges). */
  ust: number;
  aktiv: boolean;
};

export type Termin = {
  id: string;
  eventId: string | null;
  eventTitel: string | null;
  art: TerminArt;
  titel: string;
  datum: string;
  zeit: string | null;
  ort: string | null;
  notiz: string | null;
  erledigt: boolean;
};

export type Aufgabe = {
  id: string;
  eventId: string | null;
  eventTitel: string | null;
  titel: string;
  zustaendig: string | null;
  faellig: string | null;
  erledigtAm: number | null;
  erledigtVon: string | null;
};

export type LogEintrag = { id: string; at: number; wer: string; text: string };

/* ------------------------------ Formatierer ----------------------------- */

export function euro(cents: number | null | undefined): string {
  if (cents == null) return "–";
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
}

/** "2026-12-18" → "Fr., 18.12.2026" */
export function datumLang(d: string | null): string {
  if (!d) return "ohne Datum";
  const x = new Date(`${d}T12:00:00Z`);
  if (Number.isNaN(x.getTime())) return d;
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(x);
}

export function datumKurz(d: string | null): string {
  if (!d) return "–";
  const [, m, t] = d.split("-");
  return `${t}.${m}.`;
}

export function menge(n: number): string {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(n);
}

export function statusLabel(s: Status): string {
  return STATUS.find((x) => x.id === s)?.label ?? s;
}
