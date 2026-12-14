"use client";

import Link from "next/link";
import { useTransition } from "react";
import { ticketAendern, ticketAktion } from "@/app/actions/crm";
import { KAT_LEER, KAT_STIL, type TicketZeile } from "./tickets-meta";

const TZ = "Europe/Berlin";
const tagIso = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: TZ });
const kurz = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

function wann(ms: number, heute: string, gestern: string) {
  const t = tagIso(ms);
  if (t === heute) return new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(ms));
  if (t === gestern) return "gestern";
  return kurz(t);
}

const GRUPPEN = [
  { key: "antworten", titel: "Antworten", panel: "bg-emerald-50/70", punkt: "bg-emerald-500", text: "text-emerald-900" },
  { key: "bezahlen", titel: "Bezahlen", panel: "bg-amber-50/70", punkt: "bg-amber-500", text: "text-amber-900" },
  { key: "pruefen", titel: "Prüfen", panel: "bg-sky-50/70", punkt: "bg-sky-500", text: "text-sky-900" },
  { key: "bewerbung", titel: "Bewerbungen", panel: "bg-fuchsia-50/60", punkt: "bg-fuchsia-500", text: "text-fuchsia-900" },
  { key: "neu", titel: "Noch nicht bewertet", panel: "bg-zinc-100", punkt: "bg-zinc-400", text: "text-zinc-700" },
] as const;
const EINGEKLAPPT = new Set(["bewerbung", "neu"]);
const gruppeVon = (z: TicketZeile) => (z.kategorie === "bewerbung" ? "bewerbung" : (z.aktion ?? "neu"));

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
  if (!zeilen.length)
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-16 text-center text-[14px] text-zinc-500">
        Alles erledigt. 🎉
      </p>
    );

  const zeile = (z: TicketZeile) => (
    <Zeile key={z.id} z={z} heute={heute} gestern={gestern} href={`/admin/anfragen/${z.id}${detailQuery}`} />
  );

  if (!gruppieren) return <ul className="space-y-1 rounded-2xl bg-zinc-100 p-2">{zeilen.map(zeile)}</ul>;

  return (
    <div className="space-y-4">
      {GRUPPEN.map((g) => {
        const liste = zeilen.filter((z) => gruppeVon(z) === g.key);
        if (!liste.length) return null;
        return (
          <details key={g.key} open={!EINGEKLAPPT.has(g.key)} className={`group/g rounded-2xl p-2 ${g.panel}`}>
            <summary className={`flex cursor-pointer list-none items-center gap-2 px-2 py-1 text-[13px] font-semibold ${g.text}`}>
              <span className="text-[10px] opacity-50 transition group-open/g:rotate-90">▶</span>
              <span className={`h-2 w-2 rounded-full ${g.punkt}`} />
              {g.titel}
              <span className="font-normal text-zinc-400">{liste.length}</span>
              {g.key === "bezahlen" && (
                <Link href="/admin/zahlungen" className="ml-auto text-[12px] font-normal text-zinc-500 hover:text-zinc-900">
                  Alle Zahlungen mit QR-Code →
                </Link>
              )}
            </summary>
            <ul className="mt-1 space-y-1">{liste.map(zeile)}</ul>
          </details>
        );
      })}
    </div>
  );
}

function Zeile({ z, heute, gestern, href }: { z: TicketZeile; heute: string; gestern: string; href: string }) {
  const [pending, start] = useTransition();
  const st = (z.kategorie && KAT_STIL[z.kategorie]) || KAT_LEER;
  const erledigt = z.status === "erledigt";
  const tageAlt = Math.floor((Date.parse(`${heute}T12:00:00Z`) - Date.parse(`${tagIso(z.at)}T12:00:00Z`)) / 86_400_000);
  return (
    <li
      className={`group flex items-center gap-3 rounded-xl bg-white/90 px-3 py-2.5 transition hover:bg-white hover:shadow-sm ${pending ? "opacity-40" : ""}`}
      title={[z.betreff, z.zusammenfassung].filter(Boolean).join("\n")}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${st.punkt}`} aria-hidden />
      <Link href={href} className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className={`shrink-0 truncate text-[14px] font-medium ${erledigt ? "text-zinc-400" : "text-zinc-800"}`} style={{ maxWidth: "45%" }}>
          {z.name}
        </span>
        <span className={`min-w-0 truncate text-[13px] ${erledigt ? "text-zinc-400" : "text-zinc-500"}`}>
          {z.aufgabe ?? z.zusammenfassung ?? z.betreff}
        </span>
      </Link>
      {z.dringend && <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">dringend</span>}
      {z.status === "wartet" && tageAlt >= 5 && (
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">{tageAlt} Tage still</span>
      )}
      {z.feier && <span className="hidden max-w-32 shrink-0 truncate rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800 sm:inline">{z.feier.titel}</span>}
      <span className="w-12 shrink-0 text-right text-[12px] tabular-nums text-zinc-400 group-hover:hidden">{wann(z.at, heute, gestern)}</span>
      {!erledigt && (
        <div className="hidden shrink-0 gap-1 group-hover:flex">
          <button
            type="button"
            onClick={() => start(() => ticketAktion(z.id, "info"))}
            title="Interessiert uns nicht – ablegen"
            className="rounded-full px-2.5 py-1 text-[12px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            Ablegen
          </button>
          <button
            type="button"
            onClick={() => start(() => ticketAendern(z.id, "status", "erledigt"))}
            className="rounded-full bg-emerald-600 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-emerald-700"
          >
            ✓ Erledigt
          </button>
        </div>
      )}
    </li>
  );
}
