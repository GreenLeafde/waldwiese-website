"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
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

/** KI-Zeichen: Vierzack mit Blau-Violett-Rosa-Verlauf; `aktiv` lässt ihn schneller funkeln. */
export function Funke({ className = "h-4 w-4", aktiv = false }: { className?: string; aktiv?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" className={`ki-funke ${aktiv ? "ki-funke-schnell" : ""} ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`kf${id}`} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4f8cff" />
          <stop offset=".5" stopColor="#9b72ff" />
          <stop offset="1" stopColor="#e86bb4" />
        </linearGradient>
      </defs>
      <path fill={`url(#kf${id})`} d="M12 1.5c.55 5.6 4.9 9.95 10.5 10.5-5.6.55-9.95 4.9-10.5 10.5C11.45 16.9 7.1 12.55 1.5 12 7.1 11.45 11.45 7.1 12 1.5Z" />
    </svg>
  );
}

const Pfeil = () => (
  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 8h10M9 4l4 4-4 4" />
  </svg>
);

function Schritte({ liste, aktiv }: { liste: string[]; aktiv?: boolean }) {
  if (!liste.length) return null;
  return (
    <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-zinc-400">
      {liste.map((t, j) => {
        const laeuft = aktiv && j === liste.length - 1;
        return (
          <span key={j} className="inline-flex items-center gap-1.5">
            {j > 0 && <span className="text-zinc-300">·</span>}
            {laeuft ? null : <span className="text-[#4cb782]">✓</span>}
            <span className={laeuft ? "ki-text font-medium" : ""}>{t}</span>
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
      className="rounded px-1.5 py-0.5 text-[11.5px] text-zinc-400 opacity-0 transition-opacity hover:bg-white/[0.05] hover:text-zinc-800 group-hover:opacity-100"
    >
      {ok ? "Kopiert" : "Kopieren"}
    </button>
  );
}

const IconKnopf = ({ titel, onClick, children }: { titel: string; onClick?: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} title={titel} aria-label={titel} className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-900">
    {children}
  </button>
);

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

  // Frage, die auf einer anderen Seite (z. B. „Heute“) eingetippt wurde.
  useEffect(() => {
    if (!bereit) return;
    const start = sessionStorage.getItem("ww-frage-start");
    if (!start) return;
    sessionStorage.removeItem("ww-frage-start");
    fragen(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bereit]);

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
  const breite = vollbild ? "mx-auto w-full max-w-[680px]" : "";
  const neu = () => {
    setVerlauf([]);
    setZeilen([]);
  };
  const Zeile = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      onClick={onClick}
      className="group -mx-2 flex w-[calc(100%+1rem)] items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
    >
      {children}
      <span className="ml-auto mt-0.5 shrink-0 text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100">
        <Pfeil />
      </span>
    </button>
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {vollbild && (
        <div className="ki-aura" aria-hidden>
          <span className="left-[18%] top-[-12%] h-[340px] w-[420px] bg-[#4f8cff]/25" />
          <span className="right-[12%] top-[2%] h-[300px] w-[380px] bg-[#9b72ff]/25 [animation-delay:-3s]" />
          <span className="bottom-[-18%] left-[38%] h-[260px] w-[360px] bg-[#e86bb4]/15 [animation-delay:-6s]" />
        </div>
      )}
      {!vollbild && (
        <div className="flex h-12 shrink-0 items-center gap-1 border-b border-white/[0.06] pl-4 pr-2">
          <Funke className="mr-1 h-4 w-4" aktiv={laeuft} />
          <p className="text-[13px] font-medium text-zinc-900">Assistent</p>
          <div className="ml-auto flex items-center">
            {zeilen.length > 0 && (
              <IconKnopf titel="Neues Gespräch" onClick={neu}>
                <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M8 3.5v9M3.5 8h9" /></svg>
              </IconKnopf>
            )}
            <Link href="/admin/assistent" onClick={zu} title="Als Seite öffnen" aria-label="Als Seite öffnen" className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-900">
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" /></svg>
            </Link>
            <IconKnopf titel="Schließen" onClick={zu}>
              <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="m4 4 8 8M12 4l-8 8" /></svg>
            </IconKnopf>
          </div>
        </div>
      )}

      <div className={`relative min-h-0 flex-1 overflow-y-auto ${vollbild ? "px-4 pb-6 pt-10" : "px-4 py-5"} text-[13.5px] leading-[1.6] text-zinc-700`}>
        <div className={breite}>
          {zeilen.length === 0 && (
            <div>
              <div className={`mb-4 ${vollbild ? "" : "hidden"}`}><Funke className="h-9 w-9" /></div>
              <h2 className={`ki-text font-semibold tracking-[-0.02em] ${vollbild ? "text-[32px] leading-tight" : "text-[18px]"}`}>
                {bezug ? (bezug.art === "feier" ? "Was soll ich bei dieser Feier tun?" : "Was soll ich mit diesem Ticket tun?") : "Wie kann ich helfen?"}
              </h2>
              <p className="mt-1 text-[12.5px] text-zinc-500">Liest Feiern, Tickets und Termine. Legt an, ändert und hakt ab. Mails verschickst du selbst.</p>

              {wichtig && wichtig.length > 0 && !bezug && (
                <div className="ki-auf mt-7" style={{ animationDelay: "80ms" }}>
                  <p className="mb-1 text-[11.5px] font-medium text-zinc-400">Gerade wichtig</p>
                  {wichtig.map((w, i) => (
                    <Zeile key={i} onClick={() => fragen(`Hilf mir bei: ${w.titel} – ${w.text}. Was ist zu tun? Wenn du es selbst erledigen kannst, schlag es vor.`)}>
                      <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${w.dringend ? "bg-[#eb5757]" : "bg-zinc-400"}`} />
                      <span className="min-w-0 text-[13px] leading-snug">
                        <span className="text-zinc-900">{w.titel}</span>
                        <span className="text-zinc-500"> · {w.text}</span>
                      </span>
                    </Zeile>
                  ))}
                </div>
              )}

              <div className="ki-auf mt-6" style={{ animationDelay: "160ms" }}>
                <p className="mb-1 text-[11.5px] font-medium text-zinc-400">Vorschläge</p>
                {vorschlaege.map((v) => (
                  <Zeile key={v} onClick={() => fragen(v)}>
                    <span className="text-[13px] text-zinc-700 group-hover:text-zinc-900">{v}</span>
                  </Zeile>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-6">
            {zeilen.map((z, i) =>
              z.von === "ich" ? (
                <div key={i} className="ki-auf flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-line rounded-lg bg-white/[0.06] px-3 py-1.5 text-zinc-900">{z.text}</div>
                </div>
              ) : (
                <div key={i} className={`ki-auf group flex gap-3 ${z.fehler ? "text-[#eb5757]" : ""}`}>
                  <Funke className="mt-1 h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                  <Schritte liste={z.schritte ?? []} />
                  <Text text={z.text} />
                  {z.aenderungen && z.aenderungen.length > 0 && (
                    <ul className="mt-2.5 space-y-1 border-l border-[#4cb782]/50 pl-3">
                      {z.aenderungen.map((a, j) => (
                        <li key={j} className="text-[12.5px] text-zinc-600">
                          <span className="text-[#4cb782]">✓</span> {a}
                        </li>
                      ))}
                    </ul>
                  )}
                  {!z.fehler && (
                    <div className="-ml-1.5 mt-1">
                      <Kopieren text={z.text} />
                    </div>
                  )}
                  </div>
                </div>
              ),
            )}
            {laeuft && (
              <div className="ki-auf flex gap-3">
                <Funke className="mt-1 h-4 w-4 shrink-0" aktiv />
                <div className="min-w-0 flex-1">
                <Schritte liste={live.schritte} aktiv={!live.text} />
                {live.text ? (
                  <Text text={live.text} />
                ) : (
                  live.schritte.length === 0 && (
                    <span className="ki-text text-[13px] font-medium">denkt nach …</span>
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
        className={`relative shrink-0 ${vollbild ? "px-4 pb-6" : "px-3 pb-3"}`}
        onSubmit={(e) => {
          e.preventDefault();
          fragen(eingabe);
        }}
      >
        <div className={breite}>
          <div data-aktiv={laeuft ? "1" : "0"} className="ki-rand rounded-xl bg-[#131417]">
            {bezug && (
              <div className="px-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMitBezug((v) => !v)}
                  title={mitBezug ? "Bezug weglassen" : "Bezug herstellen"}
                  className={`inline-flex max-w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-[12px] transition-colors ${mitBezug ? "bg-white/[0.06] text-zinc-700" : "text-zinc-400 line-through"}`}
                >
                  <span className="text-zinc-400">{bezug.art === "feier" ? "Feier" : "Ticket"}</span>
                  <span className="truncate">{bezug.titel}</span>
                </button>
              </div>
            )}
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
              placeholder={bezug && mitBezug ? "Frag zu dieser Seite oder gib einen Auftrag …" : "Frag etwas oder gib einen Auftrag …"}
              className="block w-full resize-none bg-transparent px-3 pt-2.5 text-[13.5px] text-zinc-900 outline-none placeholder:text-zinc-400"
            />
            <div className="flex items-center gap-2 px-2.5 pb-2">
              <span className="text-[11.5px] text-zinc-400">Enter senden · Shift+Enter neue Zeile</span>
              {vollbild && zeilen.length > 0 && (
                <button type="button" onClick={neu} className="ml-auto rounded px-1.5 py-0.5 text-[11.5px] text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-900">
                  Neues Gespräch
                </button>
              )}
              <button
                type="submit"
                disabled={laeuft || !eingabe.trim()}
                aria-label="Senden"
                className={`${vollbild && zeilen.length > 0 ? "" : "ml-auto"} flex h-8 w-8 items-center justify-center rounded-full bg-[linear-gradient(135deg,#4f8cff,#9b72ff_55%,#e86bb4)] text-white shadow-[0_0_20px_-4px_rgba(155,114,255,.7)] transition hover:brightness-110 disabled:opacity-30 disabled:shadow-none`}
              >
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

export function Assistent({ offen, zu }: { offen: boolean; zu: () => void }) {
  if (!offen) return null;
  return (
    <aside className="fixed inset-0 z-40 bg-[var(--crm-panel)] sm:inset-auto sm:bottom-2 sm:right-2 sm:top-2 sm:w-[420px] sm:rounded-[10px] sm:border sm:border-white/[0.08] sm:shadow-[0_8px_40px_rgba(0,0,0,0.5),0_0_80px_-20px_rgba(155,114,255,0.35)] ki-auf print:hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#4f8cff,#9b72ff,#e86bb4,transparent)] opacity-70" aria-hidden />
      <Chat zu={zu} />
    </aside>
  );
}

/** Eingabezeile mit KI-Leuchtrand für andere Seiten: schickt die Frage an die Assistent-Seite. */
export function KiZeile({ vorschlaege = [] }: { vorschlaege?: string[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const los = (f: string) => {
    const q = f.trim();
    if (!q) return;
    sessionStorage.setItem("ww-frage-start", q);
    router.push("/admin/assistent");
  };
  return (
    <div className="ki-auf">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          los(text);
        }}
        className="ki-rand flex items-center gap-3 rounded-xl bg-[#131417] py-2 pl-4 pr-2"
      >
        <Funke className="h-5 w-5 shrink-0" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Frag die KI oder gib ihr einen Auftrag …"
          className="min-w-0 flex-1 bg-transparent text-[14px] text-zinc-900 outline-none placeholder:text-zinc-400"
        />
        <button
          type="submit"
          aria-label="Fragen"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#4f8cff,#9b72ff_55%,#e86bb4)] text-white shadow-[0_0_20px_-4px_rgba(155,114,255,.7)] hover:brightness-110"
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
        </button>
      </form>
      {vorschlaege.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {vorschlaege.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => los(v)}
              className="rounded-full border border-white/[0.07] px-3 py-1 text-[12px] text-zinc-500 hover:border-[#9b72ff]/50 hover:bg-[#9b72ff]/10 hover:text-zinc-900"
            >
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
