"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { antwortVorlage } from "@/app/actions/crm";
import { AntwortEditor } from "./tickets-ui";
import { ticketAendern, ticketAktion } from "@/app/actions/crm";
import { KATEGORIEN_TEXT } from "@/lib/crm-anfragen-typen";
import { KAT_LEER, KAT_STIL, type TicketZeile } from "./tickets-meta";

const TZ = "Europe/Berlin";
const tagIso = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: TZ });
const kurz = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

function wann(ms: number, heute: string, gestern: string) {
  const t = tagIso(ms);
  if (t === heute) return `heute ${new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(ms))}`;
  if (t === gestern) return "gestern";
  return kurz(t);
}

/** Was zu tun ist — die Gruppen der Ansicht „Zu tun“. */
const GRUPPEN = [
  { key: "antworten", titel: "Antworten", leer: "Niemand wartet auf eine Antwort.", farbe: "emerald" },
  { key: "bezahlen", titel: "Bezahlen", leer: "Keine offenen Rechnungen.", farbe: "amber" },
  { key: "pruefen", titel: "Prüfen", leer: "Nichts zu prüfen.", farbe: "sky" },
  { key: "bewerbung", titel: "Bewerbungen", leer: "Keine Bewerbungen.", farbe: "fuchsia" },
  { key: "neu", titel: "Noch nicht bewertet", leer: "", farbe: "zinc" },
] as const;
type GruppeKey = (typeof GRUPPEN)[number]["key"];
const gruppeVon = (z: TicketZeile): GruppeKey => (z.kategorie === "bewerbung" ? "bewerbung" : (z.aktion as GruppeKey) ?? "neu");

/* Feste Klassen je Farbe (Tailwind braucht sie als ganzen Text). */
const FARBE = {
  emerald: { chipAn: "bg-white/[0.08] text-zinc-900 ring-1 ring-inset ring-white/[0.12]", chipAus: "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900", streifen: "bg-emerald-500", titel: "text-zinc-900" },
  amber: { chipAn: "bg-white/[0.08] text-zinc-900 ring-1 ring-inset ring-white/[0.12]", chipAus: "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900", streifen: "bg-amber-400", titel: "text-zinc-900" },
  sky: { chipAn: "bg-white/[0.08] text-zinc-900 ring-1 ring-inset ring-white/[0.12]", chipAus: "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900", streifen: "bg-sky-400", titel: "text-zinc-900" },
  fuchsia: { chipAn: "bg-white/[0.08] text-zinc-900 ring-1 ring-inset ring-white/[0.12]", chipAus: "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900", streifen: "bg-fuchsia-400", titel: "text-zinc-900" },
  zinc: { chipAn: "bg-white/[0.08] text-zinc-900 ring-1 ring-inset ring-white/[0.12]", chipAus: "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900", streifen: "bg-zinc-400", titel: "text-zinc-900" },
} as const;

/** Kleine Symbole je Art (eigene Striche, ein Stil). */
function ArtSymbol({ kat }: { kat: string | null }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const pfad: Record<string, React.ReactNode> = {
    feier_anfrage: <><path {...p} d="M4 20 9 7l8 8-13 5Z" /><path {...p} d="M14 4c1 1 1 2 0 3M18 8c1-1 2-1 3 0M17 3l.01 0M21 12l.01 0" /></>,
    feier_rueckfrage: <><path {...p} d="M4 5h16v11H9l-5 4V5Z" /><path {...p} d="M9 10h6" /></>,
    reservierung: <><path {...p} d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2 6 0 8v10" /></>,
    gutschein: <><rect {...p} x="3" y="7" width="18" height="13" rx="1.5" /><path {...p} d="M12 7v13M3 11h18M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0" /></>,
    bewerbung: <><circle {...p} cx="12" cy="8" r="3.5" /><path {...p} d="M5 20c1-4 4-6 7-6s6 2 7 6" /></>,
    lieferant: <><path {...p} d="M6 3h9l3 3v15H6V3Z" /><path {...p} d="M9 10h6M9 14h6M9 18h3" /></>,
    werbung: <><path {...p} d="M4 10v4h3l6 4V6L7 10H4Z" /><path {...p} d="M17 9c1 1.5 1 4.5 0 6" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden>
      {pfad[kat ?? ""] ?? <><circle {...p} cx="12" cy="12" r="8" /><path {...p} d="M12 8v5M12 16h.01" /></>}
    </svg>
  );
}

export function TicketListe({
  zeilen,
  detailQuery,
  heute,
  gestern,
  gruppieren,
}: {
  zeilen: TicketZeile[];
  detailQuery: string;
  heute: string;
  gestern: string;
  gruppieren: boolean;
}) {
  const [nur, setNur] = useState<GruppeKey | null>(null);

  if (!zeilen.length)
    return (
      <p className="rounded-2xl bg-zinc-50 px-4 py-16 text-center text-[14px] text-zinc-500">
        Hier ist gerade nichts. 🎉
      </p>
    );

  const karte = (z: TicketZeile, farbe: keyof typeof FARBE) => (
    <Karte key={z.id} z={z} heute={heute} gestern={gestern} href={`/admin/anfragen/${z.id}${detailQuery}`} streifen={FARBE[farbe].streifen} />
  );

  if (!gruppieren)
    return <div className="grid gap-3 md:grid-cols-2">{zeilen.map((z) => karte(z, "zinc"))}</div>;

  const zahl = (k: GruppeKey) => zeilen.filter((z) => gruppeVon(z) === k).length;
  const sichtbar = GRUPPEN.filter((g) => (nur ? g.key === nur : g.key !== "bewerbung" && g.key !== "neu") && zahl(g.key) > 0);

  return (
    <div>
      {/* Was ist zu tun: Zahlen zum Antippen, filtern die Karten */}
      <div className="mb-6 flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setNur(null)}
          className={`h-7 rounded-md px-2.5 text-[13px] transition-colors ${nur === null ? "bg-white/[0.08] text-zinc-900 ring-1 ring-inset ring-white/[0.12]" : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900"}`}
        >
          Alles Wichtige
        </button>
        {GRUPPEN.map((g) => {
          const n = zahl(g.key);
          if (!n) return null;
          const f = FARBE[g.farbe];
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setNur(nur === g.key ? null : g.key)}
              className={`inline-flex h-7 items-center gap-2 rounded-md px-2.5 text-[13px] transition-colors ${nur === g.key ? f.chipAn : f.chipAus}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${f.streifen}`} />
              {g.titel}
              <span className="tabular-nums opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-8">
        {sichtbar.map((g) => {
          const liste = zeilen.filter((z) => gruppeVon(z) === g.key);
          return (
            <section key={g.key}>
              <div className="mb-3 flex items-baseline gap-2">
                <span className={`h-1.5 w-1.5 translate-y-[-2px] rounded-full ${FARBE[g.farbe].streifen}`} />
                <h2 className="text-[13px] font-semibold text-zinc-900">{g.titel}</h2>
                <span className="text-[13px] text-zinc-400">{liste.length}</span>
                {g.key === "bezahlen" && (
                  <Link href="/admin/zahlungen" className="ml-auto text-[13px] text-zinc-500 hover:text-zinc-900">
                    Alle Zahlungen mit QR-Code →
                  </Link>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-2">{liste.map((z) => karte(z, g.farbe))}</div>
            </section>
          );
        })}
        {!nur && (zahl("bewerbung") > 0 || zahl("neu") > 0) && (
          <p className="text-[13px] text-zinc-400">
            Ausgeblendet:{" "}
            {zahl("bewerbung") > 0 && (
              <button type="button" onClick={() => setNur("bewerbung")} className="underline-offset-2 hover:text-zinc-800 hover:underline">
                {zahl("bewerbung")} Bewerbungen
              </button>
            )}
            {zahl("bewerbung") > 0 && zahl("neu") > 0 && " · "}
            {zahl("neu") > 0 && (
              <button type="button" onClick={() => setNur("neu")} className="underline-offset-2 hover:text-zinc-800 hover:underline">
                {zahl("neu")} noch nicht bewertet
              </button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function Karte({ z, heute, gestern, href, streifen }: { z: TicketZeile; heute: string; gestern: string; href: string; streifen: string }) {
  const [pending, start] = useTransition();
  const [dialog, setDialog] = useState<"absagen" | "einladen" | null>(null);
  const zu = useCallback(() => setDialog(null), []);
  const st = (z.kategorie && KAT_STIL[z.kategorie]) || KAT_LEER;
  const erledigt = z.status === "erledigt";
  const tageAlt = Math.floor((Date.parse(`${heute}T12:00:00Z`) - Date.parse(`${tagIso(z.at)}T12:00:00Z`)) / 86_400_000);
  const art = z.kategorie ? (KATEGORIEN_TEXT[z.kategorie as keyof typeof KATEGORIEN_TEXT] ?? z.kategorie) : "Noch nicht eingeordnet";
  const titel = z.aufgabe ?? z.betreff;
  const worum = z.zusammenfassung ?? (z.aufgabe ? z.betreff : null);
  const eck = z.eck?.split(" · ") ?? [];

  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-lg border border-white/[0.07] bg-white/[0.02] transition-colors hover:border-white/[0.14] hover:bg-white/[0.035] ${pending ? "opacity-40" : ""}`}
    >
      <span className={`absolute left-0 top-4 h-4 w-[2px] rounded-r ${streifen}`} aria-hidden />
      <Link href={href} className="flex flex-1 flex-col px-4 pb-2 pt-3.5">
        <div className="flex items-center gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 text-zinc-500">
            <ArtSymbol kat={z.kategorie} />
            {art}
          </span>
          {z.dringend && <span className="font-medium text-rose-500">· dringend</span>}
          {z.status === "wartet" && tageAlt >= 5 && <span className="text-amber-500">· {tageAlt} Tage keine Antwort</span>}
          <span className="ml-auto shrink-0 tabular-nums text-zinc-400">{wann(z.at, heute, gestern)}</span>
        </div>

        <h3 className={`mt-2 line-clamp-2 text-[14px] font-medium leading-snug ${erledigt ? "text-zinc-400" : "text-zinc-900"}`}>{titel}</h3>

        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-600">
          <span className="font-medium text-zinc-800">{z.name}</span>
          {eck.map((e) => (
            <span key={e} className="text-[12px] text-zinc-500 before:mr-2 before:text-zinc-300 before:content-['·']">
              {e}
            </span>
          ))}
        </p>

        {worum && <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-zinc-500">{worum}</p>}
      </Link>

      {/* Fuss: immer sichtbar, feste Hoehe — nichts springt beim Drueberfahren */}
      <div className="flex h-10 items-center gap-2 border-t border-white/[0.05] px-4">
        {z.feier ? (
          <Link
            href={`/admin/events/${z.feier.id}`}
            className="min-w-0 truncate text-[12px] text-zinc-500 hover:text-zinc-900"
          >
            ↳ {z.feier.titel}
          </Link>
        ) : z.anhaenge > 0 ? (
          <span className="text-[12px] text-zinc-400">📎 {z.anhaenge} Anhang{z.anhaenge > 1 ? "e" : ""}</span>
        ) : (
          <span className="text-[12px] text-zinc-400">{z.quelle}</span>
        )}
        {!erledigt && (
          <div className="ml-auto flex shrink-0 gap-1">
            {z.kategorie === "bewerbung" && (
              <>
                <button
                  type="button"
                  onClick={() => setDialog("absagen")}
                  title="Absage-Mail öffnen – vor dem Senden noch einmal ansehen"
                  className="flex h-7 items-center rounded-md px-2.5 text-[12px] text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-900"
                >
                  Absagen
                </button>
                <button
                  type="button"
                  onClick={() => setDialog("einladen")}
                  title="Zum Vorstellungsgespräch einladen – Tag und Uhrzeit wählen"
                  className="flex h-7 items-center rounded-md px-2.5 text-[12px] font-medium text-zinc-900 ring-1 ring-inset ring-fuchsia-400/40 hover:bg-fuchsia-400/10"
                >
                  Einladen
                </button>
              </>
            )}
            {z.kategorie !== "bewerbung" && (
            <button
              type="button"
              onClick={() => start(() => ticketAktion(z.id, "info"))}
              title="Interessiert uns nicht – ablegen"
              className="h-7 rounded-md px-2.5 text-[12px] text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-900"
            >
              Ablegen
            </button>
            )}
            <button
              type="button"
              onClick={() => start(() => ticketAendern(z.id, "status", "erledigt"))}
              className="h-7 rounded-md px-2.5 text-[12px] font-medium text-zinc-700 ring-1 ring-inset ring-white/[0.1] hover:bg-white/[0.06] hover:text-zinc-900"
            >
              ✓ Erledigt
            </button>
          </div>
        )}
      </div>
      {dialog && <AntwortDialog id={z.id} name={z.name} weg={dialog} href={href} schliessen={zu} />}
    </article>
  );
}

type Vorlage = NonNullable<Awaited<ReturnType<typeof antwortVorlage>>>;

/** Absagen/Einladen direkt in der Übersicht, ohne die Ticket-Seite zu öffnen. */
function AntwortDialog({ id, name, weg, href, schliessen }: { id: string; name: string; weg: "absagen" | "einladen"; href: string; schliessen: () => void }) {
  const [v, setV] = useState<Vorlage | null | "laedt">("laedt");
  useEffect(() => {
    let aktiv = true;
    antwortVorlage(id).then((r) => aktiv && setV(r)).catch(() => aktiv && setV(null));
    return () => { aktiv = false; };
  }, [id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && schliessen();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [schliessen]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="crm fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/60 px-4 py-10" onClick={schliessen}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl border border-white/[0.08] bg-[#111113] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center gap-3">
          <h2 className="text-[15px] font-medium text-zinc-900">
            {weg === "absagen" ? "Absage an" : "Einladung an"} {name}
          </h2>
          <Link href={`/admin/anfragen/${id}`} className="ml-auto text-[12px] text-zinc-500 hover:text-zinc-900">
            Ganz ansehen →
          </Link>
          <button type="button" onClick={schliessen} aria-label="Schließen" className="h-7 w-7 rounded-md text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-900">
            ✕
          </button>
        </div>
        {v === "laedt" ? (
          <p className="py-6 text-center text-[13px] text-zinc-500">Lädt …</p>
        ) : v === null ? (
          <p className="text-[13px] text-zinc-500">
            Keine E-Mail-Adresse vorhanden. <Link href={href} className="underline">Ticket öffnen</Link>
          </p>
        ) : (
          <AntwortEditor {...v} start={weg} onGesendet={schliessen} />
        )}
      </div>
    </div>,
    document.body,
  );
}
