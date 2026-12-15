"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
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
  emerald: { chipAn: "bg-emerald-600 text-white", chipAus: "bg-emerald-50 text-emerald-800 hover:bg-emerald-100", streifen: "bg-emerald-500", titel: "text-emerald-800" },
  amber: { chipAn: "bg-amber-500 text-white", chipAus: "bg-amber-50 text-amber-800 hover:bg-amber-100", streifen: "bg-amber-400", titel: "text-amber-800" },
  sky: { chipAn: "bg-sky-600 text-white", chipAus: "bg-sky-50 text-sky-800 hover:bg-sky-100", streifen: "bg-sky-500", titel: "text-sky-800" },
  fuchsia: { chipAn: "bg-fuchsia-600 text-white", chipAus: "bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100", streifen: "bg-fuchsia-400", titel: "text-fuchsia-800" },
  zinc: { chipAn: "bg-zinc-700 text-white", chipAus: "bg-zinc-100 text-zinc-700 hover:bg-zinc-200", streifen: "bg-zinc-300", titel: "text-zinc-600" },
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
      <div className="mb-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setNur(null)}
          className={`h-9 rounded-full px-4 text-[13px] font-medium transition-colors ${nur === null ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"}`}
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
              className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors ${nur === g.key ? f.chipAn : f.chipAus}`}
            >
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
                <h2 className={`text-[15px] font-semibold ${FARBE[g.farbe].titel}`}>{g.titel}</h2>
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
  const st = (z.kategorie && KAT_STIL[z.kategorie]) || KAT_LEER;
  const erledigt = z.status === "erledigt";
  const tageAlt = Math.floor((Date.parse(`${heute}T12:00:00Z`) - Date.parse(`${tagIso(z.at)}T12:00:00Z`)) / 86_400_000);
  const art = z.kategorie ? (KATEGORIEN_TEXT[z.kategorie as keyof typeof KATEGORIEN_TEXT] ?? z.kategorie) : "Noch nicht eingeordnet";
  const titel = z.aufgabe ?? z.betreff;
  const worum = z.zusammenfassung ?? (z.aufgabe ? z.betreff : null);
  const eck = z.eck?.split(" · ") ?? [];

  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white pl-1 transition-colors hover:border-zinc-400 ${pending ? "opacity-40" : ""}`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${streifen}`} aria-hidden />
      <Link href={href} className="flex flex-1 flex-col px-4 pb-2 pt-3.5">
        <div className="flex items-center gap-2 text-[12px]">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 ring-1 ring-inset ${st.chip}`}>
            <ArtSymbol kat={z.kategorie} />
            {art}
          </span>
          {z.dringend && <span className="rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700">dringend</span>}
          {z.status === "wartet" && tageAlt >= 5 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{tageAlt} Tage keine Antwort</span>}
          <span className="ml-auto shrink-0 tabular-nums text-zinc-400">{wann(z.at, heute, gestern)}</span>
        </div>

        <h3 className={`mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug ${erledigt ? "text-zinc-400" : "text-zinc-900"}`}>{titel}</h3>

        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-600">
          <span className="font-medium text-zinc-800">{z.name}</span>
          {eck.map((e) => (
            <span key={e} className="rounded-md bg-zinc-100 px-1.5 py-px text-[12px] text-zinc-700">
              {e}
            </span>
          ))}
        </p>

        {worum && <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-zinc-500">{worum}</p>}
      </Link>

      {/* Fuss: immer sichtbar, feste Hoehe — nichts springt beim Drueberfahren */}
      <div className="flex h-11 items-center gap-2 border-t border-zinc-100 px-4">
        {z.feier ? (
          <Link
            href={`/admin/events/${z.feier.id}`}
            className="min-w-0 truncate rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] text-emerald-800 hover:bg-emerald-100"
          >
            {z.feier.titel}
          </Link>
        ) : z.anhaenge > 0 ? (
          <span className="text-[12px] text-zinc-400">📎 {z.anhaenge} Anhang{z.anhaenge > 1 ? "e" : ""}</span>
        ) : (
          <span className="text-[12px] text-zinc-400">{z.quelle}</span>
        )}
        {!erledigt && (
          <div className="ml-auto flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => start(() => ticketAktion(z.id, "info"))}
              title="Interessiert uns nicht – ablegen"
              className="h-7 rounded-full px-3 text-[12px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              Ablegen
            </button>
            <button
              type="button"
              onClick={() => start(() => ticketAendern(z.id, "status", "erledigt"))}
              className="h-7 rounded-full border border-zinc-200 px-3 text-[12px] font-medium text-zinc-700 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white"
            >
              ✓ Erledigt
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
