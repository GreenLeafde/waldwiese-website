"use client";

import { useActionState, useEffect, useState } from "react";
import { loescheZeitAction, type ZeitState } from "@/app/actions/zeiten";

const INITIAL: ZeitState = { status: "idle", message: "" };

/**
 * Eine Zeitbuchung entfernen — mit Rueckfrage.
 *
 * Der Eintrag ist Grundlage der Lohnabrechnung und laesst sich nicht
 * zurueckholen. Deshalb steht in der Rueckfrage ausgeschrieben, welche Zeit
 * verschwindet.
 */
export function EintragLoeschen({
  id,
  name,
  datum,
  von,
  bis,
  stunden,
}: {
  id: number;
  name: string;
  datum: string;
  von: string;
  bis: string;
  stunden: string;
}) {
  const [offen, setOffen] = useState(false);
  const [state, formAction, pending] = useActionState(loescheZeitAction, INITIAL);

  useEffect(() => {
    if (state.status === "ok") setOffen(false);
  }, [state.status]);

  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setOffen(false);
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOffen(true)}
        aria-label={`Eintrag von ${name} am ${datum} löschen`}
        className="px-1 text-lg leading-none text-zinc-400 transition-colors hover:text-tonwarm-dark"
      >
        ×
      </button>

      {offen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-5"
          onClick={() => setOffen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-stone-soft p-6 text-left"
          >
            <h2 className="text-2xl leading-tight text-zinc-900">
              Zeit löschen?
            </h2>
            <p className="mt-2 text-sm text-zinc-600">
              Die Buchung verschwindet aus der Auswertung und dem CSV-Export.
            </p>

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Wer</dt>
                <dd className="font-medium text-zinc-900">{name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Tag</dt>
                <dd className="tabular-nums text-zinc-900">{datum}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Zeit</dt>
                <dd className="tabular-nums text-zinc-900">
                  {von}–{bis}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-zinc-200 pt-2">
                <dt className="text-zinc-500">Entfällt</dt>
                <dd className="font-medium tabular-nums text-zinc-900">{stunden} Std.</dd>
              </div>
            </dl>

            {state.status === "error" && (
              <p role="alert" className="mt-3 text-sm text-tonwarm-dark">
                {state.message}
              </p>
            )}

            <form action={formAction} className="mt-6 flex gap-3">
              <input type="hidden" name="id" value={id} />
              <button
                type="button"
                onClick={() => setOffen(false)}
                className="flex-1 rounded-full border border-zinc-300 px-5 py-3 text-sm font-medium text-zinc-600 transition-colors hover:border-waldgruen hover:text-zinc-900"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={pending}
                className="flex-1 rounded-md bg-rose-500 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-400 disabled:opacity-60"
              >
                {pending ? "Moment …" : "Löschen"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
