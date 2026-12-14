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
export function Pipeline({ feiern, darfAendern }: { feiern: Feier[]; darfAendern: boolean }) {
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
              className={`w-60 shrink-0 rounded-lg p-1.5 transition-colors ${ueber === s.id ? "bg-zinc-200/70" : "bg-zinc-100/70"}`}
            >
              <p className="flex h-7 items-center gap-2 px-1.5 text-[13px] font-medium">
                <span className={`h-2 w-2 rounded-full ${STATUS_FARBE[s.id].punkt}`} />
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
                    className="block rounded-md border border-zinc-200 bg-white px-2.5 py-2 transition hover:border-zinc-400"
                  >
                    <span className="block min-w-0">
                      <span className="block truncate text-[13px] font-medium leading-snug">{f.titel}</span>
                      <span className="mt-0.5 block truncate text-xs text-zinc-500">
                        {datumKurz(f.datum)} · 
                        {ANLAESSE[f.anlass]}
                        {f.personen != null && ` · ${f.personen} Pers.`}
                      </span>
                      {f.summeCents > 0 && (
                        <span className="mt-0.5 block text-xs font-medium tabular-nums text-zinc-600">{euro(f.summeCents)}</span>
                      )}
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
