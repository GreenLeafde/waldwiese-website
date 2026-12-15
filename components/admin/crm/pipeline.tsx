"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { statusZiehen } from "@/app/actions/crm";
import {
  ANLAESSE,
  STATUS,
  datumKurz,
  euro,
  type Feier,
  type Status,
} from "@/lib/crm-typen";
import { STATUS_FARBE } from "./stil";

/**
 * Pipeline als Spalten. Karten lassen sich mit der Maus in eine andere Spalte
 * ziehen; auf dem Tablet aendert man den Status in der Akte.
 */
export type KartenStand = {
  wartetAuf: "uns" | "kunde" | "niemand";
  naechsterSchritt: string | null;
  tageSeitKontakt: number | null;
};

export function Pipeline({
  feiern,
  darfAendern,
  staende = {},
}: {
  feiern: Feier[];
  darfAendern: boolean;
  staende?: Record<string, KartenStand>;
}) {
  const [liste, setzeOptimistisch] = useOptimistic(
    feiern,
    (alt, n: { id: string; status: Status }) =>
      alt.map((f) => (f.id === n.id ? { ...f, status: n.status } : f)),
  );
  const [, start] = useTransition();
  const [ueber, setUeber] = useState<Status | null>(null);

  const spalten = STATUS.filter((s) => s.id !== "verloren");

  const fallen = (status: Status, id: string) => {
    setUeber(null);
    const f = liste.find((x) => x.id === id);
    if (!f || f.status === status) return;
    start(async () => {
      setzeOptimistisch({ id, status });
      await statusZiehen(id, status);
    });
  };

  return (
    <div className="-mx-3 overflow-x-auto px-3 sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8">
      <div className="flex min-w-max gap-3 pb-4">
        {spalten.map((s) => {
          const karten = liste.filter((f) => f.status === s.id);
          return (
            <div
              key={s.id}
              onDragOver={(e) => {
                if (!darfAendern) return;
                e.preventDefault();
                setUeber(s.id);
              }}
              onDragLeave={() => setUeber((u) => (u === s.id ? null : u))}
              onDrop={(e) => {
                e.preventDefault();
                fallen(s.id, e.dataTransfer.getData("text/plain"));
              }}
              className={`w-64 shrink-0 rounded-xl border p-1.5 transition-colors ${ueber === s.id ? "border-[#9b72ff]/50 bg-[#9b72ff]/[0.06]" : "border-white/[0.05] bg-white/[0.015]"}`}
            >
              <p className="flex h-7 items-center gap-2 px-1.5 text-[13px] font-medium">
                <span className={`h-2 w-2 rounded-full ${STATUS_FARBE[s.id].punkt} shadow-[0_0_8px_currentColor]`} />
                {s.label}
                <span className="font-normal text-zinc-400">{karten.length}</span>
                {karten.some((f) => f.summeCents > 0) && (
                  <span className="ml-auto text-xs font-normal tabular-nums text-zinc-400">
                    {euro(karten.reduce((n, f) => n + f.summeCents, 0))}
                  </span>
                )}
              </p>
              <div className="space-y-1.5">
                {karten.map((f) => (
                  <Link
                    key={f.id}
                    href={`/admin/events/${f.id}`}
                    draggable={darfAendern}
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", f.id)}
                    className="crm-karte group block rounded-lg border border-white/[0.07] bg-[#141518] px-3 py-2.5 transition duration-200 hover:-translate-y-0.5 hover:border-white/[0.16] hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,.8)]"
                  >
                    <span className="block min-w-0">
                      <span className="block truncate text-[13px] font-medium leading-snug text-zinc-900">{f.titel}</span>
                      <span className="mt-0.5 block truncate text-xs text-zinc-500">
                        {datumKurz(f.datum)} · 
                        {ANLAESSE[f.anlass]}
                        {f.personen != null && ` · ${f.personen} Pers.`}
                      </span>
                      {f.summeCents > 0 && (
                        <span className="mt-0.5 block text-xs font-medium tabular-nums text-zinc-600">{euro(f.summeCents)}</span>
                      )}
                      {staende[f.id] && <StandZeile st={staende[f.id]} />}
                    </span>
                  </Link>
                ))}
                {karten.length === 0 && (
                  <p className="px-1.5 py-2 text-xs text-zinc-400">
                    Keine
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StandZeile({ st }: { st: KartenStand }) {
  const stil =
    st.wartetAuf === "uns"
      ? "text-amber-300 [--p:#fbbf24]"
      : st.wartetAuf === "kunde"
        ? "text-sky-300 [--p:#38bdf8]"
        : "text-emerald-300 [--p:#34d399]";
  const label = st.wartetAuf === "uns" ? "Wir sind dran" : st.wartetAuf === "kunde" ? "Wartet auf Kunde" : "Alles geklärt";
  return (
    <span className={`mt-2.5 block border-t border-white/[0.06] pt-2 text-[12px] leading-snug ${stil}`}>
      <span className="flex items-center justify-between gap-2 font-medium">
        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[var(--p)] shadow-[0_0_6px_var(--p)]" />{label}</span>
        {st.tageSeitKontakt != null && (
          <span className={`font-normal tabular-nums ${st.tageSeitKontakt > 7 ? "text-rose-400" : "text-zinc-400"}`}>
            {st.tageSeitKontakt === 0 ? "heute" : `vor ${st.tageSeitKontakt} T.`}
          </span>
        )}
      </span>
      {st.naechsterSchritt && <span className="mt-1 block text-zinc-500 group-hover:text-zinc-700">→ {st.naechsterSchritt}</span>}
    </span>
  );
}
