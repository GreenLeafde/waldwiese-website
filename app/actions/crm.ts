"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireInhaber, requireViewer } from "@/lib/admin-auth";
import {
  ANLAESSE,
  POSITION_ARTEN,
  ROLLEN,
  STATUS,
  TERMIN_ARTEN,
  addAblauf,
  addAufgabe,
  addPosition,
  addTermin,
  createFeier,
  createKontakt,
  deleteAblauf,
  deleteAufgabe,
  deleteFeier,
  deletePosition,
  deleteTermin,
  listExtras,
  log,
  saveExtra,
  setExtraAktiv,
  setGeld,
  setStatus,
  suche,
  toggleAufgabe,
  toggleTermin,
  updateFeier,
  updateKontakt,
  type Anlass,
  type FeierEingabe,
  type KontaktEingabe,
  type PositionArt,
  type Rolle,
  type Status,
  type TerminArt,
  type Treffer,
} from "@/lib/crm";
import {
  createUser,
  setUserAktiv,
  setUserPasswort,
  setUserRolle,
} from "@/lib/crm-users";

import { SCHICHTEN, type Schicht } from "@/lib/konditionen";
import {
  AKTIONEN,
  ANFRAGE_STATUS,
  aendereAnfrage,
  addAnfrage,
  setAktion,
  type Aktion,
  anfrageLog,
  anfrageZuFeier,
  antwortSenden,
  feierAnfragenAnlegen,
  getAnfrage,
  ordneFeierZu,
  setAnfrageStatus,
  setEntwurf,
  statusFuerViele,
  type AnfrageStatus,
} from "@/lib/crm-anfragen";
import { getFeier as feierLaden, listAblauf as ablaufLaden, listPositionen as positionenLaden } from "@/lib/crm";
import {
  KATEGORIEN,
  anfragenEinordnen,
  entwurfUeberarbeiten,
  postfachAbrufen,
  anhaengeNachtragen,
  rechnungAuslesen,
  rechnungenAuslesen,
  aufgabenBewerten,
} from "@/lib/crm-postfach";
import { standErstellen, staendeAktualisieren } from "@/lib/crm-stand";
import { aendereZahlung, ibanNormal, setZahlungStatus, verwerfeOffeneZuAnhang, type ZahlArt, type ZahlStatus } from "@/lib/crm-zahlungen";
import { addDatei, deleteDatei, sendeMail } from "@/lib/crm-post";
import { GAENGE, gerichtName, gerichtVon, menueText } from "@/lib/karte";

export type FormState = { error: string; ok?: string };

/* ------------------------------- Helfer --------------------------------- */

const s = (f: FormData, k: string, max = 500): string | null => {
  const v = String(f.get(k) ?? "").trim().slice(0, max);
  return v ? v : null;
};
const datum = (f: FormData, k: string): string | null => {
  const v = s(f, k);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
const zeit = (f: FormData, k: string): string | null => {
  const v = s(f, k);
  return v && /^\d{2}:\d{2}$/.test(v) ? v : null;
};
const ganz = (f: FormData, k: string): number | null => {
  const v = s(f, k);
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < 100000 ? n : null;
};
/** "12,50" oder "12.50" → 1250 Cent. Leer bleibt leer (Preis noch offen). */
const cents = (f: FormData, k: string): number | null => {
  const v = s(f, k);
  if (!v) return null;
  const roh = v.replace(/[^\d.,]/g, "");
  const wert = Number(roh.includes(",") ? roh.replace(/\./g, "").replace(",", ".") : roh);
  return Number.isFinite(wert) && wert >= 0 ? Math.round(wert * 100) : null;
};
const dezimal = (f: FormData, k: string): number => {
  const n = Number(String(f.get(k) ?? "1").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 1;
};

function neu(pfad: string) {
  revalidatePath("/admin", "layout");
  redirect(pfad);
}

/* ------------------------------- Kontakte ------------------------------- */

function kontaktAus(f: FormData): KontaktEingabe | string {
  const name = s(f, "name", 120);
  if (!name) return "Der Kontakt braucht einen Namen.";
  return {
    name,
    firma: s(f, "firma", 160),
    email: s(f, "email", 200),
    telefon: s(f, "telefon", 60),
    adresse: s(f, "adresse", 400),
    notiz: s(f, "notiz", 4000),
  };
}

export async function kontaktSpeichern(_p: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const e = kontaktAus(f);
  if (typeof e === "string") return { error: e };
  const id = s(f, "id");
  if (id) {
    await updateKontakt(id, e);
    revalidatePath("/admin", "layout");
    return { error: "", ok: "Gespeichert." };
  }
  const neuId = await createKontakt(e);
  neu(`/admin/kontakte/${neuId}`);
  return { error: "" };
}

/* -------------------------------- Feiern -------------------------------- */

function feierAus(f: FormData): FeierEingabe | string {
  const titel = s(f, "titel", 160);
  if (!titel) return "Die Feier braucht einen Titel.";
  const anlass = (s(f, "anlass") ?? "sonstiges") as Anlass;
  if (!(anlass in ANLAESSE)) return "Unbekannter Anlass.";
  return {
    titel,
    anlass,
    datum: datum(f, "datum"),
    zeitEinlass: zeit(f, "zeitEinlass"),
    zeitBeginn: zeit(f, "zeitBeginn"),
    zeitEssen: zeit(f, "zeitEssen"),
    zeitEnde: zeit(f, "zeitEnde"),
    personen: ganz(f, "personen"),
    kinder: ganz(f, "kinder"),
    raum: s(f, "raum", 120),
    kontaktId: s(f, "kontaktId"),
    zustaendig: s(f, "zustaendig", 80),
    menueNotiz: s(f, "menueNotiz", 4000),
    allergien: s(f, "allergien", 2000),
    notiz: s(f, "notiz", 6000),
    quelle: s(f, "quelle", 80),
    fristPersonen: datum(f, "fristPersonen"),
    schicht: (() => {
      const x = s(f, "schicht");
      return x && x in SCHICHTEN ? (x as Schicht) : null;
    })(),
  };
}

export async function feierAnlegen(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const e = feierAus(f);
  if (typeof e === "string") return { error: e };

  // Neuer Kontakt direkt im selben Formular.
  if (!e.kontaktId) {
    const name = s(f, "kontaktName", 120);
    if (name) {
      e.kontaktId = await createKontakt({
        name,
        firma: s(f, "kontaktFirma", 160),
        email: s(f, "kontaktEmail", 200),
        telefon: s(f, "kontaktTelefon", 60),
        adresse: null,
        notiz: null,
      });
    }
  }
  const id = await createFeier(e, sess.name);
  neu(`/admin/events/${id}`);
  return { error: "" };
}

export async function feierSpeichern(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return { error: "Feier nicht gefunden." };
  const e = feierAus(f);
  if (typeof e === "string") return { error: e };
  await updateFeier(id, e, sess.name);
  revalidatePath("/admin", "layout");
  return { error: "", ok: "Gespeichert." };
}

export async function statusSetzen(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  const status = s(f, "status") as Status | null;
  if (!id || !status || !STATUS.some((x) => x.id === status)) return;
  await setStatus(id, status, sess.name, s(f, "grund", 300));
  revalidatePath("/admin", "layout");
}

/** Fuer Drag & Drop in der Pipeline. */
export async function statusZiehen(id: string, status: string): Promise<void> {
  const sess = await requireAdmin();
  if (!STATUS.some((x) => x.id === status)) return;
  await setStatus(id, status as Status, sess.name);
  revalidatePath("/admin", "layout");
}

export async function geldSpeichern(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return { error: "Feier nicht gefunden." };
  await setGeld(
    id,
    {
      anzahlungCents: cents(f, "anzahlung"),
      bezahltAm: datum(f, "bezahltAm"),
      rechnungNr: s(f, "rechnungNr", 40),
      rechnungDatum: datum(f, "rechnungDatum"),
      zahlungshinweis: s(f, "zahlungshinweis", 600),
    },
    sess.name,
  );
  revalidatePath("/admin", "layout");
  return { error: "", ok: "Gespeichert." };
}

export async function feierLoeschen(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  // Schutz gegen Fehlklick: Der Titel muss abgetippt werden.
  if (!id || s(f, "bestaetigung") !== "LÖSCHEN") return;
  await deleteFeier(id);
  neu("/admin/events");
}

export async function notizAnhaengen(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  const text = s(f, "text", 600);
  if (!id || !text) return;
  await log(id, sess.name, `Notiz: ${text}`);
  revalidatePath(`/admin/events/${id}`);
}

/* ----------------------- Ablauf / Bestellung / … ------------------------ */

export async function ablaufHinzu(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "eventId");
  const z = zeit(f, "zeit");
  const titel = s(f, "titel", 160);
  if (!id || !z || !titel) return;
  await addAblauf(id, { zeit: z, titel, notiz: s(f, "notiz", 400) }, sess.name);
  revalidatePath(`/admin/events/${id}`);
}

export async function ablaufWeg(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "eventId");
  const pid = s(f, "id");
  if (!id || !pid) return;
  await deleteAblauf(id, pid, sess.name);
  revalidatePath(`/admin/events/${id}`);
}

export async function positionHinzu(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "eventId");
  if (!id) return;

  // Entweder aus dem Katalog …
  const extraId = s(f, "extraId");
  if (extraId) {
    const extra = (await listExtras()).find((x) => x.id === extraId);
    if (!extra) return;
    await addPosition(
      id,
      {
        art: extra.art,
        bezeichnung: extra.name,
        menge: dezimal(f, "menge"),
        einheit: extra.einheit,
        preisCents: extra.preisCents,
        ust: extra.ust,
        notiz: s(f, "notiz", 400),
      },
      sess.name,
    );
  } else {
    // … oder frei eingetragen.
    const art = (s(f, "art") ?? "menue") as PositionArt;
    const bezeichnung = s(f, "bezeichnung", 200);
    if (!bezeichnung || !(art in POSITION_ARTEN)) return;
    const ust = Number(s(f, "ust") ?? (art === "menue" ? 7 : 19));
    await addPosition(
      id,
      {
        art,
        bezeichnung,
        menge: dezimal(f, "menge"),
        einheit: s(f, "einheit", 30),
        preisCents: cents(f, "preis"),
        ust: ust === 7 ? 7 : 19,
        notiz: s(f, "notiz", 400),
      },
      sess.name,
    );
  }
  revalidatePath(`/admin/events/${id}`);
}

export async function positionWeg(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "eventId");
  const pid = s(f, "id");
  if (!id || !pid) return;
  await deletePosition(id, pid, sess.name);
  revalidatePath(`/admin/events/${id}`);
}

export async function terminHinzu(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const art = (s(f, "art") ?? "besprechung") as TerminArt;
  const titel = s(f, "titel", 160);
  const d = datum(f, "datum");
  if (!titel || !d || !(art in TERMIN_ARTEN)) return;
  await addTermin(
    {
      eventId: s(f, "eventId"),
      art,
      titel,
      datum: d,
      zeit: zeit(f, "zeit"),
      ort: s(f, "ort", 120),
      notiz: s(f, "notiz", 600),
    },
    sess.name,
  );
  revalidatePath("/admin", "layout");
}

export async function terminUmschalten(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (id) await toggleTermin(id);
  revalidatePath("/admin", "layout");
}

export async function terminWeg(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (id) await deleteTermin(id);
  revalidatePath("/admin", "layout");
}

export async function aufgabeHinzu(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const titel = s(f, "titel", 200);
  if (!titel) return;
  await addAufgabe(
    {
      eventId: s(f, "eventId"),
      titel,
      zustaendig: s(f, "zustaendig", 80),
      faellig: datum(f, "faellig"),
    },
    sess.name,
  );
  revalidatePath("/admin", "layout");
}

export async function aufgabeUmschalten(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (id) await toggleAufgabe(id, sess.name);
  revalidatePath("/admin", "layout");
}

export async function aufgabeWeg(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (id) await deleteAufgabe(id);
  revalidatePath("/admin", "layout");
}

/* -------------------------------- Katalog ------------------------------- */

export async function extraSpeichern(f: FormData): Promise<void> {
  await requireAdmin();
  const name = s(f, "name", 160);
  const art = (s(f, "art") ?? "extra") as PositionArt;
  if (!name || !(art in POSITION_ARTEN)) return;
  await saveExtra(
    {
      name,
      art,
      einheit: s(f, "einheit", 30),
      preisCents: cents(f, "preis"),
      ust: s(f, "ust") === "7" ? 7 : 19,
    },
    s(f, "id") ?? undefined,
  );
  revalidatePath("/admin/katalog");
}

export async function extraAktiv(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (id) await setExtraAktiv(id, s(f, "aktiv") === "1");
  revalidatePath("/admin/katalog");
}

/* -------------------------------- Zugänge ------------------------------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export async function zugangAnlegen(_p: FormState, f: FormData): Promise<FormState> {
  await requireInhaber();
  const name = s(f, "name", 80);
  const email = s(f, "email", 200);
  const rolle = (s(f, "rolle") ?? "team") as Rolle;
  const passwort = String(f.get("passwort") ?? "");
  if (!name) return { error: "Bitte einen Namen eintragen." };
  if (!email || !EMAIL_RE.test(email)) return { error: "Bitte eine gültige E-Mail eintragen." };
  if (!(rolle in ROLLEN)) return { error: "Unbekannte Rolle." };
  if (passwort.length < 10) return { error: "Das Passwort braucht mindestens 10 Zeichen." };
  const fehler = await createUser({ name, email, rolle, passwort });
  if (fehler) return { error: fehler };
  revalidatePath("/admin/zugaenge");
  return { error: "", ok: `Zugang für ${name} angelegt.` };
}

export async function zugangAendern(f: FormData): Promise<void> {
  const sess = await requireInhaber();
  const id = s(f, "id");
  if (!id) return;
  const aktion = s(f, "aktion") ?? "";
  // Sich selbst nicht aussperren oder herabstufen.
  if (id === sess.uid && aktion !== "passwort") return;
  if (aktion === "aktiv") await setUserAktiv(id, s(f, "wert") === "1");
  if (aktion === "rolle") {
    const rolle = s(f, "wert") as Rolle | null;
    if (rolle && rolle in ROLLEN) await setUserRolle(id, rolle);
  }
  if (aktion === "passwort") {
    const pw = String(f.get("passwort") ?? "");
    if (pw.length >= 10) await setUserPasswort(id, pw);
  }
  revalidatePath("/admin/zugaenge");
}

/* --------------------------------- Suche -------------------------------- */

export async function sucheAction(begriff: string): Promise<Treffer[]> {
  const sess = await requireViewer();
  const treffer = await suche(String(begriff).slice(0, 80));
  // Die Küche sieht Feiern, aber keine Kontaktdaten.
  return sess.rolle === "kueche" ? treffer.filter((x) => x.art === "feier") : treffer;
}

/* --------------------------- Dateien & Mails ---------------------------- */

export async function dateiHochladen(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const eventId = s(f, "eventId");
  const file = f.get("datei");
  if (!eventId || !(file instanceof File)) return { error: "Bitte eine Datei auswählen." };
  const fehler = await addDatei(eventId, file, sess.name);
  if (fehler) return { error: fehler };
  revalidatePath(`/admin/events/${eventId}`);
  return { error: "", ok: "Abgelegt." };
}

export async function dateiWeg(f: FormData) {
  const sess = await requireAdmin();
  const eventId = s(f, "eventId");
  const id = s(f, "id");
  if (!eventId || !id) return;
  await deleteDatei(eventId, id, sess.name);
  revalidatePath(`/admin/events/${eventId}`);
}

export async function mailSenden(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const eventId = s(f, "eventId");
  if (!eventId) return { error: "Feier fehlt." };
  if (f.get("sicher") !== "on") return { error: "Bitte das Häkchen „Jetzt wirklich senden“ setzen." };
  const fehler = await sendeMail(
    eventId,
    {
      an: s(f, "an", 200) ?? "",
      betreff: s(f, "betreff", 200) ?? "",
      text: String(f.get("text") ?? "").slice(0, 8000),
      dateiIds: f.getAll("anhang").map(String),
    },
    sess.name,
  );
  if (fehler) return { error: fehler };
  revalidatePath(`/admin/events/${eventId}`);
  return { error: "", ok: "Gesendet. Eine Kopie liegt im Postfach." };
}

/* ------------------------------- Anfragen ------------------------------- */

export async function anfrageErledigt(f: FormData) {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return;
  const st = s(f, "status");
  await setAnfrageStatus(id, st && st in ANFRAGE_STATUS ? (st as AnfrageStatus) : "erledigt", sess.name);
  revalidatePath("/admin/anfragen", "layout");
}

export async function anfrageAlsFeier(f: FormData) {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return;
  const eventId = await anfrageZuFeier(id, sess.name);
  revalidatePath("/admin/anfragen");
  if (eventId) redirect(`/admin/events/${eventId}`);
}

export async function postfachAktualisieren(_p: FormState): Promise<FormState> {
  await requireAdmin();
  // Von Hand: die letzten 14 Tage, bis zu 30 Mails einordnen.
  const abruf = await postfachAbrufen(14);
  const ki = await anfragenEinordnen(30);
  const re = await rechnungenAuslesen(8);
  const bw = await aufgabenBewerten(40);
  await staendeAktualisieren(6);
  revalidatePath("/admin", "layout");
  const fehler = [abruf.fehler, ki.fehler, re.fehler, bw.fehler].filter(Boolean).join(" ");
  return {
    error: fehler,
    ok: `${abruf.neu} neue Mail(s) geholt, ${ki.eingeordnet} eingeordnet${re.gelesen ? `, ${re.gelesen} Rechnung(en) ausgelesen` : ""}.`,
  };
}

export async function anfrageBeantworten(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return { error: "Anfrage fehlt." };
  if (f.get("sicher") !== "on") return { error: "Bitte das Häkchen „Jetzt wirklich senden“ setzen." };
  const fehler = await antwortSenden(
    id,
    { an: s(f, "an", 200) ?? "", betreff: s(f, "betreff", 200) ?? "", text: s(f, "text", 20000) ?? "" },
    sess.name,
  );
  if (fehler) return { error: fehler };
  if (f.get("erledigen") === "1") await setAnfrageStatus(id, "erledigt", sess.name);
  revalidatePath("/admin/anfragen");
  return { error: "", ok: "Gesendet." };
}

export async function alleFeierAnfragenAnlegen() {
  const sess = await requireAdmin();
  await feierAnfragenAnlegen(sess.name);
  revalidatePath("/admin/anfragen");
  revalidatePath("/admin/events");
  revalidatePath("/admin");
}

// ---------- Tickets (Anfragen) ----------

export type TicketFeld = "status" | "kategorie" | "zustaendig" | "dringend" | "faellig";

/** Eine Eigenschaft direkt aus Liste oder Detailseite aendern. */
export async function ticketAendern(id: string, feld: TicketFeld, wert: string): Promise<void> {
  const sess = await requireAdmin();
  const w = wert.trim();
  if (feld === "status") {
    if (!(w in ANFRAGE_STATUS)) return;
    await aendereAnfrage(id, { status: w as AnfrageStatus }, sess.name);
  } else if (feld === "kategorie") {
    if (!(w in KATEGORIEN)) return;
    await aendereAnfrage(id, { kategorie: w }, sess.name);
  } else if (feld === "zustaendig") {
    await aendereAnfrage(id, { zustaendig: w.slice(0, 80) || null }, sess.name);
  } else if (feld === "dringend") {
    await aendereAnfrage(id, { dringend: w === "1" }, sess.name);
  } else if (feld === "faellig") {
    await aendereAnfrage(id, { faellig: /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : null }, sess.name);
  }
  revalidatePath("/admin/anfragen", "layout");
}

export async function ticketsStatus(ids: string[], status: string): Promise<void> {
  const sess = await requireAdmin();
  if (!(status in ANFRAGE_STATUS) || !Array.isArray(ids)) return;
  await statusFuerViele(ids.filter((x) => typeof x === "string"), status as AnfrageStatus, sess.name);
  revalidatePath("/admin/anfragen", "layout");
}

export async function ticketNotiz(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  const text = s(f, "text", 4000);
  if (!id || !text) return;
  await anfrageLog(id, sess.name, text, "notiz");
  revalidatePath(`/admin/anfragen/${id}`);
}

export async function ticketFeierZuordnen(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return;
  const eventId = s(f, "eventId");
  await ordneFeierZu(id, eventId && eventId !== "-" ? eventId : null, sess.name);
  revalidatePath("/admin/anfragen", "layout");
}

/** KI schreibt oder ueberarbeitet den Antwortentwurf. */
export async function ticketEntwurfKi(
  id: string,
  bisher: string,
  anweisung: string,
): Promise<{ text?: string; error?: string }> {
  const sess = await requireAdmin();
  const a = await getAnfrage(id);
  if (!a) return { error: "Ticket nicht gefunden." };
  let kontext = "";
  if (a.eventId) {
    const [f, pos, abl] = await Promise.all([feierLaden(a.eventId), positionenLaden(a.eventId), ablaufLaden(a.eventId)]);
    if (f)
      kontext = [
        `Feier: ${f.titel}, Datum ${f.datum ?? "offen"}, ${f.personen ?? "?"} Personen, Status ${f.status}`,
        ...pos.map((p) => `- ${p.menge} × ${p.bezeichnung}${p.preisCents != null ? ` (${(p.preisCents / 100).toFixed(2)} €)` : ""}${p.notiz ? ` – ${p.notiz}` : ""}`),
        ...abl.map((x) => `- ${x.zeit} ${x.titel}${x.notiz ? ` – ${x.notiz}` : ""}`),
      ].join("\n");
  }
  const r = await entwurfUeberarbeiten(a, bisher.slice(0, 8000), anweisung.slice(0, 1000), kontext);
  if ("fehler" in r) return { error: r.fehler };
  await setEntwurf(id, r.text);
  await anfrageLog(id, sess.name, anweisung ? `KI-Entwurf überarbeitet: „${anweisung.slice(0, 120)}“` : "KI-Entwurf neu geschrieben");
  return { text: r.text };
}

/** Erledigt setzen und direkt zum naechsten Ticket springen. */
export async function ticketErledigtWeiter(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return;
  await setAnfrageStatus(id, "erledigt", sess.name);
  revalidatePath("/admin/anfragen", "layout");
  const weiter = s(f, "weiter", 600);
  redirect(weiter && weiter.startsWith("/admin/anfragen") ? weiter : "/admin/anfragen");
}

// ---------- Zahlungen ----------

export async function zahlungStatus(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  const status = s(f, "status") as ZahlStatus | null;
  const art = (s(f, "art") as ZahlArt | null) ?? null;
  if (!id || !status || !["offen", "bezahlt", "erledigt"].includes(status)) return;
  if (art && !["ueberweisung", "lastschrift", "bereits_bezahlt", "keine"].includes(art)) return;
  await setZahlungStatus(id, status, art, sess.name);
  revalidatePath("/admin", "layout");
}

export async function zahlungKorrigieren(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const id = s(f, "id");
  if (!id) return { error: "Zahlung fehlt." };
  const ibanRoh = s(f, "iban", 60);
  const iban = ibanRoh ? ibanNormal(ibanRoh) : null;
  if (ibanRoh && !iban) return { error: "Die IBAN sieht nicht gültig aus." };
  const betragRoh = s(f, "betrag", 20);
  const betrag = betragRoh ? Number(betragRoh.replace(/\./g, "").replace(",", ".")) : null;
  if (betragRoh && (betrag == null || !Number.isFinite(betrag))) return { error: "Betrag bitte als Zahl, z. B. 123,45." };
  const faellig = s(f, "faellig", 10);
  await aendereZahlung(
    id,
    {
      empfaenger: s(f, "empfaenger", 70),
      iban,
      bic: s(f, "bic", 11)?.replace(/\s+/g, "").toUpperCase() ?? null,
      betragCents: betrag != null ? Math.round(betrag * 100) : null,
      faellig: faellig && /^\d{4}-\d{2}-\d{2}$/.test(faellig) ? faellig : null,
      zweck: s(f, "zweck", 140),
    },
    sess.name,
  );
  revalidatePath("/admin", "layout");
  return { error: "", ok: "Gespeichert." };
}

export async function rechnungNeuAuslesen(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const anfrageId = s(f, "anfrageId");
  const anhangId = s(f, "anhangId");
  if (!anfrageId || !anhangId) return;
  await verwerfeOffeneZuAnhang(anhangId);
  await rechnungAuslesen(anfrageId, anhangId, sess.name);
  revalidatePath("/admin", "layout");
}

/** Holt Anhaenge der letzten 45 Tage nach und liest offene Rechnungen aus. */
export async function rechnungenNachladen(_p: FormState): Promise<FormState> {
  await requireAdmin();
  const abruf = await postfachAbrufen(45);
  await anhaengeNachtragen(60, 40);
  const ki = await anfragenEinordnen(20);
  const re = await rechnungenAuslesen(12);
  revalidatePath("/admin", "layout");
  const fehler = [abruf.fehler, ki.fehler, re.fehler].filter(Boolean).join(" ");
  return { error: fehler, ok: `${abruf.anhaenge ?? 0} Anhang/Anhänge gespeichert, ${re.gelesen} Rechnung(en) ausgelesen.` };
}

/** Ticket von Hand anlegen (Anruf, Gespräch vor Ort, Notiz). */
export async function ticketNeu(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const name = s(f, "name", 120);
  const worum = s(f, "worum", 200);
  if (!name || !worum) return;
  const email = (s(f, "email", 200) ?? "").toLowerCase() || null;
  const telefon = s(f, "telefon", 60) || null;
  const wie = s(f, "wie", 40) || "Telefon";
  const text = s(f, "text", 8000);
  const id = await addAnfrage({ quelle: wie, name, email, telefon, betreff: worum, text: text || worum });
  const art = s(f, "art") ?? "";
  const aenderung: Parameters<typeof aendereAnfrage>[1] = { status: "in_arbeit", zustaendig: sess.name !== "Team" ? sess.name : null };
  if (art in KATEGORIEN) aenderung.kategorie = art;
  if (s(f, "dringend") === "1") aenderung.dringend = true;
  await aendereAnfrage(id, aenderung, sess.name);
  const aktion = s(f, "aktion") ?? "";
  await setAktion(id, (aktion in AKTIONEN ? aktion : "antworten") as Aktion, s(f, "aufgabe", 120) || null, sess.name);
  await anfrageLog(id, sess.name, `Ticket angelegt (${wie})`);
  revalidatePath("/admin/anfragen", "layout");
  redirect(`/admin/anfragen/${id}`);
}

/** „Was ist zu tun“ von Hand setzen (z. B. Ablegen = nur Info). */
export async function ticketAktion(id: string, aktion: string): Promise<void> {
  const sess = await requireAdmin();
  if (!(aktion in AKTIONEN)) return;
  await setAktion(id, aktion as Aktion, null, sess.name);
  if (aktion !== "info") await setAnfrageStatus(id, "offen", sess.name);
  revalidatePath("/admin", "layout");
}

export async function feierStandAktualisieren(f: FormData): Promise<void> {
  await requireAdmin();
  const id = s(f, "id");
  if (!id) return;
  await standErstellen(id);
  revalidatePath("/admin", "layout");
}

/* ---------------------------- Menü-Rechner ----------------------------- */

/**
 * Übernimmt den Menü-Rechner in die Bestellung: entweder ein Menü als eine
 * Position (Preis pro Person × Personen, Gänge als Hinweis für die Küche)
 * oder einzelne Gerichte nach Karte mit Kartenpreis.
 */
export async function karteUebernehmen(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const id = s(f, "eventId");
  if (!id) return;
  let daten: unknown;
  try {
    daten = JSON.parse(String(f.get("daten") ?? ""));
  } catch {
    return;
  }
  const d = daten as {
    modus?: string;
    titel?: string;
    preisCents?: number;
    personen?: number;
    gaenge?: Array<{ gang: string; wahl: Array<{ id: string; v: number; anzahl: number | null }> }>;
    posten?: Array<{ id: string; v: number; menge: number }>;
  };

  if (d.modus === "menue") {
    const gaenge = (d.gaenge ?? [])
      .filter((g) => g.gang in GAENGE)
      .map((g) => ({
        gang: g.gang as keyof typeof GAENGE,
        wahl: (g.wahl ?? [])
          .filter((w) => gerichtVon(String(w.id))?.varianten[Number(w.v)])
          .slice(0, 12)
          .map((w) => ({
            id: String(w.id),
            v: Number(w.v),
            anzahl: w.anzahl == null || !Number.isFinite(Number(w.anzahl)) ? null : Math.max(0, Math.round(Number(w.anzahl))),
          })),
      }))
      .filter((g) => g.wahl.length);
    if (!gaenge.length) return;
    const preis = Math.round(Number(d.preisCents));
    const personen = Math.round(Number(d.personen));
    if (!Number.isFinite(preis) || preis < 0 || preis > 100_000_00) return;
    if (!Number.isFinite(personen) || personen < 1 || personen > 2000) return;
    const titel = String(d.titel ?? "").trim().slice(0, 120) || `Menü ${gaenge.length} Gänge`;
    await addPosition(
      id,
      {
        art: "menue",
        bezeichnung: titel,
        menge: personen,
        einheit: "Pers.",
        preisCents: preis,
        ust: 7,
        notiz: menueText(gaenge).slice(0, 1000),
      },
      sess.name,
    );
  } else if (d.modus === "karte") {
    const posten = (d.posten ?? []).slice(0, 80);
    for (const p of posten) {
      const g = gerichtVon(String(p.id));
      const v = g?.varianten[Number(p.v)];
      const menge = Number(p.menge);
      if (!g || !v || !Number.isFinite(menge) || menge <= 0 || menge > 5000) continue;
      await addPosition(
        id,
        {
          art: "menue",
          bezeichnung: gerichtName(g, Number(p.v)),
          menge,
          einheit: null,
          preisCents: v.cents,
          ust: 7,
          notiz: null,
        },
        sess.name,
      );
    }
  }
  revalidatePath(`/admin/events/${id}`);
}

/* ---------- KI-Wissen aus gesendeten Mails ---------- */

/** Laedt den Gesendet-Ordner (2 Jahre) nach und laesst die KI den Leitfaden neu schreiben. */
export async function kiWissenLernen(_p: FormState): Promise<FormState> {
  const sess = await requireAdmin();
  const { gesendetNachladen } = await import("@/lib/crm-postfach");
  const { wissenLernen } = await import("@/lib/crm-wissen");
  const nach = await gesendetNachladen(730);
  const r = await wissenLernen(sess.name);
  revalidatePath("/admin/ki-wissen");
  const vorne = "fehler" in nach ? `${nach.fehler} ` : `${nach.neu} gesendete Mail(s) nachgeladen. `;
  if ("fehler" in r) return { error: vorne + r.fehler };
  return { error: "", ok: `${vorne}Leitfaden aus ${r.quellen} Mails neu geschrieben.` };
}

export async function kiWissenSpeichern(_p: FormState, f: FormData): Promise<FormState> {
  const sess = await requireAdmin();
  const text = String(f.get("text") ?? "").trim();
  if (text.length < 20) return { error: "Der Text ist zu kurz." };
  const { speichereWissen } = await import("@/lib/crm-wissen");
  await speichereWissen(text, sess.name);
  revalidatePath("/admin/ki-wissen");
  return { error: "", ok: "Gespeichert. Die KI nutzt ab jetzt diese Fassung." };
}

/** Daten für den Antwort-Dialog direkt in der Ticket-Übersicht. */
export async function antwortVorlage(id: string): Promise<{
  id: string;
  an: string;
  betreff: string;
  anrede: string;
  gruss: string;
  entwurf: string | null;
  kiBereit: boolean;
  art: "bewerbung" | "feier" | null;
  name: string;
} | null> {
  const sess = await requireAdmin();
  const { getAnfrage } = await import("@/lib/crm-anfragen");
  const { kiBereit } = await import("@/lib/crm-postfach");
  const a = await getAnfrage(id);
  if (!a?.email) return null;
  const name = a.name.includes("@") ? "" : a.name;
  const unterschrift = sess.name && sess.name !== "Team" ? sess.name : "Ihr Team von Wald & Wiese";
  return {
    id: a.id,
    an: a.email,
    betreff: a.betreff ? (/^(re|aw):/i.test(a.betreff) ? a.betreff : `Re: ${a.betreff}`) : "Ihre Anfrage bei Wald & Wiese",
    anrede: name ? `Guten Tag ${name},` : "Guten Tag,",
    gruss: `Mit freundlichen Grüßen\n${unterschrift}\nWald & Wiese · Restaurant in Sinzing\n0160 4265772 · restaurant-waldwiese.de`,
    entwurf: a.entwurf,
    kiBereit: kiBereit(),
    art: a.kategorie === "bewerbung" ? "bewerbung" : a.kategorie === "feier_anfrage" ? "feier" : null,
    name: a.name,
  };
}
