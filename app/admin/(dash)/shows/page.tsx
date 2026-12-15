import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listFeiern, heute } from "@/lib/crm";
import { datumLang, euro } from "@/lib/crm-typen";
import { FORMATE, listShows, type Format, type ShowUebersicht } from "@/lib/crm-shows";
import { upcomingEvents } from "@/lib/events";
import { showAnlegen, showAusWebsite } from "@/app/actions/shows";
import { Senden } from "@/components/admin/crm/ui";
import { feld } from "@/components/admin/crm/stil";

export const metadata = { title: "Eigene Events" };

const FORMAT_FARBE: Record<Format, { chip: string; balken: string; streifen: string }> = {
  krimi: { chip: "bg-rose-50 text-rose-800 ring-rose-200", balken: "bg-rose-500", streifen: "bg-rose-500" },
  magic: { chip: "bg-violet-50 text-violet-800 ring-violet-200", balken: "bg-violet-500", streifen: "bg-violet-500" },
  italienisch: { chip: "bg-emerald-50 text-emerald-800 ring-emerald-200", balken: "bg-emerald-500", streifen: "bg-emerald-500" },
  sonstiges: { chip: "bg-zinc-100 text-zinc-700 ring-zinc-200", balken: "bg-zinc-500", streifen: "bg-zinc-400" },
};

const formatAus = (slug: string): Format => (/krimi/i.test(slug) ? "krimi" : /magic/i.test(slug) ? "magic" : /ital/i.test(slug) ? "italienisch" : "sonstiges");

function tageBis(datum: string | null, t: string) {
  if (!datum) return null;
  return Math.round((Date.parse(`${datum}T12:00:00Z`) - Date.parse(`${t}T12:00:00Z`)) / 86_400_000);
}

function ShowKarte({ s, t }: { s: ShowUebersicht; t: string }) {
  const f = FORMAT_FARBE[s.show.format];
  const quote = s.show.plaetze ? Math.min(100, Math.round((s.verkauft / s.show.plaetze) * 100)) : null;
  const tage = tageBis(s.feier.datum, t);
  return (
    <Link
      href={`/admin/events/${s.feier.id}`}
      className="relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white p-5 pl-6 transition-colors hover:border-zinc-400"
    >
      <span className={`absolute inset-y-0 left-0 w-1.5 ${f.streifen}`} aria-hidden />
      <div className="flex items-center gap-2 text-[12px]">
        <span className={`rounded-full px-2 py-0.5 ring-1 ring-inset ${f.chip}`}>{FORMATE[s.show.format]}</span>
        {tage != null && tage >= 0 && <span className="text-zinc-500">{tage === 0 ? "heute" : `in ${tage} Tagen`}</span>}
        {s.feier.status === "verloren" && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-700">abgesagt</span>}
      </div>
      <h3 className="mt-2 line-clamp-2 text-[16px] font-semibold leading-snug text-zinc-900">{s.feier.titel}</h3>
      <p className="mt-0.5 text-[13px] text-zinc-500">
        {datumLang(s.feier.datum)}
        {s.feier.zeitBeginn && ` · ${s.feier.zeitBeginn} Uhr`}
      </p>

      <div className="mt-4 flex items-baseline justify-between text-[13px]">
        <span>
          <span className="text-[20px] font-semibold tabular-nums text-zinc-900">{s.verkauft}</span>
          <span className="text-zinc-500"> / {s.show.plaetze ?? "?"} verkauft</span>
        </span>
        <span className="tabular-nums text-zinc-600">{euro(s.umsatzCents)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100">
        <div className={`h-full rounded-full ${f.balken}`} style={{ width: `${quote ?? 0}%` }} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 text-[12px]">
        <div className="rounded-xl bg-zinc-50 px-3 py-2">
          <dt className="text-zinc-500">Künstler</dt>
          <dd className={`font-medium ${s.vertraegeOffen ? "text-amber-700" : "text-zinc-900"}`}>
            {s.kuenstler === 0 ? "noch keiner" : s.vertraegeOffen ? `${s.vertraegeOffen} Vertrag offen` : `${s.kuenstler} · Verträge da`}
          </dd>
        </div>
        <div className="rounded-xl bg-zinc-50 px-3 py-2">
          <dt className="text-zinc-500">Marketing</dt>
          <dd className="font-medium text-zinc-900">
            {s.marketingGesamt === 0 ? "kein Plan" : `${s.marketingErledigt} / ${s.marketingGesamt} erledigt`}
          </dd>
        </div>
      </dl>
      {s.naechsterPunkt && (
        <p className="mt-3 truncate text-[12px] text-zinc-500">
          Als Nächstes: <span className="text-zinc-800">{s.naechsterPunkt.kanal} – {s.naechsterPunkt.titel}</span>
        </p>
      )}
    </Link>
  );
}

export default async function ShowsPage() {
  await requireAdmin();
  const t = heute();
  const shows = await listShows(await listFeiern());
  const kommend = shows.filter((s) => !s.feier.datum || s.feier.datum >= t);
  const vorbei = shows.filter((s) => s.feier.datum && s.feier.datum < t).reverse();
  const verknuepft = new Set(shows.map((s) => s.show.websiteSlug).filter(Boolean));
  const vonWebsite = upcomingEvents().filter((e) => !verknuepft.has(e.slug));

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">Eigene Events</h1>
          <p className="mt-0.5 text-[13px] text-zinc-500">Krimi, Magic Dinner, Italienischer Abend: Plätze, Künstler, Marketing und Ablauf an einem Ort.</p>
        </div>
      </div>

      {vonWebsite.length > 0 && (
        <section className="mb-6 rounded-2xl bg-sky-50 p-4">
          <p className="text-[13px] font-medium text-sky-900">Auf der Website angekündigt, hier noch nicht angelegt:</p>
          <ul className="mt-2 space-y-1.5">
            {vonWebsite.map((e) => (
              <li key={e.slug} className="flex flex-wrap items-center gap-3 rounded-xl bg-white px-3 py-2 text-[13px]">
                <span className="font-medium text-zinc-900">{e.title}</span>
                <span className="text-zinc-500">{e.dateLabel}</span>
                <form action={showAusWebsite} className="ml-auto flex items-center gap-2">
                  <input type="hidden" name="slug" value={e.slug} />
                  <select name="format" defaultValue={formatAus(e.slug)} className={`${feld} !w-40`}>
                    {Object.entries(FORMATE).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <Senden leise>Übernehmen</Senden>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {kommend.length === 0 ? (
        <p className="mb-6 rounded-2xl bg-zinc-50 px-4 py-12 text-center text-[14px] text-zinc-500">Noch keine eigenen Events angelegt.</p>
      ) : (
        <div className="mb-8 grid gap-4 md:grid-cols-2">
          {kommend.map((s) => (
            <ShowKarte key={s.feier.id} s={s} t={t} />
          ))}
        </div>
      )}

      <details className="mb-8 rounded-2xl border border-zinc-200 bg-white p-4" open={shows.length === 0 && vonWebsite.length === 0}>
        <summary className="cursor-pointer text-[14px] font-semibold text-zinc-900">+ Neues eigenes Event</summary>
        <form action={showAnlegen} className="mt-4 grid gap-3 sm:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-[12px] text-zinc-500">Titel *</span>
            <input name="titel" required maxLength={200} placeholder="z. B. Italienischer Abend mit Livemusik" className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-zinc-500">Format</span>
            <select name="format" className={feld} defaultValue="sonstiges">
              {Object.entries(FORMATE).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-zinc-500">Datum</span>
            <input name="datum" type="date" className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-zinc-500">Einlass</span>
            <input name="einlass" type="time" className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-zinc-500">Beginn</span>
            <input name="beginn" type="time" className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-zinc-500">Plätze</span>
            <input name="plaetze" inputMode="numeric" className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-zinc-500">Ticketpreis €</span>
            <input name="preis" inputMode="decimal" className={feld} />
          </label>
          <label className="block sm:col-span-3">
            <span className="mb-1 block text-[12px] text-zinc-500">Ticket-Link</span>
            <input name="ticketUrl" placeholder="https://…" className={feld} />
          </label>
          <div className="flex items-end">
            <Senden className="w-full">Anlegen</Senden>
          </div>
        </form>
      </details>

      {vorbei.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold text-zinc-500">Vorbei</h2>
          <div className="grid gap-4 opacity-75 md:grid-cols-2">
            {vorbei.map((s) => (
              <ShowKarte key={s.feier.id} s={s} t={t} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
