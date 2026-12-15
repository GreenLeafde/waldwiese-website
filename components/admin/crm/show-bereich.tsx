import Link from "next/link";
import {
  kuenstlerEintragen,
  kuenstlerLoeschen,
  marketingEintragen,
  marketingLoeschen,
  marketingStandard,
  marketingUmschalten,
  showSpeichern,
  verkaufEintragen,
  verkaufLoeschen,
  vertragSetzen,
} from "@/app/actions/shows";
import { FORMATE, MARKETING_KANAELE, VERKAUF_KANAELE, VERTRAG, type Kuenstler, type MarketingPunkt, type ShowDaten, type Verkauf } from "@/lib/crm-shows";
import { datumKurz, euro } from "@/lib/crm-typen";
import { Mini, Senden } from "./ui";
import { feld } from "./stil";

const VERTRAG_FARBE = {
  offen: "bg-rose-50 text-rose-700 ring-rose-200",
  gesendet: "bg-amber-50 text-amber-800 ring-amber-200",
  unterschrieben: "bg-emerald-50 text-emerald-800 ring-emerald-200",
} as const;

/** Eine Farbe je Format — dieselbe wie auf der Übersicht. */
const FORMAT_TON = {
  krimi: { flaeche: "bg-rose-50 ring-rose-200", akzent: "text-rose-700", balken: "bg-rose-500", knopf: "text-rose-800 hover:bg-rose-100" },
  magic: { flaeche: "bg-violet-50 ring-violet-200", akzent: "text-violet-700", balken: "bg-violet-500", knopf: "text-violet-800 hover:bg-violet-100" },
  italienisch: { flaeche: "bg-emerald-50 ring-emerald-200", akzent: "text-emerald-700", balken: "bg-emerald-500", knopf: "text-emerald-800 hover:bg-emerald-100" },
  sonstiges: { flaeche: "bg-zinc-50 ring-zinc-200", akzent: "text-zinc-600", balken: "bg-zinc-500", knopf: "text-zinc-700 hover:bg-zinc-100" },
} as const;

/** Kanal-Punkt im Marketing-Plan: Farbe nur zur Unterscheidung. */
const KANAL_PUNKT: Record<string, string> = {
  Instagram: "bg-pink-500",
  Facebook: "bg-blue-500",
  Newsletter: "bg-sky-400",
  "Google-Anzeige": "bg-amber-400",
  "Meta-Anzeige": "bg-indigo-400",
  Website: "bg-emerald-500",
  "Plakat / Flyer": "bg-orange-400",
  Presse: "bg-zinc-400",
  Radio: "bg-teal-400",
};

const Id = ({ eventId }: { eventId: string }) => <input type="hidden" name="eventId" value={eventId} />;

function Karte({ titel, rechts, children, farbe = "bg-white" }: { titel: string; rechts?: React.ReactNode; children: React.ReactNode; farbe?: string }) {
  return (
    <section className={`rounded-xl border border-zinc-200 p-4 ${farbe}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-zinc-900">{titel}</h2>
        {rechts}
      </div>
      {children}
    </section>
  );
}

/** Kopf eines eigenen Events: Auslastung, Verkäufe, Künstler, Marketing. */
export function ShowBereich({
  eventId,
  show,
  verkaeufe,
  kuenstler,
  marketing,
  heute,
}: {
  eventId: string;
  show: ShowDaten;
  verkaeufe: Verkauf[];
  kuenstler: Kuenstler[];
  marketing: MarketingPunkt[];
  heute: string;
}) {
  const verkauft = verkaeufe.reduce((a, v) => a + v.anzahl, 0);
  const umsatz = verkaeufe.reduce((a, v) => a + (v.betragCents ?? 0), 0);
  const frei = show.plaetze != null ? Math.max(0, show.plaetze - verkauft) : null;
  const quote = show.plaetze ? Math.min(100, Math.round((verkauft / show.plaetze) * 100)) : null;
  const gagen = kuenstler.reduce((a, k) => a + (k.gageCents ?? 0), 0);
  const budget = marketing.reduce((a, m) => a + (m.budgetCents ?? 0), 0);
  const erledigt = marketing.filter((m) => m.erledigt).length;
  const ton = FORMAT_TON[show.format];

  return (
    <div className="mb-6 space-y-4">
      {/* Auslastung */}
      <section className={`rounded-xl p-5 ring-1 ring-inset ${ton.flaeche}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={`text-[12px] font-semibold uppercase tracking-wider ${ton.akzent}`}>{FORMATE[show.format]} · Auslastung</p>
            <p className="mt-1 text-[28px] font-semibold tabular-nums leading-tight text-zinc-900">
              {verkauft}
              <span className="text-[18px] font-normal text-zinc-500"> / {show.plaetze ?? "?"} Plätze verkauft</span>
            </p>
          </div>
          {show.ticketUrl && (
            <a href={show.ticketUrl} target="_blank" rel="noreferrer" className={`rounded-md bg-white px-3 py-1.5 text-[13px] ${ton.knopf}`}>
              Ticketshop ↗
            </a>
          )}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
          <div className={`h-full rounded-full transition-all ${ton.balken}`} style={{ width: `${quote ?? 0}%` }} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Frei", frei == null ? "Plätze eintragen" : String(frei)],
            ["Auslastung", quote == null ? "–" : `${quote} %`],
            ["Ticketumsatz", euro(umsatz)],
            ["Ticketpreis", show.preisCents != null ? euro(show.preisCents) : "–"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-white px-3 py-2">
              <dt className="text-[11px] text-zinc-500">{k}</dt>
              <dd className="text-[15px] font-semibold tabular-nums text-zinc-900">{v}</dd>
            </div>
          ))}
        </dl>
        <details className="mt-3">
          <summary className="cursor-pointer text-[12px] text-zinc-500 hover:text-zinc-900">Plätze, Preis und Ticket-Link ändern</summary>
          <form action={showSpeichern} className="mt-2 grid gap-2 sm:grid-cols-4">
            <Id eventId={eventId} />
            <select name="format" defaultValue={show.format} className={feld}>
              {Object.entries(FORMATE).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input name="plaetze" inputMode="numeric" defaultValue={show.plaetze ?? ""} placeholder="Plätze" className={feld} />
            <input name="preis" inputMode="decimal" defaultValue={show.preisCents != null ? (show.preisCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="Preis pro Ticket €" className={feld} />
            <Senden leise>Speichern</Senden>
            <input name="ticketUrl" defaultValue={show.ticketUrl ?? ""} placeholder="Ticket-Link (https://…)" className={`${feld} sm:col-span-4`} />
          </form>
        </details>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Verkäufe */}
        <Karte titel="Verkäufe eintragen" rechts={<span className="text-[12px] text-zinc-400">{verkaeufe.length} Einträge</span>}>
          <form action={verkaufEintragen} className="grid grid-cols-[4.5rem_1fr] gap-2 sm:grid-cols-[4.5rem_1fr_7rem]">
            <Id eventId={eventId} />
            <input name="anzahl" required inputMode="numeric" placeholder="Anz." className={feld} />
            <select name="kanal" defaultValue="okticket" className={feld}>
              {VERKAUF_KANAELE.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <input name="betrag" inputMode="decimal" placeholder={show.preisCents != null ? "autom." : "Betrag €"} className={feld} title="Leer = Anzahl × Ticketpreis" />
            <input name="datum" type="date" defaultValue={heute} className={feld} />
            <input name="notiz" maxLength={300} placeholder="Name / Notiz" className={`${feld} sm:col-span-1`} />
            <Senden>+ Eintragen</Senden>
          </form>
          {verkaeufe.length > 0 && (
            <ul className="mt-3 max-h-56 divide-y divide-zinc-100 overflow-auto text-[13px]">
              {verkaeufe.map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-1.5">
                  <span className="w-10 shrink-0 font-semibold tabular-nums text-zinc-900">{v.anzahl}×</span>
                  <span className="min-w-0 flex-1 truncate text-zinc-600">
                    {v.kanal ?? "–"}
                    {v.notiz && ` · ${v.notiz}`}
                  </span>
                  <span className="shrink-0 tabular-nums text-zinc-500">{v.betragCents != null ? euro(v.betragCents) : ""}</span>
                  <span className="w-12 shrink-0 text-right tabular-nums text-zinc-400">{datumKurz(v.datum).slice(0, 6)}</span>
                  <form action={verkaufLoeschen}>
                    <Id eventId={eventId} />
                    <input type="hidden" name="id" value={v.id} />
                    <Mini title="Eintrag entfernen">×</Mini>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Karte>

        {/* Künstler */}
        <Karte
          titel="Künstler & Verträge"
          rechts={gagen > 0 ? <span className="text-[12px] text-zinc-500">Gagen {euro(gagen)}</span> : undefined}
        >
          {kuenstler.length === 0 && <p className="mb-3 text-[13px] text-zinc-500">Noch niemand eingetragen.</p>}
          <ul className="space-y-2">
            {kuenstler.map((k) => (
              <li key={k.id} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-zinc-900">{k.name}</span>
                  {k.rolle && <span className="text-zinc-500">{k.rolle}</span>}
                  {k.gageCents != null && <span className="ml-auto tabular-nums text-zinc-700">{euro(k.gageCents)}</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-zinc-600">
                  {k.telefon && <a href={`tel:${k.telefon.replace(/\s/g, "")}`} className="hover:underline">{k.telefon}</a>}
                  {k.email && <a href={`mailto:${k.email}`} className="hover:underline">{k.email}</a>}
                </div>
                {k.technik && <p className="mt-1 text-zinc-600">Technik: {k.technik}</p>}
                {k.notiz && <p className="mt-1 whitespace-pre-line text-zinc-500">{k.notiz}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(Object.keys(VERTRAG) as (keyof typeof VERTRAG)[]).map((v) => (
                    <form key={v} action={vertragSetzen}>
                      <Id eventId={eventId} />
                      <input type="hidden" name="id" value={k.id} />
                      <input type="hidden" name="vertrag" value={v} />
                      <button
                        type="submit"
                        className={`rounded-full px-2.5 py-0.5 text-[12px] ring-1 ring-inset ${k.vertrag === v ? VERTRAG_FARBE[v] : "bg-white text-zinc-400 ring-zinc-200 hover:text-zinc-700"}`}
                      >
                        {VERTRAG[v]}
                      </button>
                    </form>
                  ))}
                  <form action={kuenstlerLoeschen} className="ml-auto">
                    <Id eventId={eventId} />
                    <input type="hidden" name="id" value={k.id} />
                    <Mini title="Künstler entfernen">entfernen</Mini>
                  </form>
                </div>
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary className="cursor-pointer text-[13px] font-medium text-zinc-700 hover:text-zinc-900">+ Künstler eintragen</summary>
            <form action={kuenstlerEintragen} className="mt-2 grid gap-2 sm:grid-cols-2">
              <Id eventId={eventId} />
              <input name="name" required maxLength={120} placeholder="Name *" className={feld} />
              <input name="rolle" maxLength={120} placeholder="Rolle, z. B. Livemusik" className={feld} />
              <input name="telefon" maxLength={60} placeholder="Telefon" className={feld} />
              <input name="email" type="email" maxLength={200} placeholder="E-Mail" className={feld} />
              <input name="gage" inputMode="decimal" placeholder="Gage €" className={feld} />
              <input name="technik" maxLength={1000} placeholder="Technik / Strom / Bühne" className={feld} />
              <textarea name="notiz" rows={2} maxLength={2000} placeholder="Notizen (Anreise, Ablauf, Absprachen …)" className={`${feld} py-2 sm:col-span-2`} />
              <Senden className="sm:col-span-2">Eintragen</Senden>
            </form>
          </details>
        </Karte>
      </div>

      {/* Marketing */}
      <Karte
        titel="Marketing-Plan"
        rechts={
          <span className="text-[12px] text-zinc-500">
            {erledigt} / {marketing.length} erledigt{budget > 0 && ` · Budget ${euro(budget)}`}
          </span>
        }
      >
        {marketing.length === 0 ? (
          <form action={marketingStandard} className="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-zinc-50 p-3 text-[13px]">
            <Id eventId={eventId} />
            <span className="text-zinc-600">Noch kein Plan. Vorschlag mit 9 typischen Punkten (Website, Plakat, Posts, Newsletter, Anzeigen) anlegen? Termine und Budget tragt ihr dann ein.</span>
            <Senden leise>Vorschlag anlegen</Senden>
          </form>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {marketing.map((m) => {
              const ueber = !m.erledigt && m.datum && m.datum < heute;
              return (
                <li key={m.id} className="flex items-center gap-3 py-2 text-[13px]">
                  <form action={marketingUmschalten}>
                    <Id eventId={eventId} />
                    <input type="hidden" name="id" value={m.id} />
                    <button
                      type="submit"
                      aria-label={m.erledigt ? "Als offen markieren" : "Als erledigt markieren"}
                      className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] ${m.erledigt ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 bg-white hover:border-zinc-500"}`}
                    >
                      {m.erledigt ? "✓" : ""}
                    </button>
                  </form>
                  <span className="flex w-32 shrink-0 items-center gap-1.5 truncate text-[12px] text-zinc-500">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${KANAL_PUNKT[m.kanal] ?? "bg-zinc-400"}`} />
                    {m.kanal}
                  </span>
                  <span className={`min-w-0 flex-1 truncate ${m.erledigt ? "text-zinc-400 line-through" : "text-zinc-800"}`}>{m.titel}</span>
                  {m.budgetCents != null && <span className="shrink-0 tabular-nums text-zinc-500">{euro(m.budgetCents)}</span>}
                  <span className={`w-14 shrink-0 text-right tabular-nums ${ueber ? "font-medium text-rose-600" : "text-zinc-400"}`}>
                    {m.datum ? datumKurz(m.datum).slice(0, 6) : ""}
                  </span>
                  <form action={marketingLoeschen}>
                    <Id eventId={eventId} />
                    <input type="hidden" name="id" value={m.id} />
                    <Mini title="Punkt entfernen">×</Mini>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <form action={marketingEintragen} className="mt-3 grid gap-2 sm:grid-cols-[9rem_1fr_9rem_6rem_auto]">
          <Id eventId={eventId} />
          <select name="kanal" className={feld} defaultValue="Instagram">
            {MARKETING_KANAELE.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input name="titel" required maxLength={200} placeholder="Was? z. B. Reel mit Gewinnspiel" className={feld} />
          <input name="datum" type="date" className={feld} />
          <input name="budget" inputMode="decimal" placeholder="Budget €" className={feld} />
          <Senden leise>+ Punkt</Senden>
        </form>
      </Karte>

      <p className="text-[12px] text-zinc-400">
        Verkaufte Plätze zählen automatisch als Personen für Küchenplan und Laufzettel. Menü, Ablauf und Bestellung stehen weiter unten.{" "}
        <Link href="/admin/shows" className="underline-offset-2 hover:text-zinc-700 hover:underline">
          Alle eigenen Events →
        </Link>
      </p>
    </div>
  );
}
