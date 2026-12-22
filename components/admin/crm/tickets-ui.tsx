"use client";

import { useEffect, useState, useTransition } from "react";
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

const NEU = "Neu schreiben mit KI-Wissen";
const SCHNELL = [
  NEU,
  "Kürzer und knapper",
  "Herzlicher formulieren",
  "Termin und Personenzahl bestätigen",
  "Nach Datum, Personenzahl und Anlass fragen",
  "Freundlich absagen – an dem Tag sind wir ausgebucht",
  "Rückruf anbieten",
];

export type Weg = "klaeren" | "einladen" | "absagen";
type Slot = { datum: string; zeit: string };
const ADRESSE = "Wald & Wiese, Bruckdorfer Straße 42, 93161 Sinzing";

/** Termine im Restaurant, 13–16 Uhr: Besichtigungen Mo–Mi und Fr, Vorstellungsgespräche Mo–Fr. */
function erlaubteTage(art: "bewerbung" | "feier" | null): number[] {
  return art === "bewerbung" ? [1, 2, 3, 4, 5] : [1, 2, 3, 5];
}
function tageText(art: "bewerbung" | "feier" | null): string {
  return art === "bewerbung" ? "Mo–Fr" : "Mo–Mi und Fr";
}
function terminErlaubt(x: Slot, art: "bewerbung" | "feier" | null): boolean {
  const tag = new Date(`${x.datum}T12:00:00`).getDay(); // 0 So … 6 Sa
  return erlaubteTage(art).includes(tag) && x.zeit >= "13:00" && x.zeit <= "16:00";
}

/** Feste Auswahl 13:00–16:00 im Viertelstundentakt (der Browser-Zeitwähler zeigt sonst krumme Minuten). */
const UHRZEITEN = Array.from({ length: 13 }, (_, k) => {
  const m = 13 * 60 + k * 15;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

function wochentag(datum: string): string {
  return new Date(`${datum}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long" });
}

function slotText(x: Slot): string {
  const d = new Date(`${x.datum}T12:00:00`);
  const tag = d.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  return `${tag} um ${x.zeit} Uhr`;
}

function terminZeilen(slots: Slot[]): string {
  const ok = slots.filter((x) => x.datum && x.zeit);
  if (ok.length === 1) return slotText(ok[0]);
  return ok.map((x) => `- ${slotText(x)}`).join("\n");
}

const WEGE: Record<"bewerbung" | "feier", Record<Weg, string>> = {
  bewerbung: { klaeren: "Klären", einladen: "Einladen", absagen: "Absagen" },
  feier: { klaeren: "Klären", einladen: "Besichtigung", absagen: "Absagen" },
};

function bewerbungEinladen(slots: Slot[]): string {
  const ok = slots.filter((x) => x.datum && x.zeit);
  return `vielen Dank für Ihre Bewerbung und Ihr Interesse an Wald & Wiese. Wir möchten Sie gern persönlich kennenlernen und laden Sie zu einem Vorstellungsgespräch ein${ok.length > 1 ? ". Zur Auswahl stehen:" : ":"}

${terminZeilen(slots)}

Ort: ${ADRESSE}

Bitte geben Sie uns kurz Bescheid, ${ok.length > 1 ? "welcher Termin Ihnen passt" : "ob der Termin für Sie passt"}. Falls es nicht klappt, schlagen Sie uns gern einen anderen vor. Wir freuen uns auf Sie!`;
}

const BEWERBUNG_ABSAGE = `vielen Dank für Ihre Bewerbung und Ihr Interesse an Wald & Wiese.

Leider müssen wir Ihnen mitteilen, dass wir Ihre Bewerbung nicht berücksichtigen können. Bitte verstehen Sie das nicht als Bewertung Ihrer Person.

Wir wünschen Ihnen für Ihren weiteren Weg alles Gute und viel Erfolg.`;

const FEIER_ABSAGE = `vielen Dank für Ihre Anfrage und Ihr Interesse an Wald & Wiese.

Leider können wir Ihre Feier zu diesem Termin nicht bei uns ausrichten. Das tut uns sehr leid. Wenn ein anderer Termin für Sie infrage kommt, melden Sie sich gern, dann schauen wir, was möglich ist.

Wir wünschen Ihnen trotzdem eine wunderschöne Feier.`;

export function AntwortEditor({
  id,
  an,
  betreff,
  anrede,
  gruss,
  entwurf,
  kiBereit,
  art = null,
  start = "klaeren",
  onGesendet,
}: {
  id: string;
  an: string;
  betreff: string;
  anrede: string;
  gruss: string;
  entwurf: string | null;
  kiBereit: boolean;
  art?: "bewerbung" | "feier" | null;
  /** Vorauswahl, z. B. vom Knopf „Absagen“/„Einladen“ in der Liste. */
  start?: Weg;
  /** Wird nach erfolgreichem Senden aufgerufen (z. B. Dialog schließen). */
  onGesendet?: () => void;
}) {
  const absageSofort = start === "absagen" && art !== null;
  const [kern, setKern] = useState(
    absageSofort ? (art === "bewerbung" ? BEWERBUNG_ABSAGE : FEIER_ABSAGE) : (entwurf ?? ""),
  );
  const [weg, setWeg] = useState<Weg>(art ? start : "klaeren");
  const [betreffWert, setBetreffWert] = useState(
    absageSofort && art === "bewerbung" ? "Ihre Bewerbung bei Wald & Wiese" : betreff,
  );
  const [slots, setSlots] = useState<Slot[]>([{ datum: "", zeit: "" }, { datum: "", zeit: "" }]);
  const [erledigen, setErledigen] = useState(absageSofort);
  const [hinweis, setHinweis] = useState("");
  const [anweisung, setAnweisung] = useState("");
  const [kiFehler, setKiFehler] = useState("");
  const [kiLaeuft, startKi] = useTransition();
  const [state, action] = useActionState(anfrageBeantworten, { error: "" });

  const ki = (a: string) =>
    startKi(async () => {
      setKiFehler("");
      const r = a === NEU ? await ticketEntwurfKi(id, "", "") : await ticketEntwurfKi(id, kern, a);
      if (r.error) setKiFehler(r.error);
      else if (r.text) {
        setKern(r.text);
        setAnweisung("");
      }
    });

  const waehle = (w: Weg) => {
    setWeg(w);
    setHinweis("");
    if (w === "klaeren") {
      setErledigen(false);
      setBetreffWert(betreff);
    }
    if (w === "absagen" && art) {
      setKern(art === "bewerbung" ? BEWERBUNG_ABSAGE : FEIER_ABSAGE);
      setBetreffWert(art === "bewerbung" ? "Ihre Bewerbung bei Wald & Wiese" : betreff);
      setErledigen(true);
    }
    if (w === "einladen") setErledigen(false);
  };

  const einsetzen = () => {
    if (!slots[0].datum || !slots[0].zeit) {
      setHinweis("Bitte mindestens Tag und Uhrzeit für den ersten Termin wählen.");
      return;
    }
    const falsch = slots.find((x) => x.datum && x.zeit && !terminErlaubt(x, art));
    if (falsch) {
      setHinweis(`${slotText(falsch)} geht nicht: Termine nur ${tageText(art)} zwischen 13 und 16 Uhr.`);
      return;
    }
    setHinweis("");
    if (art === "bewerbung") {
      setKern(bewerbungEinladen(slots));
      setBetreffWert("Einladung zum Vorstellungsgespräch bei Wald & Wiese");
      return;
    }
    const t = terminZeilen(slots);
    const anweisung = `Biete eine Besichtigung mit Kennenlern- und Beratungsgespräch an, an diesem Termin bzw. zur Auswahl: ${t.replace(/\n/g, "; ")}. Ort: ${ADRESSE}. Beantworte außerdem die Fragen aus der Mail so gut es unser Wissen hergibt (freie Termine und Zimmer nicht zusagen, sondern sagen, dass wir sie prüfen bzw. beim Termin besprechen). Bitte um kurze Bestätigung des Termins.`;
    if (kiBereit) ki(anweisung);
    else
      setKern(`vielen Dank für Ihre Anfrage und Ihr Interesse an Wald & Wiese. Gern zeigen wir Ihnen unsere Räume und sprechen in Ruhe über Ihre Wünsche. Wir schlagen Ihnen dafür vor:\n\n${t}\n\nOrt: ${ADRESSE}\n\nBitte geben Sie uns kurz Bescheid, ob das für Sie passt.`);
  };

  const gesendet = Boolean(state.ok && !state.error);
  useEffect(() => {
    if (!gesendet || !onGesendet) return;
    const t = setTimeout(onGesendet, 1400);
    return () => clearTimeout(t);
  }, [gesendet, onGesendet]);

  if (gesendet)
    return <p className="rounded-md border border-[#34d399]/25 bg-[#34d399]/10 px-3 py-2 text-[13px] text-[#a7f3d0]">{state.ok} {erledigen ? "Das Ticket ist erledigt." : "Das Ticket steht jetzt auf „Wartet auf Antwort“."}</p>;

  const voll = `${anrede}\n\n${kern.trim()}\n\n${gruss}`;
  return (
    <div className="space-y-3">
      {art && (
        <div className="flex gap-1 rounded-lg border border-white/[0.07] bg-white/[0.02] p-1">
          {(["klaeren", "einladen", "absagen"] as Weg[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => waehle(w)}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                weg === w
                  ? w === "absagen"
                    ? "bg-[#f87171]/15 text-[#fecaca]"
                    : w === "einladen"
                      ? "bg-[#34d399]/15 text-[#c9f5dd]"
                      : "bg-white/[0.08] text-zinc-900"
                  : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900"
              }`}
            >
              {WEGE[art][w]}
            </button>
          ))}
        </div>
      )}

      {art && weg === "einladen" && (
        <div className="rounded-xl border border-[#34d399]/20 bg-[#34d399]/[0.05] p-3.5">
          <p className="mb-2 text-[13px] font-medium text-zinc-900">
            {art === "bewerbung" ? "Termin fürs Vorstellungsgespräch" : "Termin für Besichtigung und Kennenlernen"}
            <span className="ml-2 font-normal text-zinc-500">{tageText(art)}, 13–16 Uhr</span>
          </p>
          <div className="space-y-2">
            {slots.map((x, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="w-16 text-[12px] text-zinc-500">{i === 0 ? "Termin" : "oder"}</span>
                <input
                  type="date"
                  value={x.datum}
                  onChange={(e) => setSlots((a) => a.map((y, j) => (j === i ? { ...y, datum: e.target.value } : y)))}
                  className={`${feld} w-40 [color-scheme:dark]`}
                />
                <select
                  value={x.zeit}
                  onChange={(e) => setSlots((a) => a.map((y, j) => (j === i ? { ...y, zeit: e.target.value } : y)))}
                  className={`${feld} w-28 [color-scheme:dark]`}
                >
                  <option value="">Uhrzeit</option>
                  {UHRZEITEN.map((u) => (
                    <option key={u} value={u}>
                      {u} Uhr
                    </option>
                  ))}
                </select>
                {x.datum && <span className="text-[12px] text-zinc-500">{wochentag(x.datum)}</span>}
                {i === 1 && !x.datum && <span className="text-[12px] text-zinc-400">freiwillig</span>}
                {x.datum && x.zeit && !terminErlaubt(x, art) && (
                  <span className="text-[12px] text-[#fde7b0]">
                    {erlaubteTage(art).includes(new Date(`${x.datum}T12:00:00`).getDay()) ? "nur 13–16 Uhr" : `${wochentag(x.datum)} geht nicht – nur ${tageText(art)}`}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" disabled={kiLaeuft} onClick={einsetzen} className="inline-flex h-8 items-center rounded-md bg-[#34d399] px-3 text-[13px] font-medium text-[#06281a] transition hover:brightness-110 disabled:opacity-50">
              {kiLaeuft ? "KI schreibt …" : art === "bewerbung" ? "Einladung einsetzen" : "Antwort mit Termin schreiben"}
            </button>
            {hinweis && <span className="text-[12px] text-[#fde7b0]">{hinweis}</span>}
            {kiFehler && <span className="text-[12px] text-rose-400">{kiFehler}</span>}
          </div>
        </div>
      )}

      {art && weg === "absagen" && (
        <p className="rounded-lg border border-[#f87171]/20 bg-[#f87171]/[0.06] px-3 py-2 text-[12.5px] text-zinc-700">
          Absage-Text ist eingesetzt. Nach dem Senden wird das Ticket erledigt.
        </p>
      )}

      {kiBereit && weg === "klaeren" && (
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
        {erledigen && <input type="hidden" name="erledigen" value="1" />}
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">An</span>
            <input type="email" name="an" required defaultValue={an} className={feld} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-500">Betreff</span>
            <input name="betreff" required maxLength={200} value={betreffWert} onChange={(e) => setBetreffWert(e.target.value)} className={feld} />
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
          <Senden>{weg === "absagen" ? "Absage senden" : weg === "einladen" ? "Einladung senden" : "Antwort senden"}</Senden>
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
