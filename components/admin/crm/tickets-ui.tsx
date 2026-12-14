"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useActionState } from "react";
import { anfrageBeantworten, ticketAendern, ticketEntwurfKi, ticketsStatus, type TicketFeld } from "@/app/actions/crm";
import { ANFRAGE_STATUS, type AnfrageStatus } from "@/lib/crm-anfragen-typen";
import { KATEGORIEN_TEXT } from "@/lib/crm-anfragen-typen";
import { KAT_LEER, KAT_STIL, STATUS_STIL, type TicketZeile } from "./tickets-meta";
import { Senden } from "./ui";
import { feld, knopf, knopfLeise } from "./stil";

const TZ = "Europe/Berlin";
const tagIso = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: TZ });

function tagLabel(ms: number, heute: string, gestern: string): string {
  const t = tagIso(ms);
  if (t === heute) return "Heute";
  if (t === gestern) return "Gestern";
  return new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: TZ }).format(new Date(ms));
}
const uhr = (ms: number) => new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(ms));
const kurzDatum = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

/* ---------- kleine Bausteine ---------- */

function useAendern(id: string, feld: TicketFeld) {
  const [pending, start] = useTransition();
  return { pending, setze: (wert: string) => start(() => ticketAendern(id, feld, wert)) };
}

const pille =
  "h-6 cursor-pointer appearance-none rounded-full border-0 py-0 pl-2.5 pr-6 text-[12px] font-medium ring-1 ring-inset outline-none transition focus:ring-2 focus:ring-zinc-900/30 disabled:opacity-50 bg-[length:12px] bg-[right_6px_center] bg-no-repeat";
const pfeil = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%2371717a'%3E%3Cpath d='M5.2 7.5 10 12.3l4.8-4.8'/%3E%3C/svg%3E\")",
};

export function StatusWahl({ id, wert }: { id: string; wert: AnfrageStatus }) {
  const { pending, setze } = useAendern(id, "status");
  return (
    <select
      aria-label="Status"
      value={wert}
      disabled={pending}
      onChange={(e) => setze(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      className={`${pille} ${STATUS_STIL[wert]}`}
      style={pfeil}
    >
      {Object.entries(ANFRAGE_STATUS).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

export function ArtWahl({ id, wert }: { id: string; wert: string | null }) {
  const { pending, setze } = useAendern(id, "kategorie");
  const st = (wert && KAT_STIL[wert]) || KAT_LEER;
  return (
    <span className="relative inline-flex items-center">
      <span className={`pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full ${st.punkt}`} />
      <select
        aria-label="Art"
        value={wert ?? ""}
        disabled={pending}
        onChange={(e) => setze(e.target.value)}
        className={`${pille} pl-6 ${st.chip}`}
        style={pfeil}
      >
        {!wert && <option value="">Noch nicht sortiert</option>}
        {Object.entries(KATEGORIEN_TEXT).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </span>
  );
}

export function ZustaendigWahl({ id, wert, leute }: { id: string; wert: string | null; leute: string[] }) {
  const { pending, setze } = useAendern(id, "zustaendig");
  const optionen = wert && !leute.includes(wert) ? [wert, ...leute] : leute;
  return (
    <select
      aria-label="Zuständig"
      value={wert ?? ""}
      disabled={pending}
      onChange={(e) => setze(e.target.value)}
      className={`${pille} ${wert ? "bg-white text-zinc-800 ring-zinc-300" : "bg-white text-zinc-400 ring-zinc-200"}`}
      style={pfeil}
    >
      <option value="">Niemand</option>
      {optionen.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}

export function DringendKnopf({ id, wert, gross = false }: { id: string; wert: boolean; gross?: boolean }) {
  const { pending, setze } = useAendern(id, "dringend");
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => setze(wert ? "0" : "1")}
      title={wert ? "Dringend – klicken zum Entfernen" : "Als dringend markieren"}
      className={`inline-flex items-center gap-1 rounded-full text-[12px] font-medium transition disabled:opacity-50 ${
        gross ? "h-6 px-2.5 ring-1 ring-inset" : "h-6 w-6 justify-center"
      } ${wert ? "bg-rose-50 text-rose-600 ring-rose-200" : "text-zinc-300 ring-zinc-200 hover:text-rose-500"}`}
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
        <path d="M3 2.5a.5.5 0 0 1 .5-.5h8.4a.5.5 0 0 1 .4.8L10.6 5.5l1.7 2.7a.5.5 0 0 1-.4.8H4v4.5a.5.5 0 0 1-1 0v-11Z" />
      </svg>
      {gross && (wert ? "Dringend" : "Nicht dringend")}
    </button>
  );
}

export function FaelligWahl({ id, wert, heute }: { id: string; wert: string | null; heute: string }) {
  const { pending, setze } = useAendern(id, "faellig");
  const ueber = wert != null && wert <= heute;
  const plus = (tage: number) => new Date(Date.parse(`${heute}T12:00:00Z`) + tage * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <input
        type="date"
        value={wert ?? ""}
        disabled={pending}
        onChange={(e) => setze(e.target.value)}
        className={`h-7 rounded-md border px-2 text-[12px] outline-none ${ueber ? "border-rose-300 bg-rose-50 text-rose-700" : "border-zinc-300 text-zinc-800"}`}
      />
      {[
        ["Morgen", 1],
        ["3 Tage", 3],
        ["1 Woche", 7],
      ].map(([l, t]) => (
        <button key={l} type="button" disabled={pending} onClick={() => setze(plus(t as number))} className="h-7 rounded-md px-2 text-[12px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
          {l}
        </button>
      ))}
      {wert && (
        <button type="button" disabled={pending} onClick={() => setze("")} className="h-7 rounded-md px-2 text-[12px] text-zinc-400 hover:text-zinc-900">
          entfernen
        </button>
      )}
    </div>
  );
}

/* ---------- Liste ---------- */

export function TicketListe({
  zeilen,
  leute,
  detailQuery,
  heute,
  gestern,
}: {
  zeilen: TicketZeile[];
  leute: string[];
  detailQuery: string;
  heute: string;
  gestern: string;
}) {
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const gruppen = useMemo(() => {
    const m = new Map<string, TicketZeile[]>();
    for (const z of zeilen) {
      const k = tagLabel(z.at, heute, gestern);
      m.set(k, [...(m.get(k) ?? []), z]);
    }
    return [...m.entries()];
  }, [zeilen, heute, gestern]);
  const umschalten = (id: string) =>
    setAuswahl((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const alle = auswahl.size === zeilen.length && zeilen.length > 0;
  const massen = (status: AnfrageStatus) =>
    start(async () => {
      await ticketsStatus([...auswahl], status);
      setAuswahl(new Set());
    });

  if (!zeilen.length)
    return <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-12 text-center text-[13px] text-zinc-500">Nichts zu tun in dieser Ansicht.</p>;

  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <div className="flex h-10 items-center gap-3 border-b border-zinc-200 bg-zinc-50/80 px-3 text-[12px] text-zinc-500">
        <input
          type="checkbox"
          aria-label="Alle auswählen"
          checked={alle}
          onChange={() => setAuswahl(alle ? new Set() : new Set(zeilen.map((z) => z.id)))}
          className="h-3.5 w-3.5 accent-zinc-900"
        />
        {auswahl.size > 0 ? (
          <>
            <span className="font-medium text-zinc-900">{auswahl.size} ausgewählt</span>
            <button type="button" disabled={pending} onClick={() => massen("erledigt")} className="rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white hover:bg-zinc-700 disabled:opacity-50">
              Erledigt
            </button>
            <button type="button" disabled={pending} onClick={() => massen("in_arbeit")} className="rounded-md px-2 py-1 hover:bg-zinc-200 disabled:opacity-50">
              In Arbeit
            </button>
            <button type="button" disabled={pending} onClick={() => massen("offen")} className="rounded-md px-2 py-1 hover:bg-zinc-200 disabled:opacity-50">
              Neu
            </button>
            <button type="button" onClick={() => setAuswahl(new Set())} className="ml-auto rounded-md px-2 py-1 hover:bg-zinc-200">
              Auswahl aufheben
            </button>
          </>
        ) : (
          <span>{zeilen.length} Tickets</span>
        )}
      </div>

      {gruppen.map(([tag, liste]) => (
        <section key={tag}>
          <h3 className="sticky top-0 z-10 border-b border-zinc-100 bg-white/95 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 backdrop-blur">
            {tag} <span className="font-normal">· {liste.length}</span>
          </h3>
          <ul className="divide-y divide-zinc-100">
            {liste.map((z) => (
              <Zeile key={z.id} z={z} heute={heute} leute={leute} gewaehlt={auswahl.has(z.id)} umschalten={umschalten} href={`/admin/anfragen/${z.id}${detailQuery}`} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Zeile({
  z,
  heute,
  leute,
  gewaehlt,
  umschalten,
  href,
}: {
  z: TicketZeile;
  heute: string;
  leute: string[];
  gewaehlt: boolean;
  umschalten: (id: string) => void;
  href: string;
}) {
  const st = (z.kategorie && KAT_STIL[z.kategorie]) || KAT_LEER;
  const erledigt = z.status === "erledigt";
  return (
    <li className={`group relative flex items-center gap-3 py-2 pl-3 pr-3 transition-colors hover:bg-zinc-50 ${gewaehlt ? "bg-sky-50/60" : ""}`}>
      <span className={`absolute inset-y-0 left-0 w-[3px] ${st.balken}`} aria-hidden />
      <input type="checkbox" aria-label="Auswählen" checked={gewaehlt} onChange={() => umschalten(z.id)} className="h-3.5 w-3.5 shrink-0 accent-zinc-900" />
      <DringendKnopf id={z.id} wert={z.dringend} />

      <Link href={href} className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={`truncate text-[13px] ${erledigt ? "text-zinc-500" : "font-semibold text-zinc-900"}`}>{z.betreff}</span>
          <span className="hidden shrink-0 truncate text-[12px] text-zinc-400 sm:inline">{z.name}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-2 text-[12px] text-zinc-500">
          <span className="truncate">{z.zusammenfassung ?? "Noch keine Kurzfassung"}</span>
        </span>
      </Link>

      <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
        {z.eck && <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] tabular-nums text-zinc-600">{z.eck}</span>}
        {z.feier && (
          <Link href={`/admin/events/${z.feier.id}`} className="max-w-40 truncate rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-800 hover:underline" title={z.feier.titel}>
            {z.feier.titel}
          </Link>
        )}
        {z.faellig && (
          <span className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${z.faellig <= heute ? "bg-rose-50 text-rose-700" : "bg-zinc-100 text-zinc-600"}`}>
            ⏰ {kurzDatum(z.faellig)}
          </span>
        )}
        {z.beantwortet && <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-500">beantwortet</span>}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span className="hidden md:inline-flex">
          <ArtWahl id={z.id} wert={z.kategorie} />
        </span>
        <StatusWahl id={z.id} wert={z.status} />
        <span className="hidden xl:inline-flex">
          <ZustaendigWahl id={z.id} wert={z.zustaendig} leute={leute} />
        </span>
        <span className="w-11 text-right text-[12px] tabular-nums text-zinc-400">
          {tagIso(z.at) === heute ? uhr(z.at) : kurzDatum(tagIso(z.at))}
        </span>
      </div>
    </li>
  );
}

/* ---------- Antwort mit KI ---------- */

const SCHNELL = [
  "Kürzer und knapper",
  "Herzlicher formulieren",
  "Termin und Personenzahl bestätigen",
  "Nach Datum, Personenzahl und Anlass fragen",
  "Freundlich absagen – an dem Tag sind wir ausgebucht",
  "Rückruf anbieten",
];

export function AntwortEditor({
  id,
  an,
  betreff,
  anrede,
  gruss,
  entwurf,
  kiBereit,
}: {
  id: string;
  an: string;
  betreff: string;
  anrede: string;
  gruss: string;
  entwurf: string | null;
  kiBereit: boolean;
}) {
  const [kern, setKern] = useState(entwurf ?? "");
  const [anweisung, setAnweisung] = useState("");
  const [kiFehler, setKiFehler] = useState("");
  const [kiLaeuft, startKi] = useTransition();
  const [state, action] = useActionState(anfrageBeantworten, { error: "" });

  const ki = (a: string) =>
    startKi(async () => {
      setKiFehler("");
      const r = await ticketEntwurfKi(id, kern, a);
      if (r.error) setKiFehler(r.error);
      else if (r.text) {
        setKern(r.text);
        setAnweisung("");
      }
    });

  if (state.ok && !state.error)
    return <p className="rounded-md bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">{state.ok} Das Ticket steht jetzt auf „Wartet auf Antwort“.</p>;

  const voll = `${anrede}\n\n${kern.trim()}\n\n${gruss}`;
  return (
    <div className="space-y-3">
      {kiBereit && (
        <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-3">
          <div className="flex flex-wrap gap-1.5">
            {SCHNELL.map((s) => (
              <button key={s} type="button" disabled={kiLaeuft} onClick={() => ki(s)} className="rounded-full bg-white px-2.5 py-1 text-[12px] text-violet-900 ring-1 ring-inset ring-violet-200 hover:bg-violet-100 disabled:opacity-50">
                {s}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={anweisung}
              onChange={(e) => setAnweisung(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && anweisung.trim()) {
                  e.preventDefault();
                  ki(anweisung.trim());
                }
              }}
              placeholder="Was soll die KI schreiben? z. B. „Zusage für 35 Personen, Menü 42 € pro Person, Glühwein am Lagerfeuer“"
              className={`${feld} bg-white`}
            />
            <button type="button" disabled={kiLaeuft} onClick={() => ki(anweisung.trim())} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-violet-700 px-3 text-[13px] font-medium text-white hover:bg-violet-800 disabled:opacity-50">
              {kiLaeuft ? "KI schreibt …" : kern ? "Überarbeiten" : "Entwurf schreiben"}
            </button>
          </div>
          {kiFehler && <p className="mt-2 text-[12px] text-rose-700">{kiFehler}</p>}
        </div>
      )}

      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="text" value={voll} />
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">An</span>
            <input type="email" name="an" required defaultValue={an} className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">Betreff</span>
            <input name="betreff" required maxLength={200} defaultValue={betreff} className={feld} />
          </label>
        </div>
        <div className={`rounded-md border border-zinc-300 bg-white focus-within:border-zinc-900 ${kiLaeuft ? "opacity-60" : ""}`}>
          <p className="border-b border-zinc-100 px-3 py-2 text-[13px] text-zinc-500">{anrede}</p>
          <textarea
            value={kern}
            onChange={(e) => setKern(e.target.value)}
            rows={Math.min(18, Math.max(7, kern.split("\n").length + 2))}
            placeholder="Antwort schreiben … oder oben die KI einen Entwurf schreiben lassen."
            className="block w-full resize-y border-0 px-3 py-2 text-[13px] leading-6 text-zinc-900 outline-none"
          />
          <p className="whitespace-pre-line border-t border-zinc-100 px-3 py-2 text-[12px] text-zinc-400">{gruss}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[13px] text-zinc-700">
            <input type="checkbox" name="sicher" className="h-3.5 w-3.5 accent-zinc-900" />
            Geprüft, jetzt senden
          </label>
          <Senden>Antwort senden</Senden>
          {state.error && (
            <p role="alert" className="text-[13px] text-rose-700">
              {state.error}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}

export { knopf, knopfLeise };
