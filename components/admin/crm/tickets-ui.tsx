"use client";

import { useState, useTransition } from "react";
import { useActionState } from "react";
import { anfrageBeantworten, ticketAendern, ticketEntwurfKi, type TicketFeld } from "@/app/actions/crm";
import { ANFRAGE_STATUS, type AnfrageStatus } from "@/lib/crm-anfragen-typen";
import { KATEGORIEN_TEXT } from "@/lib/crm-anfragen-typen";
import { KAT_LEER, KAT_STIL, STATUS_STIL } from "./tickets-meta";
import { Senden } from "./ui";
import { Funke } from "./assistent";
import { feld, knopf, knopfLeise } from "./stil";

const TZ = "Europe/Berlin";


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
    return <p className="rounded-md border border-[#34d399]/25 bg-[#34d399]/10 px-3 py-2 text-[13px] text-[#a7f3d0]">{state.ok} Das Ticket steht jetzt auf „Wartet auf Antwort“.</p>;

  const voll = `${anrede}\n\n${kern.trim()}\n\n${gruss}`;
  return (
    <div className="space-y-3">
      {kiBereit && (
        <details open={!kern} data-aktiv={kiLaeuft ? "1" : "0"} className="ki-rand group/ki rounded-xl bg-[#131417] p-3.5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-medium">
            <Funke className="h-4 w-4" aktiv={kiLaeuft} />
            <span className="ki-text">{kiLaeuft ? "KI schreibt …" : kern ? "Mit KI umschreiben" : "KI-Entwurf schreiben lassen"}</span>
            <span className="ml-auto text-[10px] text-zinc-400 transition group-open/ki:rotate-90">▶</span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SCHNELL.map((s) => (
              <button key={s} type="button" disabled={kiLaeuft} onClick={() => ki(s)} className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[12px] text-zinc-700 transition hover:border-[#9b72ff]/50 hover:bg-[#9b72ff]/10 hover:text-zinc-900 disabled:opacity-50">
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
              className={feld}
            />
            <button type="button" disabled={kiLaeuft} onClick={() => ki(anweisung.trim())} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[linear-gradient(135deg,#4f8cff,#9b72ff_55%,#e86bb4)] px-3 text-[13px] font-medium text-white shadow-[0_0_18px_-6px_rgba(155,114,255,.8)] transition hover:brightness-110 disabled:opacity-50">
              {kiLaeuft ? "KI schreibt …" : kern ? "Überarbeiten" : "Entwurf schreiben"}
            </button>
          </div>
          {kiFehler && <p className="mt-2 text-[12px] text-rose-700">{kiFehler}</p>}
        </details>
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
        <div className={`rounded-lg border border-white/[0.1] bg-white/[0.03] transition focus-within:border-[#9b72ff]/60 focus-within:ring-[3px] focus-within:ring-[#9b72ff]/15 ${kiLaeuft ? "opacity-60" : ""}`}>
          <p className="border-b border-white/[0.06] px-3 py-2 text-[13px] text-zinc-500">{anrede}</p>
          <textarea
            value={kern}
            onChange={(e) => setKern(e.target.value)}
            rows={Math.min(18, Math.max(7, kern.split("\n").length + 2))}
            placeholder="Antwort schreiben … oder oben die KI einen Entwurf schreiben lassen."
            className="block w-full resize-y border-0 bg-transparent px-3 py-2 text-[13px] leading-6 text-zinc-900 outline-none placeholder:text-zinc-400"
          />
          <p className="whitespace-pre-line border-t border-white/[0.06] px-3 py-2 text-[12px] text-zinc-400">{gruss}</p>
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
