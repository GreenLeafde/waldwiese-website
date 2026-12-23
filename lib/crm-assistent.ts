/**
 * KI-Assistent im Admin: beantwortet Fragen zum Bestand und legt auf Zuruf
 * Aufgaben, Termine, Notizen und Wiedervorlagen an. Verschickt NIE Mails und
 * ändert keine Preise, Status oder Kundendaten.
 *
 * NUR server-seitig importieren.
 */

import Anthropic from "@anthropic-ai/sdk";
import {
  TERMIN_ARTEN,
  addAufgabe,
  listKontakte,
  setStatus,
  toggleAufgabe,
  updateFeier,
  type FeierEingabe,
  addTermin,
  aufgabenVonFeier,
  feiernZwischen,
  getFeier,
  heute,
  listAblauf,
  listFeiern,
  listPositionen,
  log,
  offeneAufgaben,
  plusTage,
  termineVonFeier,
  termineZwischen,
  type TerminArt,
} from "@/lib/crm";
import { aendereAnfrage, anfrageLog, anfrageZuFeier, getAnfrage, listAnfragen } from "@/lib/crm-anfragen";
import { ANFRAGE_STATUS, type AnfrageStatus } from "@/lib/crm-anfragen-typen";
import { getStand } from "@/lib/crm-stand";
import { postfachSuchen } from "@/lib/crm-postfach";
import { FORMATE, listShows } from "@/lib/crm-shows";
import { waechter } from "@/lib/crm-waechter";
import { WISSEN_REGEL, wissenText } from "@/lib/crm-wissen";
import { ANLAESSE, STATUS, euro } from "@/lib/crm-typen";

type Block = Anthropic.Beta.Messages.BetaContentBlockParam;
export type ChatNachricht = { role: "user" | "assistant"; content: string | Block[] };

const MODELL = "claude-opus-5-5";

const WERKZEUGE: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: "ueberblick",
    description:
      "Tagesüberblick: Warnungen des Wächters (was liegen bleibt), Feiern und Termine der nächsten 14 Tage, offene Aufgaben, Zahl offener Tickets. Für 'Was steht an?', Tagesbriefing, 'Was ist offen?'.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "feiern_suchen",
    description: "Feiern/Events suchen, nach Zeitraum (JJJJ-MM-TT), Status oder Text (Titel, Kunde, Firma). Gibt kompakte Liste mit id zurück.",
    input_schema: {
      type: "object",
      properties: {
        von: { type: "string", description: "Datum ab, JJJJ-MM-TT" },
        bis: { type: "string", description: "Datum bis, JJJJ-MM-TT" },
        status: { type: "string", enum: STATUS.map((s) => s.id) },
        text: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "feier_details",
    description: "Alles zu einer Feier: Eckdaten, Bestellung/Menü, Ablauf, Termine, Aufgaben, KI-Stand.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
  },
  {
    name: "tickets_suchen",
    description: "Tickets (Anfragen aus Mail/Formular) suchen. Standard: nur offene. Text sucht in Name, Betreff, Kurzfassung.",
    input_schema: {
      type: "object",
      properties: { text: { type: "string" }, auch_erledigte: { type: "boolean" } },
      additionalProperties: false,
    },
  },
  {
    name: "ticket_details",
    description: "Ein Ticket komplett: Nachricht, KI-Kurzfassung, Zuständigkeit, Wiedervorlage.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
  },
  {
    name: "eigene_events",
    description: "Eigene Events (Krimi, Magic Dinner …): Plätze, verkauft, Umsatz, Künstler/Verträge, Marketing-Stand.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "aufgabe_anlegen",
    description: "Legt eine Aufgabe/Erinnerung an (erscheint unter Aufgaben und am Fälligkeitstag als Warnung).",
    input_schema: {
      type: "object",
      properties: {
        titel: { type: "string" },
        faellig: { type: "string", description: "JJJJ-MM-TT" },
        zustaendig: { type: "string", description: "Name aus dem Team, nur wenn genannt" },
        feier_id: { type: "string" },
      },
      required: ["titel"],
      additionalProperties: false,
    },
  },
  {
    name: "termin_anlegen",
    description: "Legt einen Termin im Kalender an (Besprechung, Menüprobe, Telefonat, Frist …).",
    input_schema: {
      type: "object",
      properties: {
        titel: { type: "string" },
        datum: { type: "string", description: "JJJJ-MM-TT" },
        zeit: { type: "string", description: "HH:MM" },
        art: { type: "string", enum: Object.keys(TERMIN_ARTEN) },
        feier_id: { type: "string" },
        notiz: { type: "string" },
      },
      required: ["titel", "datum", "art"],
      additionalProperties: false,
    },
  },
  {
    name: "notiz_zur_feier",
    description: "Schreibt eine Notiz in den Verlauf einer Feier.",
    input_schema: {
      type: "object",
      properties: { feier_id: { type: "string" }, text: { type: "string" } },
      required: ["feier_id", "text"],
      additionalProperties: false,
    },
  },
  {
    name: "wiedervorlage_setzen",
    description: "Setzt bei einem Ticket ein Wiedervorlage-Datum (dann taucht es an dem Tag wieder auf).",
    input_schema: {
      type: "object",
      properties: { ticket_id: { type: "string" }, datum: { type: "string", description: "JJJJ-MM-TT" } },
      required: ["ticket_id", "datum"],
      additionalProperties: false,
    },
  },
  {
    name: "postfach_suchen",
    description: "Durchsucht das verknüpfte E-Mail-Postfach (Posteingang, Gesendet, alle Ordner) nach Name, Adresse, Betreff oder Text, z. B. Lieferanten, Bestellungen, frühere Absprachen. Nur lesend, gibt Datum, Von, An, Betreff und Auszug zurück. Mit voll=true kommt der ganze Mailtext (ohne zitierte Vorgänger-Mails) – dann einen genauen Suchtext wählen, z. B. Name + Stichwort.",
    input_schema: { type: "object", properties: { text: { type: "string" }, voll: { type: "boolean" } }, required: ["text"], additionalProperties: false },
  },
  {
    name: "kontakte_suchen",
    description: "Kontakte (Kunden, Firmen) suchen nach Name, Firma oder E-Mail. Mit Telefon, Mail und Zahl der Feiern.",
    input_schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false },
  },
  {
    name: "feier_aendern",
    description:
      "Ändert Eckdaten einer Feier: Datum, Uhrzeiten, Personen, Kinder, Raum, Zuständig, Allergien, Frist für die finale Personenzahl, oder hängt einen Satz an die Notiz an. Nur Felder angeben, die sich ändern sollen. Keine Preise.",
    input_schema: {
      type: "object",
      properties: {
        feier_id: { type: "string" },
        datum: { type: "string", description: "JJJJ-MM-TT" },
        einlass: { type: "string", description: "HH:MM" },
        beginn: { type: "string", description: "HH:MM" },
        essen: { type: "string", description: "HH:MM" },
        ende: { type: "string", description: "HH:MM" },
        personen: { type: "integer" },
        kinder: { type: "integer" },
        raum: { type: "string" },
        zustaendig: { type: "string" },
        allergien: { type: "string", description: "Ersetzt das Feld komplett – bisherigen Inhalt mit übernehmen." },
        frist_personen: { type: "string", description: "JJJJ-MM-TT" },
        notiz_anhaengen: { type: "string" },
      },
      required: ["feier_id"],
      additionalProperties: false,
    },
  },
  {
    name: "feier_status_setzen",
    description: "Setzt den Status einer Feier (neu, angebot = Angebot raus, bestaetigt, anzahlung = Anzahlung da, durchgefuehrt, abgerechnet, verloren mit Grund).",
    input_schema: {
      type: "object",
      properties: { feier_id: { type: "string" }, status: { type: "string", enum: STATUS.map((x) => x.id) }, grund: { type: "string" } },
      required: ["feier_id", "status"],
      additionalProperties: false,
    },
  },
  {
    name: "ticket_aendern",
    description: "Ändert ein Ticket: Status (offen, in_arbeit, wartet, erledigt), zuständige Person, dringend.",
    input_schema: {
      type: "object",
      properties: {
        ticket_id: { type: "string" },
        status: { type: "string", enum: Object.keys(ANFRAGE_STATUS) },
        zustaendig: { type: "string" },
        dringend: { type: "boolean" },
      },
      required: ["ticket_id"],
      additionalProperties: false,
    },
  },
  {
    name: "feier_aus_ticket",
    description: "Legt aus einem Ticket (Anfrage) eine Feier mit Kontakt an bzw. gibt die schon verknüpfte Feier zurück.",
    input_schema: { type: "object", properties: { ticket_id: { type: "string" } }, required: ["ticket_id"], additionalProperties: false },
  },
  {
    name: "aufgabe_erledigen",
    description: "Hakt eine offene Aufgabe ab (id aus dem Überblick oder den Feier-Details).",
    input_schema: { type: "object", properties: { aufgabe_id: { type: "string" } }, required: ["aufgabe_id"], additionalProperties: false },
  },
];

const tag = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const de = (d: string) => d.split("-").reverse().join(".");
const str = (v: unknown, max = 300) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

function feierKurz(f: Awaited<ReturnType<typeof listFeiern>>[number]) {
  return {
    id: f.id,
    titel: f.titel,
    anlass: ANLAESSE[f.anlass],
    status: STATUS.find((s) => s.id === f.status)?.label ?? f.status,
    datum: f.datum,
    beginn: f.zeitBeginn,
    personen: f.personen,
    kunde: [f.kontaktFirma, f.kontaktName].filter(Boolean).join(", ") || null,
    summe: f.summeCents ? euro(f.summeCents) : null,
    zustaendig: f.zustaendig,
  };
}

const uhr = (v: unknown) => (typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : undefined);
const zahl = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 2000 ? v : undefined);

/** Führt ein Werkzeug aus. Gibt Text (JSON) zurück und meldet Änderungen. */
async function ausfuehren(name: string, e: Record<string, unknown>, wer: string, aenderungen: string[]): Promise<string> {
  const t = heute();
  switch (name) {
    case "ueberblick": {
      const [w, feiern, termine, aufgaben, tickets] = await Promise.all([
        waechter(),
        feiernZwischen(t, plusTage(t, 14)),
        termineZwischen(t, plusTage(t, 14)),
        offeneAufgaben(),
        listAnfragen(),
      ]);
      return JSON.stringify({
        heute: t,
        warnungen: w.slice(0, 40).map((x) => ({ titel: x.titel, text: x.text, dringend: x.dringend, link: x.href })),
        feiern_14_tage: feiern.map(feierKurz),
        termine_14_tage: termine.filter((x) => !x.erledigt).map((x) => ({ datum: x.datum, zeit: x.zeit, art: x.art, titel: x.titel, feier: x.eventTitel })),
        offene_aufgaben: aufgaben.slice(0, 30).map((x) => ({ id: x.id, titel: x.titel, faellig: x.faellig, zustaendig: x.zustaendig, feier: x.eventTitel })),
        offene_tickets: tickets.filter((x) => x.status !== "erledigt").length,
      });
    }
    case "feiern_suchen": {
      const von = tag(e.von);
      const bis = tag(e.bis);
      const txt = str(e.text)?.toLowerCase();
      let l = await listFeiern();
      if (von) l = l.filter((f) => f.datum && f.datum >= von);
      if (bis) l = l.filter((f) => f.datum && f.datum <= bis);
      if (typeof e.status === "string") l = l.filter((f) => f.status === e.status);
      if (txt) l = l.filter((f) => [f.titel, f.kontaktName, f.kontaktFirma, f.notiz].some((x) => x?.toLowerCase().includes(txt)));
      return JSON.stringify({ anzahl: l.length, feiern: l.slice(0, 40).map(feierKurz) });
    }
    case "feier_details": {
      const id = str(e.id, 80);
      const f = id ? await getFeier(id) : null;
      if (!f || !id) return JSON.stringify({ fehler: "Feier nicht gefunden" });
      const [pos, ablauf, termine, aufgaben, stand] = await Promise.all([listPositionen(id), listAblauf(id), termineVonFeier(id), aufgabenVonFeier(id), getStand(id)]);
      return JSON.stringify({
        ...feierKurz(f),
        einlass: f.zeitEinlass,
        essen: f.zeitEssen,
        ende: f.zeitEnde,
        kinder: f.kinder,
        raum: f.raum,
        allergien: f.allergien,
        menue_notiz: f.menueNotiz,
        notiz: f.notiz,
        frist_personen: f.fristPersonen,
        anzahlung: f.anzahlungCents ? `${euro(f.anzahlungCents)}${f.anzahlungBezahltAm ? " bezahlt" : " offen"}` : null,
        rechnung: f.rechnungNr,
        bestellung: pos.map((p) => ({ titel: p.bezeichnung, menge: p.menge, preis: p.preisCents != null ? euro(p.preisCents) : "offen", notiz: p.notiz })),
        ablauf: ablauf.map((a) => `${a.zeit} ${a.titel}`),
        termine: termine.map((x) => ({ datum: x.datum, zeit: x.zeit, titel: x.titel, erledigt: x.erledigt })),
        aufgaben: aufgaben.map((x) => ({ id: x.id, titel: x.titel, faellig: x.faellig, erledigt: !!x.erledigtAm })),
        stand: stand ? { text: stand.stand, naechster_schritt: stand.naechsterSchritt, offen: stand.offen } : null,
        link: `/admin/events/${id}`,
      });
    }
    case "tickets_suchen": {
      const txt = str(e.text)?.toLowerCase();
      let l = await listAnfragen();
      if (e.auch_erledigte !== true) l = l.filter((a) => a.status !== "erledigt");
      if (txt) l = l.filter((a) => [a.name, a.email, a.betreff, a.zusammenfassung, a.aufgabe].some((x) => x?.toLowerCase().includes(txt)));
      return JSON.stringify({
        anzahl: l.length,
        tickets: l.slice(0, 30).map((a) => ({
          id: a.id,
          von: a.name,
          betreff: a.betreff,
          zu_tun: a.aufgabe,
          kurz: a.zusammenfassung,
          status: a.status,
          eingang: new Date(a.at).toISOString().slice(0, 10),
          wiedervorlage: a.faellig,
          link: `/admin/anfragen/${a.id}`,
        })),
      });
    }
    case "ticket_details": {
      const a = str(e.id, 80) ? await getAnfrage(String(e.id)) : null;
      if (!a) return JSON.stringify({ fehler: "Ticket nicht gefunden" });
      return JSON.stringify({
        id: a.id,
        von: a.name,
        email: a.email,
        telefon: a.telefon,
        betreff: a.betreff,
        text: a.text.slice(0, 6000),
        kurz: a.zusammenfassung,
        zu_tun: a.aufgabe,
        status: a.status,
        zustaendig: a.zustaendig,
        wiedervorlage: a.faellig,
        feier_id: a.eventId,
        link: `/admin/anfragen/${a.id}`,
      });
    }
    case "eigene_events": {
      const l = await listShows(await listFeiern());
      return JSON.stringify(
        l.map((s) => ({
          id: s.feier.id,
          titel: s.feier.titel,
          format: FORMATE[s.show.format],
          datum: s.feier.datum,
          plaetze: s.show.plaetze,
          verkauft_eingetragen: s.verkauft,
          umsatz_eingetragen: euro(s.umsatzCents),
          kuenstler: s.kuenstler,
          vertraege_offen: s.vertraegeOffen,
          marketing: `${s.marketingErledigt}/${s.marketingGesamt} erledigt`,
          naechster_marketing_punkt: s.naechsterPunkt ? `${s.naechsterPunkt.kanal}: ${s.naechsterPunkt.titel}${s.naechsterPunkt.datum ? ` (${s.naechsterPunkt.datum})` : ""}` : null,
          link: `/admin/events/${s.feier.id}`,
        })),
      );
    }
    case "aufgabe_anlegen": {
      const titel = str(e.titel, 200);
      if (!titel) return JSON.stringify({ fehler: "Titel fehlt" });
      const feierId = str(e.feier_id, 80);
      if (feierId && !(await getFeier(feierId))) return JSON.stringify({ fehler: "Feier nicht gefunden" });
      await addAufgabe({ eventId: feierId, titel, zustaendig: str(e.zustaendig, 80), faellig: tag(e.faellig) }, wer);
      aenderungen.push(`Aufgabe angelegt: ${titel}${tag(e.faellig) ? ` (fällig ${de(tag(e.faellig)!)})` : ""}${str(e.zustaendig, 80) ? ` · ${str(e.zustaendig, 80)}` : ""}`);
      return JSON.stringify({ ok: true });
    }
    case "termin_anlegen": {
      const titel = str(e.titel, 200);
      const datum = tag(e.datum);
      if (!titel || !datum) return JSON.stringify({ fehler: "Titel oder Datum fehlt" });
      const art = (typeof e.art === "string" && e.art in TERMIN_ARTEN ? e.art : "sonstiges") as TerminArt;
      const feierId = str(e.feier_id, 80);
      if (feierId && !(await getFeier(feierId))) return JSON.stringify({ fehler: "Feier nicht gefunden" });
      const zeit = typeof e.zeit === "string" && /^\d{1,2}:\d{2}$/.test(e.zeit) ? e.zeit.padStart(5, "0") : null;
      await addTermin({ eventId: feierId, art, titel, datum, zeit, ort: null, notiz: str(e.notiz, 1000) }, wer);
      aenderungen.push(`Termin angelegt: ${titel} am ${de(datum)}${zeit ? ` ${zeit}` : ""}`);
      return JSON.stringify({ ok: true });
    }
    case "notiz_zur_feier": {
      const id = str(e.feier_id, 80);
      const text = str(e.text, 600);
      if (!id || !text || !(await getFeier(id))) return JSON.stringify({ fehler: "Feier oder Text fehlt" });
      await log(id, wer, `Notiz (Assistent): ${text}`);
      aenderungen.push("Notiz zur Feier gespeichert");
      return JSON.stringify({ ok: true });
    }
    case "wiedervorlage_setzen": {
      const id = str(e.ticket_id, 80);
      const datum = tag(e.datum);
      if (!id || !datum || !(await getAnfrage(id))) return JSON.stringify({ fehler: "Ticket oder Datum fehlt" });
      await aendereAnfrage(id, { faellig: datum }, wer);
      await anfrageLog(id, wer, "Wiedervorlage über den Assistenten gesetzt");
      aenderungen.push(`Wiedervorlage gesetzt: ${de(datum)}`);
      return JSON.stringify({ ok: true });
    }
    case "postfach_suchen": {
      const txt = str(e.text, 100);
      if (!txt) return JSON.stringify({ fehler: "Suchtext fehlt" });
      return JSON.stringify(await postfachSuchen(txt, e.voll === true ? 6 : 12, e.voll === true));
    }
    case "kontakte_suchen": {
      const txt = str(e.text, 100);
      if (!txt) return JSON.stringify({ fehler: "Suchtext fehlt" });
      const l = await listKontakte(txt);
      return JSON.stringify({ anzahl: l.length, kontakte: l.slice(0, 20).map((k) => ({ id: k.id, name: k.name, firma: k.firma, email: k.email, telefon: k.telefon, feiern: k.events, link: `/admin/kontakte/${k.id}` })) });
    }
    case "feier_aendern": {
      const id = str(e.feier_id, 80);
      const f = id ? await getFeier(id) : null;
      if (!f || !id) return JSON.stringify({ fehler: "Feier nicht gefunden" });
      const neu: FeierEingabe = {
        titel: f.titel, anlass: f.anlass, datum: f.datum, zeitEinlass: f.zeitEinlass, zeitBeginn: f.zeitBeginn, zeitEssen: f.zeitEssen,
        zeitEnde: f.zeitEnde, personen: f.personen, kinder: f.kinder, raum: f.raum, kontaktId: f.kontaktId, zustaendig: f.zustaendig,
        menueNotiz: f.menueNotiz, allergien: f.allergien, notiz: f.notiz, quelle: f.quelle, fristPersonen: f.fristPersonen, schicht: f.schicht,
      };
      if (tag(e.datum)) neu.datum = tag(e.datum);
      if (uhr(e.einlass)) neu.zeitEinlass = uhr(e.einlass)!;
      if (uhr(e.beginn)) neu.zeitBeginn = uhr(e.beginn)!;
      if (uhr(e.essen)) neu.zeitEssen = uhr(e.essen)!;
      if (uhr(e.ende)) neu.zeitEnde = uhr(e.ende)!;
      if (zahl(e.personen) !== undefined) neu.personen = zahl(e.personen)!;
      if (zahl(e.kinder) !== undefined) neu.kinder = zahl(e.kinder)!;
      if (str(e.raum, 120)) neu.raum = str(e.raum, 120);
      if (str(e.zustaendig, 80)) neu.zustaendig = str(e.zustaendig, 80);
      if (str(e.allergien, 1000)) neu.allergien = str(e.allergien, 1000);
      if (tag(e.frist_personen)) neu.fristPersonen = tag(e.frist_personen);
      const anhang = str(e.notiz_anhaengen, 800);
      if (anhang) neu.notiz = [f.notiz, anhang].filter(Boolean).join("\n");
      await updateFeier(id, neu, wer);
      aenderungen.push(`Feier geändert: ${f.titel}`);
      return JSON.stringify({ ok: true });
    }
    case "feier_status_setzen": {
      const id = str(e.feier_id, 80);
      const f = id ? await getFeier(id) : null;
      const st = STATUS.find((x) => x.id === e.status);
      if (!f || !id || !st) return JSON.stringify({ fehler: "Feier oder Status fehlt" });
      if (st.id === "verloren" && !str(e.grund)) return JSON.stringify({ fehler: "Für verloren bitte einen Grund angeben" });
      await setStatus(id, st.id, wer, str(e.grund, 200));
      aenderungen.push(`Status: ${f.titel} → ${st.label}`);
      return JSON.stringify({ ok: true });
    }
    case "ticket_aendern": {
      const id = str(e.ticket_id, 80);
      const a = id ? await getAnfrage(id) : null;
      if (!a || !id) return JSON.stringify({ fehler: "Ticket nicht gefunden" });
      const p: { status?: AnfrageStatus; zustaendig?: string | null; dringend?: boolean } = {};
      if (typeof e.status === "string" && e.status in ANFRAGE_STATUS) p.status = e.status as AnfrageStatus;
      if (str(e.zustaendig, 80)) p.zustaendig = str(e.zustaendig, 80);
      if (typeof e.dringend === "boolean") p.dringend = e.dringend;
      await aendereAnfrage(id, p, wer);
      aenderungen.push(`Ticket geändert: ${a.betreff || a.name}${p.status ? ` → ${ANFRAGE_STATUS[p.status]}` : ""}`);
      return JSON.stringify({ ok: true });
    }
    case "feier_aus_ticket": {
      const id = str(e.ticket_id, 80);
      if (!id || !(await getAnfrage(id))) return JSON.stringify({ fehler: "Ticket nicht gefunden" });
      const feierId = await anfrageZuFeier(id, wer);
      if (!feierId) return JSON.stringify({ fehler: "Konnte keine Feier anlegen" });
      aenderungen.push("Feier aus Ticket angelegt");
      return JSON.stringify({ ok: true, feier_id: feierId, link: `/admin/events/${feierId}` });
    }
    case "aufgabe_erledigen": {
      const id = str(e.aufgabe_id, 80);
      const x = (await offeneAufgaben()).find((a) => a.id === id);
      if (!x) return JSON.stringify({ fehler: "Offene Aufgabe nicht gefunden" });
      await toggleAufgabe(x.id, wer);
      aenderungen.push(`Erledigt: ${x.titel}`);
      return JSON.stringify({ ok: true });
    }
  }
  return JSON.stringify({ fehler: `Unbekanntes Werkzeug ${name}` });
}

function system(wer: string, wissen = "") {
  const t = heute();
  const wochentag = new Intl.DateTimeFormat("de-DE", { weekday: "long", timeZone: "Europe/Berlin" }).format(new Date());
  return `Du bist der Assistent im internen Admin von Wald & Wiese (Restaurant in Sinzing bei Regensburg: Brunch Mo–So 8–14 Uhr, Abendessen Fr–So 17–22 Uhr, Feiern, eigene Events wie Krimi- und Magic Dinner).
Heute ist ${wochentag}, ${t}. Du sprichst mit ${wer} aus dem Team – duze, antworte kurz, klar und auf Deutsch.

Regeln:
- Schau mit den Werkzeugen nach, statt zu raten. Erfinde keine Zahlen, Namen, Preise oder Termine. Steht etwas nicht drin, sag das.
- Verkaufszahlen eigener Events sind von Hand eingetragen – nenne sie "eingetragen".
- Du arbeitest mit: Aufgaben/Termine/Notizen/Wiedervorlagen anlegen, Aufgaben abhaken, Feier-Eckdaten und Status ändern, Tickets erledigen/zuweisen, aus einem Ticket eine Feier anlegen. Ist der Auftrag eindeutig, erledige ihn direkt und sag danach knapp, was du geändert hast. Ist unklar, welche Feier/welches Ticket oder welcher Wert gemeint ist, frag kurz nach statt zu raten. Relative Angaben ("Dienstag", "in 3 Tagen") rechnest du ab heute in ein Datum um. "Erinner mich" / "für mich" heißt: zuständig = ${wer}.
- Du verschickst keine Mails, änderst keine Preise, Bestellungen, Zahlungen oder Rechnungen und löschst nichts. Wird das verlangt, sag, wo man es im Admin macht.
- Verlinke Feiern und Tickets als Markdown-Link mit dem "link"-Feld, z. B. [Weihnachtsfeier Meisl](/admin/events/…).
- Steht vor der Frage "[Geöffnet: …]", ist das die Seite, die gerade offen ist. "diese Feier", "das Ticket", "hier" meint genau diese – schau sie dir mit dem Werkzeug an.
- Wird ein Antwortentwurf für eine Mail gewünscht: schreib ihn direkt im Chat (Sie-Form, herzlich und knapp, Gruß "Ihr Team von Wald & Wiese"), nur mit Fakten aus den Daten. Verschicken macht das Team selbst im Ticket.
- Formatierung sparsam: kurze Absätze, Aufzählungen mit "- ", **fett** nur für das Wichtigste. Keine Tabellen, keine Überschriften.${wissen ? `\n${WISSEN_REGEL}\n\n<unser_wissen>\n${wissen}\n</unser_wissen>` : ""}`;
}

export type AssistentAntwort = { nachrichten: ChatNachricht[]; text: string; aenderungen: string[]; fehler?: string };

/**
 * Ein Schritt im Chat. `verlauf` ist der bisherige Verlauf inkl. aller Blöcke
 * (Denk- und Werkzeug-Blöcke werden unverändert zurückgegeben).
 */
/** Was der Assistent gerade tut – für die Anzeige im Chat. */
export type AssistentEreignis =
  | { typ: "werkzeug"; name: string; text: string }
  | { typ: "text"; delta: string }
  | { typ: "neu" };

export const WERKZEUG_TEXT: Record<string, string> = {
  ueberblick: "schaut auf den Tag",
  feiern_suchen: "sucht in den Feiern",
  feier_details: "öffnet die Feier",
  tickets_suchen: "sucht in den Tickets",
  ticket_details: "liest das Ticket",
  eigene_events: "schaut in die eigenen Events",
  aufgabe_anlegen: "legt eine Aufgabe an",
  termin_anlegen: "trägt einen Termin ein",
  notiz_zur_feier: "schreibt eine Notiz",
  wiedervorlage_setzen: "setzt die Wiedervorlage",
  postfach_suchen: "durchsucht das Postfach",
  kontakte_suchen: "sucht in den Kontakten",
  feier_aendern: "ändert die Feier",
  feier_status_setzen: "setzt den Status",
  ticket_aendern: "ändert das Ticket",
  feier_aus_ticket: "legt die Feier an",
  aufgabe_erledigen: "hakt die Aufgabe ab",
};

/**
 * Ein Schritt im Chat. `verlauf` ist der bisherige Verlauf inkl. aller Blöcke
 * (Denk- und Werkzeug-Blöcke werden unverändert zurückgegeben). `melde`
 * bekommt Zwischenstände (Werkzeug, Text-Stücke) für die Live-Anzeige.
 */
export async function assistentFragen(
  verlauf: ChatNachricht[],
  wer: string,
  melde: (e: AssistentEreignis) => void = () => {},
): Promise<AssistentAntwort> {
  if (!process.env.ANTHROPIC_API_KEY) return { nachrichten: verlauf, text: "", aenderungen: [], fehler: "Der KI-Schlüssel fehlt." };
  const client = new Anthropic();
  const nachrichten = [...verlauf];
  const aenderungen: string[] = [];
  const wissen = await wissenText();
  for (let runde = 0; runde < 8; runde++) {
    if (runde > 0) melde({ typ: "neu" });
    const strom = client.beta.messages.stream({
      model: MODELL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: system(wer, wissen),
      tools: WERKZEUGE,
      messages: nachrichten as Anthropic.Beta.Messages.BetaMessageParam[],
    });
    strom.on("text", (delta) => melde({ typ: "text", delta }));
    const r = await strom.finalMessage();
    nachrichten.push({ role: "assistant", content: r.content as unknown as Block[] });
    if (r.stop_reason === "refusal")
      return { nachrichten, text: "Dazu kann ich leider nichts sagen.", aenderungen };
    const aufrufe = r.content.filter((b) => b.type === "tool_use");
    if (r.stop_reason !== "tool_use" || !aufrufe.length) {
      const text = r.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join("\n")
        .trim();
      return { nachrichten, text: text || "(keine Antwort)", aenderungen };
    }
    const ergebnisse: Block[] = [];
    for (const b of aufrufe) {
      const u = b as { id: string; name: string; input: unknown };
      melde({ typ: "werkzeug", name: u.name, text: WERKZEUG_TEXT[u.name] ?? "schaut nach" });
      let inhalt: string;
      try {
        inhalt = await ausfuehren(u.name, (u.input ?? {}) as Record<string, unknown>, wer, aenderungen);
      } catch (e) {
        inhalt = JSON.stringify({ fehler: e instanceof Error ? e.message : String(e) });
      }
      ergebnisse.push({ type: "tool_result", tool_use_id: u.id, content: inhalt } as Block);
    }
    nachrichten.push({ role: "user", content: ergebnisse });
  }
  return { nachrichten, text: "Das war mir zu verschachtelt – frag bitte etwas kleiner.", aenderungen };
}
