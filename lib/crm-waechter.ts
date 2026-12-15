/**
 * Wächter: alles, was liegen bleibt — über die Feier-Hinweise aus lib/crm.ts
 * hinaus auch Tickets, Aufgaben und eigene Events. Reine Regeln, keine KI.
 *
 * NUR server-seitig importieren.
 */

import { heute, hinweise, listFeiern, offeneAufgaben } from "@/lib/crm";
import { listAnfragen } from "@/lib/crm-anfragen";
import { listShows } from "@/lib/crm-shows";

export type Warnung = { href: string; titel: string; text: string; dringend: boolean; art: "feier" | "ticket" | "aufgabe" | "event" };

const tageZwischen = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export async function waechter(): Promise<Warnung[]> {
  const t = heute();
  const jetzt = Date.now();
  const [feierHinweise, feiern, anfragen, aufgaben] = await Promise.all([hinweise(), listFeiern(), listAnfragen(), offeneAufgaben()]);
  const aus: Warnung[] = feierHinweise.map((h) => ({ href: `/admin/events/${h.eventId}`, titel: h.titel, text: h.text, dringend: h.dringend, art: "feier" }));

  // Tickets: Wiedervorlage fällig (einzeln), unbeantwortete als Sammelhinweis.
  let unbeantwortet = 0;
  let aeltesteTage = 0;
  for (const a of anfragen) {
    if (a.status === "erledigt" || a.status === "wartet") continue;
    const href = `/admin/anfragen/${a.id}`;
    const titel = a.aufgabe || a.betreff || a.name;
    if (a.faellig && a.faellig <= t) {
      aus.push({ href, titel, text: a.faellig < t ? `Wiedervorlage seit ${tageZwischen(a.faellig, t)} Tag(en) fällig` : "Wiedervorlage heute", dringend: a.faellig < t, art: "ticket" });
      continue;
    }
    if (a.aktion === "antworten" && !a.beantwortetAm) {
      const tage = Math.floor((jetzt - a.at) / 86_400_000);
      if (tage >= 2) {
        unbeantwortet++;
        aeltesteTage = Math.max(aeltesteTage, tage);
      }
    }
  }
  if (unbeantwortet)
    aus.push({
      href: "/admin/anfragen",
      titel: `${unbeantwortet} Ticket${unbeantwortet === 1 ? "" : "s"}`,
      text: `warten seit über 2 Tagen auf eine Antwort (ältestes ${aeltesteTage} Tage)`,
      dringend: aeltesteTage >= 4,
      art: "ticket",
    });

  // Aufgaben mit abgelaufenem Datum.
  for (const x of aufgaben) {
    if (!x.faellig || x.faellig >= t) continue;
    aus.push({
      href: x.eventId ? `/admin/events/${x.eventId}` : "/admin/aufgaben",
      titel: x.titel,
      text: `Aufgabe seit ${tageZwischen(x.faellig, t)} Tag(en) überfällig${x.zustaendig ? ` (${x.zustaendig})` : ""}`,
      dringend: true,
      art: "aufgabe",
    });
  }

  // Eigene Events: Verträge, Marketing, Auslastung.
  for (const s of await listShows(feiern)) {
    const f = s.feier;
    if (!f.datum || f.datum < t || f.status === "verloren") continue;
    const bis = tageZwischen(t, f.datum);
    const href = `/admin/events/${f.id}`;
    const w = (text: string, dringend = false) => aus.push({ href, titel: f.titel, text, dringend, art: "event" });
    if (s.vertraegeOffen > 0 && bis <= 45) w(`In ${bis} Tagen – ${s.vertraegeOffen} Künstlervertrag noch nicht unterschrieben`, bis <= 21);
    if (s.show.plaetze == null && bis <= 60) w("Platzzahl fehlt – Auslastung kann nicht berechnet werden");
    if (s.show.plaetze && bis <= 21 && s.verkauft / s.show.plaetze < 0.5)
      w(`In ${bis} Tagen erst ${s.verkauft} von ${s.show.plaetze} Plätzen verkauft (eingetragen)`, bis <= 10);
    if (s.marketingGesamt === 0 && bis <= 60) w("Noch kein Marketing-Plan");
    if (s.naechsterPunkt?.datum && s.naechsterPunkt.datum < t)
      w(`Marketing überfällig: ${s.naechsterPunkt.kanal} – ${s.naechsterPunkt.titel}`, true);
  }

  return aus.sort((a, b) => Number(b.dringend) - Number(a.dringend));
}
