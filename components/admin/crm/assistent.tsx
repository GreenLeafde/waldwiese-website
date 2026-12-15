"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { assistentSchritt } from "@/app/actions/assistent";
import type { ChatNachricht } from "@/lib/crm-assistent";

type Zeile = { von: "ich" | "ki"; text: string; aenderungen?: string[]; fehler?: boolean };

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
  const [verlauf, setVerlauf] = useState<ChatNachricht[]>([]);
  const [zeilen, setZeilen] = useState<Zeile[]>([]);
  const [eingabe, setEingabe] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const unten = useRef<HTMLDivElement>(null);
  const feld = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (offen) feld.current?.focus();
  }, [offen]);
  useEffect(() => {
    unten.current?.scrollIntoView({ behavior: "smooth" });
  }, [zeilen, laeuft]);

  async function fragen(frage: string) {
    const f = frage.trim();
    if (!f || laeuft) return;
    setEingabe("");
    setZeilen((z) => [...z, { von: "ich", text: f }]);
    setLaeuft(true);
    try {
      const r = await assistentSchritt(verlauf, f);
      if (r.fehler) setZeilen((z) => [...z, { von: "ki", text: r.fehler!, fehler: true }]);
      else {
        setVerlauf(r.nachrichten);
        setZeilen((z) => [...z, { von: "ki", text: r.text, aenderungen: r.aenderungen }]);
        if (r.aenderungen.length) router.refresh();
      }
    } catch {
      setZeilen((z) => [...z, { von: "ki", text: "Verbindung abgebrochen – bitte noch einmal.", fehler: true }]);
    } finally {
      setLaeuft(false);
    }
  }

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
              {VORSCHLAEGE.map((v) => (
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
            <div className="flex items-center gap-2 text-[12px] text-zinc-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> schaut nach …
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
