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

export function Assistent({ offen, zu }: { offen: boolean; zu: () => void }) {
  const router = useRouter();
  const pfad = usePathname();
  const [verlauf, setVerlauf] = useState<ChatNachricht[]>([]);
  const [zeilen, setZeilen] = useState<Zeile[]>([]);
  const [eingabe, setEingabe] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [live, setLive] = useState<{ text: string; schritte: string[] }>({ text: "", schritte: [] });
  const [bezug, setBezug] = useState<Bezug>(null);
  const [mitBezug, setMitBezug] = useState(true);
  const unten = useRef<HTMLDivElement>(null);
  const feld = useRef<HTMLTextAreaElement>(null);
  const [bereit, setBereit] = useState(false);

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
  }, []);
  useEffect(() => {
    if (!bereit) return;
    try {
      sessionStorage.setItem(SPEICHER, JSON.stringify({ verlauf, zeilen }));
    } catch {}
  }, [verlauf, zeilen, bereit]);

  useEffect(() => {
    // Überschrift ist erst nach dem Rendern der Seite da.
    const t = setTimeout(() => {
      setBezug(bezugAus(pfad));
      setMitBezug(true);
    }, 150);
    return () => clearTimeout(t);
  }, [pfad, offen]);

  useEffect(() => {
    if (offen) feld.current?.focus();
  }, [offen]);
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

  if (!offen) return null;
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-zinc-200 bg-white sm:w-[420px] print:hidden">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-zinc-200 px-4">
        <span className="h-2 w-2 rounded-full bg-sky-500" />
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
          <button type="button" onClick={zu} aria-label="Schließen" className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
            ✕
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 text-[13.5px] leading-relaxed text-zinc-700">
        {zeilen.length === 0 && (
          <div>
            <p className="mb-3 text-zinc-500">Frag mich nach Feiern, Tickets, Terminen oder eigenen Events – oder sag mir, was ich anlegen soll. Ich lege Aufgaben, Termine und Notizen an, verschicke aber nichts.</p>
            <div className="flex flex-col gap-1.5">
              {vorschlaege.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => fragen(v)}
                  className="rounded-lg border border-zinc-200 px-3 py-2 text-left text-[13px] text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50"
                >
                  {v}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[12px] text-zinc-400">Beispiel: „Erinner mich Dienstag an die Menüprobe mit Sembera.“</p>
          </div>
        )}
        <div className="space-y-4">
          {zeilen.map((z, i) =>
            z.von === "ich" ? (
              <div key={i} className="ml-10 rounded-lg bg-zinc-100 px-3 py-2 text-zinc-900">
                {z.text}
              </div>
            ) : (
              <div key={i} className={z.fehler ? "text-rose-700" : ""}>
                {z.schritte && z.schritte.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-zinc-400">
                    {z.schritte.map((t, j) => (
                      <span key={j} className="inline-flex items-center gap-1"><span className="text-emerald-500">✓</span>{t}</span>
                    ))}
                  </div>
                )}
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
              </div>
            ),
          )}
          {laeuft && (
            <div>
              {live.schritte.length > 0 && (
                <div className="mb-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-zinc-400">
                  {live.schritte.map((t, j) => (
                    <span key={j} className="inline-flex items-center gap-1">
                      {j === live.schritte.length - 1 && !live.text ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> : <span className="text-emerald-500">✓</span>}
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {live.text ? (
                <Text text={live.text} />
              ) : (
                live.schritte.length === 0 && (
                  <div className="flex items-center gap-2 text-[12px] text-zinc-400">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> denkt nach …
                  </div>
                )
              )}
            </div>
          )}
          <div ref={unten} />
        </div>
      </div>

      <form
        className="shrink-0 border-t border-zinc-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          fragen(eingabe);
        }}
      >
        {bezug && (
          <div className="mb-2 flex items-center gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => setMitBezug((v) => !v)}
              title={mitBezug ? "Bezug weglassen" : "Bezug zur offenen Seite herstellen"}
              className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-md border px-2 py-0.5 ${mitBezug ? "border-sky-200 bg-sky-50 text-sky-800" : "border-zinc-200 text-zinc-400 line-through"}`}
            >
              <span className="text-[10px] uppercase tracking-wide opacity-70">{bezug.art === "feier" ? "Feier" : "Ticket"}</span>
              <span className="truncate">{bezug.titel}</span>
            </button>
          </div>
        )}
        <div className="flex items-end gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 focus-within:border-zinc-400">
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
            rows={2}
            maxLength={4000}
            placeholder="Frag etwas oder gib einen Auftrag …"
            className="min-h-10 flex-1 resize-none bg-transparent px-1.5 py-1 text-[13px] text-zinc-900 outline-none placeholder:text-zinc-400"
          />
          <button
            type="submit"
            disabled={laeuft || !eingabe.trim()}
            className="h-8 shrink-0 rounded-md bg-waldgruen px-3 text-[13px] font-medium text-white hover:bg-waldgruen-dark disabled:opacity-40"
          >
            Senden
          </button>
        </div>
      </form>
    </aside>
  );
}
