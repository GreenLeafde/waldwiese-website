"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { getEvent } from "@/lib/events";
import {
  FORMATE,
  VERTRAG,
  addKuenstler,
  addMarketing,
  addVerkauf,
  createShow,
  deleteKuenstler,
  deleteMarketing,
  deleteVerkauf,
  getShow,
  istShow,
  saveShow,
  setVertrag,
  standardPlan,
  toggleMarketing,
  type Format,
  type VertragStand,
} from "@/lib/crm-shows";

const s = (f: FormData, k: string, max = 500): string | null => {
  const v = String(f.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
const ganz = (f: FormData, k: string): number | null => {
  const v = s(f, k);
  if (!v) return null;
  const x = Number.parseInt(v, 10);
  return Number.isFinite(x) && x >= 0 && x < 100_000 ? x : null;
};
/** "89,90" / "89.90" / "89" → Cent */
const cents = (f: FormData, k: string): number | null => {
  const v = s(f, k)?.replace(/\s|€/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!v) return null;
  const x = Math.round(Number(v) * 100);
  return Number.isFinite(x) && x >= 0 ? x : null;
};
const tag = (f: FormData, k: string) => {
  const v = s(f, k);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
const uhr = (f: FormData, k: string) => {
  const v = s(f, k);
  return v && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : null;
};
const format = (f: FormData): Format => {
  const v = s(f, "format") ?? "";
  return (v in FORMATE ? v : "sonstiges") as Format;
};
const url = (f: FormData, k: string) => {
  const v = s(f, k, 1000);
  return v && /^https?:\/\//i.test(v) ? v : null;
};

async function pruefe(f: FormData) {
  const sess = await requireAdmin();
  const id = s(f, "eventId");
  if (!id || !(await istShow(id))) throw new Error("Kein eigenes Event");
  return { sess, id };
}
const neu = (id: string) => {
  revalidatePath(`/admin/events/${id}`);
  revalidatePath("/admin/shows");
};

export async function showAnlegen(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const titel = s(f, "titel", 200);
  if (!titel) return;
  const id = await createShow(
    {
      titel,
      format: format(f),
      datum: tag(f, "datum"),
      zeitEinlass: uhr(f, "einlass"),
      zeitBeginn: uhr(f, "beginn"),
      plaetze: ganz(f, "plaetze"),
      preisCents: cents(f, "preis"),
      ticketUrl: url(f, "ticketUrl"),
    },
    sess.name,
  );
  revalidatePath("/admin", "layout");
  redirect(`/admin/events/${id}`);
}

/** Termin von der Website-Veranstaltungsliste übernehmen (Datum, Uhrzeit, Preis, Ticket-Link). */
export async function showAusWebsite(f: FormData): Promise<void> {
  const sess = await requireAdmin();
  const ev = getEvent(s(f, "slug") ?? "");
  if (!ev) return;
  const [datum, zeitTeil] = ev.startsAt.split("T");
  const id = await createShow(
    {
      titel: ev.title,
      format: format(f),
      datum,
      zeitEinlass: null,
      zeitBeginn: zeitTeil?.slice(0, 5) ?? null,
      plaetze: null,
      preisCents: Number.isFinite(ev.price) ? Math.round(ev.price * 100) : null,
      ticketUrl: ev.ticketUrl ?? null,
      websiteSlug: ev.slug,
    },
    sess.name,
  );
  revalidatePath("/admin", "layout");
  redirect(`/admin/events/${id}`);
}

export async function showSpeichern(f: FormData): Promise<void> {
  const { id } = await pruefe(f);
  const alt = await getShow(id);
  await saveShow(id, {
    format: format(f),
    plaetze: ganz(f, "plaetze"),
    preisCents: cents(f, "preis"),
    ticketUrl: url(f, "ticketUrl"),
    websiteSlug: alt.websiteSlug,
  });
  neu(id);
}

export async function verkaufEintragen(f: FormData): Promise<void> {
  const { sess, id } = await pruefe(f);
  const anzahl = ganz(f, "anzahl");
  if (!anzahl) return;
  let betrag = cents(f, "betrag");
  const kanal = s(f, "kanal", 40);
  if (betrag == null && kanal !== "Freikarte") {
    const show = await getShow(id);
    if (show.preisCents != null) betrag = show.preisCents * anzahl;
  }
  if (kanal === "Freikarte") betrag = 0;
  await addVerkauf(id, { datum: tag(f, "datum"), anzahl, betragCents: betrag, kanal, notiz: s(f, "notiz", 300) }, sess.name);
  neu(id);
}

export async function verkaufLoeschen(f: FormData): Promise<void> {
  const { sess, id } = await pruefe(f);
  const vid = s(f, "id");
  if (vid) await deleteVerkauf(id, vid, sess.name);
  neu(id);
}

export async function kuenstlerEintragen(f: FormData): Promise<void> {
  const { sess, id } = await pruefe(f);
  const name = s(f, "name", 120);
  if (!name) return;
  await addKuenstler(
    id,
    {
      name,
      rolle: s(f, "rolle", 120),
      telefon: s(f, "telefon", 60),
      email: s(f, "email", 200),
      gageCents: cents(f, "gage"),
      technik: s(f, "technik", 1000),
      notiz: s(f, "notiz", 2000),
    },
    sess.name,
  );
  neu(id);
}

export async function vertragSetzen(f: FormData): Promise<void> {
  const { sess, id } = await pruefe(f);
  const kid = s(f, "id");
  const v = s(f, "vertrag") ?? "";
  if (kid && v in VERTRAG) await setVertrag(id, kid, v as VertragStand, sess.name);
  neu(id);
}

export async function kuenstlerLoeschen(f: FormData): Promise<void> {
  const { sess, id } = await pruefe(f);
  const kid = s(f, "id");
  if (kid) await deleteKuenstler(id, kid, sess.name);
  neu(id);
}

export async function marketingEintragen(f: FormData): Promise<void> {
  const { id } = await pruefe(f);
  const titel = s(f, "titel", 200);
  if (!titel) return;
  await addMarketing(id, { kanal: s(f, "kanal", 40) ?? "Sonstiges", titel, datum: tag(f, "datum"), budgetCents: cents(f, "budget") });
  neu(id);
}

export async function marketingStandard(f: FormData): Promise<void> {
  const { id } = await pruefe(f);
  await standardPlan(id);
  neu(id);
}

export async function marketingUmschalten(f: FormData): Promise<void> {
  const { id } = await pruefe(f);
  const mid = s(f, "id");
  if (mid) await toggleMarketing(id, mid);
  neu(id);
}

export async function marketingLoeschen(f: FormData): Promise<void> {
  const { id } = await pruefe(f);
  const mid = s(f, "id");
  if (mid) await deleteMarketing(id, mid);
  neu(id);
}
