/**
 * Tagesbriefing: Morgen-Mail an info@ mit allem, was heute und in den
 * nächsten Tagen ansteht. Reine Daten aus dem CRM, keine KI – nichts wird
 * erfunden. Wird vom Cron /api/cron/briefing verschickt.
 *
 * NUR server-seitig importieren.
 */

import { feiernZwischen, heute, listFeiern, offeneAufgaben, plusTage, termineZwischen } from "@/lib/crm";
import { listAnfragen } from "@/lib/crm-anfragen";
import { listShows } from "@/lib/crm-shows";
import { waechter } from "@/lib/crm-waechter";
import { MAIL_BASE } from "@/lib/newsletter-delivery";
import { TERMIN_ARTEN } from "@/lib/crm-typen";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tagKurz = (d: string) =>
  new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export type Briefing = { betreff: string; html: string; zahlen: Record<string, number> };

export async function tagesbriefing(): Promise<Briefing> {
  const t = heute();
  const [feiern, termine, aufgaben, warnungen, anfragen, alle] = await Promise.all([
    feiernZwischen(t, plusTage(t, 7)),
    termineZwischen(t, plusTage(t, 7)),
    offeneAufgaben(),
    waechter(),
    listAnfragen(),
    listFeiern(),
  ]);
  const shows = (await listShows(alle)).filter((s) => s.feier.datum && s.feier.datum >= t).slice(0, 4);
  const heuteFeiern = feiern.filter((f) => f.datum === t);
  const faellig = aufgaben.filter((a) => a.faellig && a.faellig <= t);
  const offeneTermine = termine.filter((x) => !x.erledigt);
  const offeneTickets = anfragen.filter((a) => a.status !== "erledigt").length;
  const dringend = warnungen.filter((w) => w.dringend);

  const link = (href: string, text: string) => `<a href="${MAIL_BASE}${href}" style="color:#1f2b1d;text-decoration:underline;text-decoration-color:#c9c4b8">${esc(text)}</a>`;
  const block = (titel: string, zeilen: string[], leer?: string) =>
    zeilen.length || leer
      ? `<p style="margin:22px 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#7a7568">${titel}</p>` +
        (zeilen.length
          ? `<table role="presentation" style="border-collapse:collapse;width:100%">${zeilen.map((z) => `<tr><td style="padding:5px 0;border-top:1px solid #ece9e2">${z}</td></tr>`).join("")}</table>`
          : `<p style="margin:0;color:#7a7568">${leer}</p>`)
      : "";

  const zeilenFeiern = feiern.map(
    (f) =>
      `<span style="color:#7a7568">${f.datum === t ? "<b style=\"color:#a95f41\">Heute</b>" : tagKurz(f.datum!)}${f.zeitBeginn ? ` · ${esc(f.zeitBeginn)}` : ""}</span> &nbsp;${link(`/admin/events/${f.id}`, f.titel)}${f.personen != null ? ` <span style="color:#7a7568">· ${f.personen} Pers.</span>` : ""}`,
  );
  const zeilenTermine = offeneTermine.map(
    (x) =>
      `<span style="color:#7a7568">${x.datum === t ? "<b style=\"color:#a95f41\">Heute</b>" : tagKurz(x.datum)}${x.zeit ? ` · ${esc(x.zeit)}` : ""}</span> &nbsp;${esc(x.titel)} <span style="color:#7a7568">· ${esc(TERMIN_ARTEN[x.art] ?? x.art)}${x.eventTitel ? ` · ${esc(x.eventTitel)}` : ""}</span>`,
  );
  const zeilenWarn = warnungen.slice(0, 15).map(
    (w) => `<span style="display:inline-block;width:7px;height:7px;border-radius:7px;background:${w.dringend ? "#c2410c" : "#c9c4b8"};margin-right:8px"></span>${link(w.href, w.titel)} <span style="color:${w.dringend ? "#c2410c" : "#7a7568"}">– ${esc(w.text)}</span>`,
  );
  if (warnungen.length > 15) zeilenWarn.push(`<span style="color:#7a7568">und ${warnungen.length - 15} weitere – ${link("/admin", "im Admin")}</span>`);
  const zeilenAufgaben = faellig.map(
    (a) => `${esc(a.titel)} <span style="color:#7a7568">${a.faellig! < t ? "· überfällig" : "· heute"}${a.zustaendig ? ` · ${esc(a.zustaendig)}` : ""}${a.eventTitel ? ` · ${esc(a.eventTitel)}` : ""}</span>`,
  );
  const zeilenShows = shows.map(
    (s) =>
      `${link(`/admin/events/${s.feier.id}`, s.feier.titel)} <span style="color:#7a7568">· ${tagKurz(s.feier.datum!)} · ${s.show.plaetze ? `${s.verkauft} von ${s.show.plaetze} Plätzen eingetragen` : `${s.verkauft} Plätze eingetragen, Platzzahl fehlt`}</span>`,
  );

  const tagText = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(new Date());
  const kurz = [
    heuteFeiern.length ? `${heuteFeiern.length} Feier${heuteFeiern.length === 1 ? "" : "n"} heute` : null,
    dringend.length ? `${dringend.length} dringend` : null,
    faellig.length ? `${faellig.length} Aufgabe${faellig.length === 1 ? "" : "n"} fällig` : null,
  ].filter(Boolean);

  const html = `<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1f2b1d;max-width:600px">
  <p style="margin:0 0 2px;font-size:20px;font-weight:600">Guten Morgen</p>
  <p style="margin:0;color:#7a7568">${esc(tagText)} · ${offeneTickets} offene Tickets im ${link("/admin/anfragen", "Posteingang")}</p>
  ${block("Braucht Aufmerksamkeit", zeilenWarn, "Nichts offen. Alles im Griff.")}
  ${block("Aufgaben fällig", zeilenAufgaben)}
  ${block("Feiern – nächste 7 Tage", zeilenFeiern, "Keine Feier eingetragen.")}
  ${block("Termine – nächste 7 Tage", zeilenTermine)}
  ${block("Eigene Events", zeilenShows)}
  <p style="margin:26px 0 0;font-size:13px;color:#7a7568">Fragen dazu? Im ${link("/admin", "Admin")} oben auf „Assistent“ (Strg J).</p>
</div>`;

  return {
    betreff: `Tagesbriefing ${tagKurz(t)}${kurz.length ? ` – ${kurz.join(", ")}` : ""}`,
    html,
    zahlen: { feiern: feiern.length, heute: heuteFeiern.length, termine: offeneTermine.length, warnungen: warnungen.length, dringend: dringend.length, aufgabenFaellig: faellig.length, tickets: offeneTickets },
  };
}
