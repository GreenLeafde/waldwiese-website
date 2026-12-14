/**
 * Unsere Speisekarten als flache Liste für das CRM (Menü-Rechner, Bestellung
 * nach Karte, Laufzettel). Quelle sind die verifizierten Karten in
 * `lib/dinner-menu.ts` (Abend) und `lib/menu.ts` (Brunch) — Preise werden
 * NICHT hier gepflegt, sondern dort. Rein, ohne Server-Abhängigkeiten.
 */
import { DINNER_MENU } from "./dinner-menu";
import { BREAKFAST_MENU } from "./menu";

export const GAENGE = {
  vorspeise: "Vorspeise",
  hauptgang: "Hauptgang",
  beilage: "Beilagen & Dips",
  dessert: "Dessert",
  kinder: "Kinder",
} as const;
export type Gang = keyof typeof GAENGE;

export const KARTEN = { abend: "Abendkarte", brunch: "Brunch-Karte" } as const;
export type Karte = keyof typeof KARTEN;

export type Variante = { label: string | null; cents: number };

export type KartenGericht = {
  id: string;
  karte: Karte;
  gang: Gang;
  kategorie: string;
  name: string;
  desc: string | null;
  veggie: "vegan" | "vegetarisch" | null;
  varianten: Variante[];
};

const GANG_ABEND: Record<string, Gang> = {
  vorspeisen: "vorspeise",
  burger: "hauptgang",
  bowls: "hauptgang",
  grill: "hauptgang",
  beilagen: "beilage",
  "dips-klassik": "beilage",
  "dips-haus": "beilage",
  kinder: "kinder",
  finale: "dessert",
};
const GANG_BRUNCH: Record<string, Gang> = {
  fruehstueck: "hauptgang",
  brote: "hauptgang",
  bowls: "hauptgang",
  mittags: "hauptgang",
  extras: "beilage",
};

/** „17,50 €“, „je 2,90 €“, „150 g · 4,50 €“ → Cent; null, wenn kein Preis drinsteht. */
export function preisAusText(t: string): number | null {
  const m = t.match(/(\d+)(?:,(\d{1,2}))?\s*€/);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
}

function aufpreis(t: string): number | null {
  if (!t.trim().startsWith("+")) return null;
  return preisAusText(t);
}

function slug(t: string): string {
  return t
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

type Roh = {
  name: string;
  desc?: string;
  price: string | string[];
  options?: Array<{ label: string; price: string }>;
  tags?: string[];
};

function varianten(d: Roh, zweiPreiseLabels: [string, string] | null): Variante[] {
  const preise = Array.isArray(d.price) ? d.price : [d.price];
  const basis: Variante[] = [];
  preise.forEach((p, i) => {
    const cents = preisAusText(p);
    if (cents == null) return;
    const label = p.includes("·")
      ? p.split("·")[0].trim()
      : preise.length > 1
        ? (zweiPreiseLabels?.[i] ?? `Variante ${i + 1}`)
        : null;
    basis.push({ label, cents });
  });
  // Aufpreis-Optionen („mit Hähnchen +3,00 €“) als eigene Variante.
  const mit: Variante[] = [];
  for (const o of d.options ?? []) {
    const plus = aufpreis(o.price);
    if (plus == null || !basis[0]) continue;
    mit.push({ label: `mit ${o.label.replace(/ dazu$/, "")}`, cents: basis[0].cents + plus });
  }
  return [...basis, ...mit];
}

function veggie(tags: string[] | undefined): KartenGericht["veggie"] {
  if (tags?.includes("vegan")) return "vegan";
  if (tags?.includes("vegetarisch")) return "vegetarisch";
  return null;
}

function bauen(): KartenGericht[] {
  const out: KartenGericht[] = [];
  for (const k of DINNER_MENU) {
    const gang = GANG_ABEND[k.slug] ?? "hauptgang";
    for (const d of k.items) {
      const v = varianten(d, null);
      if (!v.length) continue;
      out.push({
        id: `abend:${k.slug}:${slug(d.name)}`,
        karte: "abend",
        gang,
        kategorie: k.title,
        name: d.name,
        desc: d.desc ?? null,
        veggie: veggie(d.tags),
        varianten: v,
      });
    }
  }
  for (const k of BREAKFAST_MENU) {
    const gang = GANG_BRUNCH[k.slug] ?? "hauptgang";
    for (const d of k.items) {
      // Zwei Preise ohne Beschriftung stehen auf der Brunch-Karte für „allein / zu zweit“.
      const v = varianten(d, ["für eine Person", "zu zweit"]);
      if (!v.length) continue;
      out.push({
        id: `brunch:${k.slug}:${slug(d.name)}`,
        karte: "brunch",
        gang,
        kategorie: k.title,
        name: d.name,
        desc: d.desc ?? null,
        veggie: veggie(d.tags),
        varianten: v,
      });
    }
  }
  return out;
}

export const KARTE: KartenGericht[] = bauen();

export function gerichtVon(id: string): KartenGericht | undefined {
  return KARTE.find((g) => g.id === id);
}

/** Anzeigename eines Gerichts mit gewählter Variante. */
export function gerichtName(g: KartenGericht, v: number): string {
  const l = g.varianten[v]?.label;
  return l ? `${g.name} (${l})` : g.name;
}

/* ------------------------------ Menü-Rechner ----------------------------- */

export type MenueWahl = { id: string; v: number; anzahl: number | null };
export type MenueGang = { gang: Gang; wahl: MenueWahl[] };

export type GangPreis = {
  gang: Gang;
  /** Preis, der pro Person für diesen Gang angesetzt wird. */
  cents: number;
  /** "eins" = nur ein Gericht, "schnitt" = nach Anzahlen gewichtet, "teuerste" = Wahl ohne Anzahlen. */
  grundlage: "eins" | "schnitt" | "teuerste";
};

export function gangPreis(g: MenueGang): GangPreis | null {
  const posten = g.wahl
    .map((w) => {
      const d = gerichtVon(w.id);
      const v = d?.varianten[w.v];
      return v ? { cents: v.cents, anzahl: w.anzahl } : null;
    })
    .filter((x): x is { cents: number; anzahl: number | null } => x != null);
  if (!posten.length) return null;
  if (posten.length === 1) return { gang: g.gang, cents: posten[0].cents, grundlage: "eins" };
  const summeAnz = posten.reduce((a, p) => a + (p.anzahl ?? 0), 0);
  if (posten.every((p) => p.anzahl != null && p.anzahl >= 0) && summeAnz > 0) {
    const cents = Math.round(posten.reduce((a, p) => a + p.cents * (p.anzahl ?? 0), 0) / summeAnz);
    return { gang: g.gang, cents, grundlage: "schnitt" };
  }
  return { gang: g.gang, cents: Math.max(...posten.map((p) => p.cents)), grundlage: "teuerste" };
}

/** Nächster Preis auf ,90 (oder genau, wenn er schon auf ,90 endet). */
export function aufNeunzig(cents: number): number {
  if (cents <= 0) return 0;
  const euro = Math.floor(cents / 100);
  const kandidat = euro * 100 + 90;
  return kandidat >= cents ? kandidat : kandidat + 100;
}

/** Text für Laufzettel/Position: je Gang die Gerichte, bei Wahl mit Anzahlen. */
export function menueText(gaenge: MenueGang[]): string {
  return gaenge
    .filter((g) => g.wahl.length)
    .map((g) => {
      const teile = g.wahl.map((w) => {
        const d = gerichtVon(w.id);
        const n = d ? gerichtName(d, w.v) : w.id;
        return w.anzahl != null && g.wahl.length > 1 ? `${w.anzahl}× ${n}` : n;
      });
      const wahl = g.wahl.length > 1 ? " (zur Wahl)" : "";
      return `${GAENGE[g.gang]}${wahl}: ${teile.join(" / ")}`;
    })
    .join(" · ");
}
