"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ChatNachricht } from "@/lib/crm-assistent";

type Zeile = { von: "ich" | "ki"; text: string; aenderungen?: string[]; fehler?: boolean; schritte?: string[] };
type Bezug = { art: "feier" | "ticket"; titel: string; seite: string } | null;

const SPEICHER = "ww-assistent";

/** Welche Feier / welches Ticket gerade offen ist (aus Pfad + Überschrift der Seite). */
function bezugAus(pfad: string): Bezug {
  const m = pfad.match(/^\/admin\/(events|anfragen)\/([0-9a-f-]{8,})/);
  if (!m) return null;
  const h1 = typeof document !== "undefined" ? document.querySelector("main h1")?.textContent?.trim() : "";
  const titel = (h1 || (m[1] === "events" ? "diese Feier" : "dieses Ticket")).slice(0, 120);
  return m[1] === "events"
    ? { art: "feier", titel, seite: `Feier „${titel}“ (id ${m[2]})` }
    : { art: "ticket", titel, seite: `Ticket „${titel}“ (id ${m[2]})` };
}

const VORSCHLAEGE_FEIER = ["Was fehlt bei dieser Feier noch?", "Fass diese Feier kurz zusammen", "Erinner mich 3 Tage vorher an die Personenzahl"];
const VORSCHLAEGE_TICKET = ["Worum geht es hier, was ist zu tun?", "Schreib mir einen Antwortentwurf", "Wiedervorlage in einer Woche"];
const VORSCHLAEGE = [
  "Was steht heute und diese Woche an?",
  "Was bleibt gerade liegen?",
  "Wie laufen die eigenen Events?",
  "Welche Feiern haben noch keine Bestellung?",
];

/** Minimales Markdown: **fett**, interne Links, Aufzählungen mit "- ". */
function Inline({ text }: { text: string }) {
  const teile = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {teile.map((t, i) => {
        const fett = t.match(/^\*\*([^*]+)\*\*$/);
        if (fett) return <strong key={i} className="font-semibold text-zinc-900">{fett[1]}</strong>;
        const link = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const intern = link[2].startsWith("/admin");
          return intern ? (
            <Link key={i} href={link[2]} className="text-sky-700 underline decoration-sky-700/40 underline-offset-2 hover:decoration-sky-700">
              {link[1]}
            </Link>
          ) : (
            <span key={i}>{link[1]}</span>
          );
        }
        return <span key={i}>{t}</span>;
      })}
    </>
  );
}

function Text({ text }: { text: string }) {
  // Zeilen gruppieren: aufeinanderfolgende "- "-Zeilen werden eine Liste, der Rest Absätze.
  const gruppen: { liste: boolean; zeilen: string[] }[] = [];
  for (const z of text.split("\n")) {
    if (!z.trim()) {
      gruppen.push({ liste: false, zeilen: [] });
      continue;
    }
    const liste = /^\s*[-•*]\s+/.test(z);
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.liste === liste && letzte.zeilen.length) letzte.zeilen.push(liste ? z.replace(/^\s*[-•*]\s+/, "") : z);
    else gruppen.push({ liste, zeilen: [liste ? z.replace(/^\s*[-•*]\s+/, "") : z] });
  }
  return (
    <div className="space-y-2">
      {gruppen
        .filter((g) => g.zeilen.length)
        .map((g, i) =>
          g.liste ? (
            <ul key={i} className="space-y-1">
              {g.zeilen.map((z, j) => (
                <li key={j} className="flex gap-2">
                  <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-zinc-400" />
                  <span>
                    <Inline text={z} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p key={i} className="whitespace-pre-line">
              <Inline text={g.zeilen.join("\n")} />
            </p>
          ),
        )}
    </div>
  );
}


type Wichtig = { href: string; titel: string; text: string; dringend: boolean };

/** KI-Funke: zwei Sterne im Verlauf violett → himmelblau. */
export function Funke({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="ki-verlauf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <path fill="url(#ki-verlauf)" d="M10 2.5c.5 3.9 2.6 6 6.5 6.5-3.9.5-6 2.6-6.5 6.5-.5-3.9-2.6-6-6.5-6.5 3.9-.5 6-2.6 6.5-6.5Z" />
      <path fill="url(#ki-verlauf)" d="M18 13c.3 2.2 1.5 3.4 3.7 3.7-2.2.3-3.4 1.5-3.7 3.7-.3-2.2-1.5-3.4-3.7-3.7 2.2-.3 3.4-1.5 3.7-3.7Z" />
    </svg>
  );
}

function Schritte({ liste, aktiv }: { liste: string[]; aktiv?: boolean }) {
  if (!liste.length) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {liste.map((t, j) => {
        const laeuft = aktiv && j === liste.length - 1;
        return (
          <span
            key={j}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] ${laeuft ? "border-violet-200 bg-violet-50 text-violet-700" : "border-zinc-200 text-zinc-500"}`}
          >
            {laeuft ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" /> : <span className="text-emerald-500">✓</span>}
            {t}
          </span>
        );
      })}
    </div>
  );
}

function Kopieren({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        });
      }}
      className="rounded px-1.5 py-0.5 text-[11px] text-zinc-400 opacity-0 transition-opacity hover:bg-zinc-100 hover:text-zinc-800 group-hover:opacity-100"
    >
      {ok ? "Kopiert ✓" : "Kopieren"}
    </button>
  );
}

/** Der eigentliche Chat – in der Seitenleiste (Drawer) und auf /admin/assistent. */
export function Chat({ vollbild = false, zu }: { vollbild?: boolean; zu?: () => void }) {
  const router = useRouter();
  const pfad = usePathname();
  const [verlauf, setVerlauf] = useState<ChatNachricht[]>([]);
  const [zeilen, setZeilen] = useState<Zeile[]>([]);
  const [eingabe, setEingabe] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [live, setLive] = useState<{ text: string; schritte: string[] }>({ text: "", schritte: [] });
  const [bezug, setBezug] = useState<Bezug>(null);
  const [mitBezug, setMitBezug] = useState(true);
  const [wichtig, setWichtig] = useState<Wichtig[] | null>(null);
  const [bereit, setBereit] = useState(false);
  const unten = useRef<HTMLDivElement>(null);
  const feld = useRef<HTMLTextAreaElement>(null);

  // Verlauf überlebt Neuladen und Seitenwechsel (nur in diesem Tab).
  useEffect(() => {
    try {
      const roh = sessionStorage.getItem(SPEICHER);
      if (roh) {
        const d = JSON.parse(roh) as { verlauf: ChatNachricht[]; zeilen: Zeile[] };
        setVerlauf(d.verlauf ?? []);
        setZeilen(d.zeilen ?? []);
      }
    } catch {}
    setBereit(true);
    fetch("/api/admin/assistent")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setWichtig(d?.wichtig ?? []))
      .catch(() => setWichtig([]));
  }, []);
  useEffect(() => {
    if (!bereit) return;
    try {
      sessionStorage.setItem(SPEICHER, JSON.stringify({ verlauf, zeilen }));
    } catch {}
  }, [verlauf, zeilen, bereit]);

  useEffect(() => {
    if (vollbild) return;
    // Überschrift ist erst nach dem Rendern der Seite da.
    const t = setTimeout(() => {
      setBezug(bezugAus(pfad));
      setMitBezug(true);
    }, 150);
    return () => clearTimeout(t);
  }, [pfad, vollbild]);

  useEffect(() => {
    feld.current?.focus();
  }, []);
  useEffect(() => {
    unten.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [zeilen, live]);

  async function fragen(frage: string) {
    const f = frage.trim();
    if (!f || laeuft) return;
    setEingabe("");
    setZeilen((z) => [...z, { von: "ich", text: f }]);
    setLaeuft(true);
    setLive({ text: "", schritte: [] });
    const schritte: string[] = [];
    try {
      const res = await fetch("/api/admin/assistent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ verlauf, frage: f, seite: bezug && mitBezug ? bezug.seite : "" }),
      });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const leser = res.body.getReader();
      const dec = new TextDecoder();
      let puffer = "";
      let fertig = false;
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        puffer += dec.decode(value, { stream: true });
        let i;
        while ((i = puffer.indexOf("\n")) >= 0) {
          const zeile = puffer.slice(0, i);
          puffer = puffer.slice(i + 1);
          if (!zeile.trim()) continue;
          const e = JSON.parse(zeile);
          if (e.typ === "text") setLive((l) => ({ ...l, text: l.text + e.delta }));
          else if (e.typ === "neu") setLive((l) => ({ ...l, text: "" }));
          else if (e.typ === "werkzeug") {
            if (!schritte.includes(e.text)) schritte.push(e.text);
            setLive({ text: "", schritte: [...schritte] });
          } else if (e.typ === "fehler") {
            fertig = true;
            setZeilen((z) => [...z, { von: "ki", text: e.text, fehler: true }]);
          } else if (e.typ === "fertig") {
            fertig = true;
            setVerlauf(e.nachrichten);
            setZeilen((z) => [...z, { von: "ki", text: e.text, aenderungen: e.aenderungen, schritte: [...schritte] }]);
            if (e.aenderungen.length) router.refresh();
          }
        }
      }
      if (!fertig) throw new Error("abgebrochen");
    } catch {
      setZeilen((z) => [...z, { von: "ki", text: "Verbindung abgebrochen – bitte noch einmal.", fehler: true }]);
    } finally {
      setLaeuft(false);
      setLive({ text: "", schritte: [] });
    }
  }

  const vorschlaege = bezug?.art === "feier" ? VORSCHLAEGE_FEIER : bezug?.art === "ticket" ? VORSCHLAEGE_TICKET : VORSCHLAEGE;
  const breite = vollbild ? "mx-auto w-full max-w-3xl" : "";
  const schrift = vollbild ? "text-[14.5px]" : "text-[13.5px]";

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!vollbild && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-zinc-200 px-4">
          <Funke />
          <p className="text-[13px] font-semibold text-zinc-900">Assistent</p>
          <span className="text-[11px] text-zinc-400">Strg J</span>
          <div className="ml-auto flex items-center gap-1">
            {zeilen.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setVerlauf([]);
                  setZeilen([]);
                }}
                className="rounded-md px-2 py-1 text-[12px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                Neu
              </button>
            )}
            <Link href="/admin/assistent" onClick={zu} title="Als eigene Seite öffnen" className="rounded-md px-2 py-1 text-[12px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
              Groß ↗
            </Link>
            <button type="button" onClick={zu} aria-label="Schließen" className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
              ✕
            </button>
          </div>
        </div>
      )}

      <div className={`min-h-0 flex-1 overflow-y-auto ${vollbild ? "px-2 py-6" : "px-4 py-4"} ${schrift} leading-relaxed text-zinc-700`}>
        <div className={breite}>
          {zeilen.length === 0 && (
            <div>
              <div className={`mb-5 flex items-center gap-3 ${vollbild ? "mt-6" : ""}`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/25 to-sky-500/25 ring-1 ring-inset ring-violet-400/30">
                  <Funke className="h-5 w-5" />
                </span>
                <div>
                  <p className={`font-semibold text-zinc-900 ${vollbild ? "text-lg" : "text-[14px]"}`}>Was soll ich erledigen?</p>
                  <p className="text-[12px] text-zinc-500">Ich lese Feiern, Tickets und Termine, lege an, ändere und hake ab. Mails schicke ich nie selbst.</p>
                </div>
              </div>

              {wichtig && wichtig.length > 0 && !bezug && (
                <div className="mb-5">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-zinc-400">Gerade wichtig</p>
                  <div className={`grid gap-1.5 ${vollbild ? "sm:grid-cols-2" : ""}`}>
                    {wichtig.map((w, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => fragen(`Hilf mir bei: ${w.titel} – ${w.text}. Was ist zu tun? Wenn du es selbst erledigen kannst, schlag es vor.`)}
                        className="group flex items-start gap-2.5 rounded-lg border border-zinc-200 px-3 py-2 text-left hover:border-violet-300 hover:bg-violet-50"
                      >
                        <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${w.dringend ? "bg-rose-500" : "bg-zinc-400"}`} />
                        <span className="min-w-0 text-[12.5px] leading-snug">
                          <span className="font-medium text-zinc-900">{w.titel}</span>
                          <span className={w.dringend ? " text-rose-600" : " text-zinc-500"}> – {w.text}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-zinc-400">{bezug ? (bezug.art === "feier" ? "Zu dieser Feier" : "Zu diesem Ticket") : "Frag zum Beispiel"}</p>
              <div className={`grid gap-1.5 ${vollbild ? "sm:grid-cols-2" : ""}`}>
                {vorschlaege.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => fragen(v)}
                    className="rounded-lg border border-zinc-200 px-3 py-2 text-left text-[13px] text-zinc-800 hover:border-violet-300 hover:bg-violet-50"
                  >
                    {v}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-[12px] text-zinc-400">Auch Aufträge gehen: „Setz bei Meisl Beginn auf 18 Uhr und Sven als zuständig“ · „Erinner mich Dienstag an die Menüprobe“ · „Mach aus dem Funkhaus-Ticket eine Feier“</p>
            </div>
          )}

          <div className="space-y-5">
            {zeilen.map((z, i) =>
              z.von === "ich" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-100 px-3.5 py-2 text-zinc-900">{z.text}</div>
                </div>
              ) : (
                <div key={i} className="group flex gap-2.5">
                  <span className="mt-0.5 shrink-0">
                    <Funke className="h-4 w-4" />
                  </span>
                  <div className={`min-w-0 flex-1 ${z.fehler ? "text-rose-700" : ""}`}>
                    <Schritte liste={z.schritte ?? []} />
                    <Text text={z.text} />
                    {z.aenderungen && z.aenderungen.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {z.aenderungen.map((a, j) => (
                          <li key={j} className="flex items-center gap-2 rounded-md bg-emerald-50 px-2.5 py-1.5 text-[12px] text-emerald-800">
                            <span>✓</span> {a}
                          </li>
                        ))}
                      </ul>
                    )}
                    {!z.fehler && (
                      <div className="mt-1 -ml-1.5">
                        <Kopieren text={z.text} />
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            {laeuft && (
              <div className="flex gap-2.5">
                <span className="mt-0.5 shrink-0 animate-pulse">
                  <Funke className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <Schritte liste={live.schritte} aktiv={!live.text} />
                  {live.text ? (
                    <Text text={live.text} />
                  ) : (
                    live.schritte.length === 0 && (
                      <span className="bg-gradient-to-r from-violet-400 via-sky-400 to-violet-400 bg-[length:200%_100%] bg-clip-text text-[13px] text-transparent animate-[ki-schimmer_1.6s_linear_infinite]">
                        denkt nach …
                      </span>
                    )
                  )}
                </div>
              </div>
            )}
            <div ref={unten} />
          </div>
        </div>
      </div>

      <form
        className={`shrink-0 ${vollbild ? "px-2 pb-4 pt-2" : "border-t border-zinc-200 p-3"}`}
        onSubmit={(e) => {
          e.preventDefault();
          fragen(eingabe);
        }}
      >
        <div className={breite}>
          {bezug && (
            <div className="mb-2 flex items-center gap-2 text-[12px]">
              <button
                type="button"
                onClick={() => setMitBezug((v) => !v)}
                title={mitBezug ? "Bezug weglassen" : "Bezug zur offenen Seite herstellen"}
                className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-md border px-2 py-0.5 ${mitBezug ? "border-violet-200 bg-violet-50 text-violet-800" : "border-zinc-200 text-zinc-400 line-through"}`}
              >
                <span className="text-[10px] uppercase tracking-wide opacity-70">{bezug.art === "feier" ? "Feier" : "Ticket"}</span>
                <span className="truncate">{bezug.titel}</span>
              </button>
            </div>
          )}
          <div className="rounded-xl bg-gradient-to-r from-violet-500/50 via-sky-500/40 to-violet-500/50 p-px">
            <div className="flex items-end gap-2 rounded-[11px] bg-zinc-50 p-1.5">
              <textarea
                ref={feld}
                value={eingabe}
                onChange={(e) => setEingabe(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    fragen(eingabe);
                  }
                }}
                rows={vollbild ? 3 : 2}
                maxLength={4000}
                placeholder="Frag etwas oder gib einen Auftrag …"
                className="min-h-10 flex-1 resize-none bg-transparent px-1.5 py-1 text-[13.5px] text-zinc-900 outline-none placeholder:text-zinc-400"
              />
              <button
                type="submit"
                disabled={laeuft || !eingabe.trim()}
                className="h-8 shrink-0 rounded-lg bg-gradient-to-r from-violet-400 to-sky-400 px-3 text-[13px] font-semibold text-white hover:brightness-110 disabled:opacity-40"
              >
                Senden
              </button>
            </div>
          </div>
          {vollbild && zeilen.length > 0 && (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setVerlauf([]);
                  setZeilen([]);
                }}
                className="rounded-md px-2 py-1 text-[12px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                Neues Gespräch
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}

export function Assistent({ offen, zu }: { offen: boolean; zu: () => void }) {
  if (!offen) return null;
  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full border-l border-zinc-200 bg-white shadow-[-24px_0_48px_-24px_rgba(139,92,246,0.25)] sm:w-[420px] print:hidden">
      <Chat zu={zu} />
    </aside>
  );
}
