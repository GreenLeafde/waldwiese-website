/**
 * Konditionen fuer Feiern ab 2027 (beschlossen mit Emili am 14.12.2026).
 * Reine Rechenregeln ohne Datenbank — auch in Client-Komponenten nutzbar.
 *
 * - Mindestumsatz je Schicht (Speisen + Getraenke brutto, Restaurant exklusiv):
 *   Mo–Do 1.500 €, Fr–So und Feiertage 2.000 €, im Dezember Fr/Sa 2.500 €.
 *   Ganzer Tag = beide Schichten, die Zeit 14–17 Uhr ist dann inklusive.
 * - Inklusive ist die normale Oeffnungszeit der Schicht (Frueh 8–14, Spaet 17–22).
 *   Jede angefangene Stunde ausserhalb: 150 €, ab 24 Uhr 250 €.
 *   Zusatzstunden zaehlen nicht auf den Mindestumsatz.
 * - Keine Anzahlung. Storno auf Basis des Mindestumsatzes:
 *   7 Tage nach der Buchung kostenfrei, danach 50 %, ab 3 Wochen vorher 75 %,
 *   ab 7 Tagen vorher 100 %.
 */

export const SCHICHTEN = {
  frueh: { label: "Früh (8–14 Uhr)", von: 8 * 60, bis: 14 * 60, anteile: 1 },
  spaet: { label: "Spät (17–22 Uhr)", von: 17 * 60, bis: 22 * 60, anteile: 1 },
  tag: { label: "Ganzer Tag (8–22 Uhr)", von: 8 * 60, bis: 22 * 60, anteile: 2 },
} as const;

export type Schicht = keyof typeof SCHICHTEN;

export const MU_WOCHE_CENTS = 150_000;
export const MU_WOCHENENDE_CENTS = 200_000;
export const MU_DEZEMBER_FR_SA_CENTS = 250_000;
export const STUNDE_CENTS = 15_000;
export const STUNDE_NACHT_CENTS = 25_000;
export const STORNO_FREI_TAGE = 7;

const tagMs = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T12:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Ostersonntag (gregorianisch, Gauss/Meeus). */
function ostern(jahr: number): number {
  const a = jahr % 19;
  const b = Math.floor(jahr / 100);
  const c = jahr % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(jahr, monat - 1, tag, 12);
}

/**
 * Gesetzliche Feiertage in Bayern. Maria Himmelfahrt (15.08.) ist nur in
 * Gemeinden mit ueberwiegend katholischer Bevoelkerung frei — hier mitgezaehlt.
 */
export function feiertage(jahr: number): Map<string, string> {
  const o = ostern(jahr);
  const p = (n: number) => iso(o + n * tagMs);
  const j = (mm: string, dd: string) => `${jahr}-${mm}-${dd}`;
  return new Map([
    [j("01", "01"), "Neujahr"],
    [j("01", "06"), "Heilige Drei Könige"],
    [p(-2), "Karfreitag"],
    [p(1), "Ostermontag"],
    [j("05", "01"), "Tag der Arbeit"],
    [p(39), "Christi Himmelfahrt"],
    [p(50), "Pfingstmontag"],
    [p(60), "Fronleichnam"],
    [j("08", "15"), "Mariä Himmelfahrt"],
    [j("10", "03"), "Tag der Deutschen Einheit"],
    [j("11", "01"), "Allerheiligen"],
    [j("12", "25"), "1. Weihnachtstag"],
    [j("12", "26"), "2. Weihnachtstag"],
  ]);
}

export type Mindestumsatz = { cents: number; jeSchicht: number; grund: string };

export function mindestumsatz(datum: string | null, schicht: Schicht | null): Mindestumsatz | null {
  if (!datum || !schicht) return null;
  const d = new Date(utc(datum));
  const wt = d.getUTCDay(); // 0 So … 6 Sa
  const feiertag = feiertage(d.getUTCFullYear()).get(datum);
  let jeSchicht = MU_WOCHE_CENTS;
  let grund = "Mo–Do";
  if (d.getUTCMonth() === 11 && (wt === 5 || wt === 6)) {
    jeSchicht = MU_DEZEMBER_FR_SA_CENTS;
    grund = "Dezember, Fr/Sa";
  } else if (feiertag) {
    jeSchicht = MU_WOCHENENDE_CENTS;
    grund = `Feiertag (${feiertag})`;
  } else if (wt === 0 || wt === 5 || wt === 6) {
    jeSchicht = MU_WOCHENENDE_CENTS;
    grund = "Fr–So";
  }
  return { cents: jeSchicht * SCHICHTEN[schicht].anteile, jeSchicht, grund };
}

const minuten = (z: string | null) => {
  if (!z || !/^\d{2}:\d{2}$/.test(z)) return null;
  const [h, m] = z.split(":").map(Number);
  return h * 60 + m;
};
const uhr = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
};

export type Zusatzstunde = { von: string; bis: string; cents: number };

/**
 * Angefangene Stunden ausserhalb der Schicht. Beginn ist der fruehere Wert aus
 * Einlass und Beginn. Ein Ende vor dem Beginn (z. B. 01:00) gilt als nach Mitternacht.
 */
export function zusatzstunden(
  schicht: Schicht | null,
  zeiten: { einlass: string | null; beginn: string | null; ende: string | null },
): Zusatzstunde[] {
  if (!schicht) return [];
  const s = SCHICHTEN[schicht];
  const start = [minuten(zeiten.einlass), minuten(zeiten.beginn)].filter((x): x is number => x != null);
  const anfang = start.length ? Math.min(...start) : null;
  let ende = minuten(zeiten.ende);
  if (ende != null && anfang != null && ende <= anfang) ende += 24 * 60;
  const liste: Zusatzstunde[] = [];
  if (anfang != null && anfang < s.von) {
    const n = Math.ceil((s.von - anfang) / 60);
    for (let i = n; i >= 1; i--) {
      const v = s.von - i * 60;
      liste.push({ von: uhr(Math.max(v, anfang)), bis: uhr(v + 60), cents: STUNDE_CENTS });
    }
  }
  if (ende != null && ende > s.bis) {
    const n = Math.ceil((ende - s.bis) / 60);
    for (let i = 0; i < n; i++) {
      const v = s.bis + i * 60;
      liste.push({
        von: uhr(v),
        bis: uhr(Math.min(v + 60, ende)),
        cents: v >= 24 * 60 ? STUNDE_NACHT_CENTS : STUNDE_CENTS,
      });
    }
  }
  return liste;
}

export type Storno = { satz: number; cents: number; text: string; abDatum: string | null };

/** Was eine Absage am Tag `heute` kosten wuerde (Basis: Mindestumsatz). */
export function storno(
  datum: string | null,
  gebuchtAm: string | null,
  basisCents: number | null,
  heute: string,
): Storno | null {
  if (!datum || basisCents == null) return null;
  const bis = Math.round((utc(datum) - utc(heute)) / tagMs);
  const mit = (satz: number, text: string, abDatum: string | null): Storno => ({
    satz,
    cents: Math.round((basisCents * satz) / 100),
    text,
    abDatum,
  });
  const ab3w = iso(utc(datum) - 21 * tagMs);
  const ab7 = iso(utc(datum) - 7 * tagMs);
  if (bis <= 7) return mit(100, "weniger als 7 Tage vor der Feier", null);
  if (bis <= 21) return mit(75, "weniger als 3 Wochen vor der Feier", ab7);
  if (gebuchtAm && Math.round((utc(heute) - utc(gebuchtAm)) / tagMs) < STORNO_FREI_TAGE)
    return mit(0, `innerhalb von ${STORNO_FREI_TAGE} Tagen nach der Buchung`, iso(utc(gebuchtAm) + STORNO_FREI_TAGE * tagMs));
  return mit(50, "nach der Buchung", ab3w);
}

/** Die Konditionen als Text fuer Angebot und Buchungsbestaetigung. */
export const KONDITIONEN_TEXT = [
  "Im Preis enthalten ist die Nutzung des Restaurants während der gebuchten Schicht: Früh 8–14 Uhr, Spät 17–22 Uhr oder ganzer Tag 8–22 Uhr.",
  "Für jede angefangene Stunde außerhalb dieser Zeit berechnen wir 150 €, ab 24 Uhr 250 €.",
  "Wird der Mindestumsatz für Speisen und Getränke nicht erreicht, berechnen wir die Differenz.",
  "Eine Anzahlung ist nicht nötig. Bei einer Absage berechnen wir: innerhalb von 7 Tagen nach der Buchung nichts, danach 50 %, ab 3 Wochen vor der Feier 75 % und ab 7 Tagen vor der Feier 100 % des Mindestumsatzes.",
  "Die endgültige Personenzahl teilen Sie uns bitte spätestens 7 Tage vorher mit. Eine geringere Personenzahl mindert den Mindestumsatz nicht.",
];
