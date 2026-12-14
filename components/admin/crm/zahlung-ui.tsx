"use client";

import { useActionState, useState } from "react";
import { rechnungenNachladen, zahlungKorrigieren } from "@/app/actions/crm";
import { Senden } from "./ui";
import { feld, knopfLeise } from "./stil";

export function Kopier({ label, wert, mono = false }: { label: string; wert: string | null; mono?: boolean }) {
  const [ok, setOk] = useState(false);
  if (!wert) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(wert);
        setOk(true);
        setTimeout(() => setOk(false), 1200);
      }}
      title="Klicken zum Kopieren"
      className="group flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-1 text-left hover:bg-zinc-100"
    >
      <span className="shrink-0 text-[12px] text-zinc-400">{label}</span>
      <span className={`min-w-0 truncate text-[13px] text-zinc-900 ${mono ? "font-mono tracking-tight" : ""}`}>
        {ok ? <span className="text-emerald-700">kopiert ✓</span> : wert}
      </span>
    </button>
  );
}

export function ZahlungKorrektur({
  id,
  werte,
}: {
  id: string;
  werte: { empfaenger: string; iban: string; bic: string; betrag: string; faellig: string; zweck: string };
}) {
  const [state, action] = useActionState(zahlungKorrigieren, { error: "" });
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-[12px] text-zinc-500 hover:text-zinc-900">Daten korrigieren</summary>
      <form action={action} className="mt-2 grid gap-2 sm:grid-cols-2">
        <input type="hidden" name="id" value={id} />
        <input name="empfaenger" defaultValue={werte.empfaenger} placeholder="Empfänger" className={feld} />
        <input name="betrag" defaultValue={werte.betrag} placeholder="Betrag, z. B. 123,45" className={feld} />
        <input name="iban" defaultValue={werte.iban} placeholder="IBAN" className={`${feld} font-mono`} />
        <input name="bic" defaultValue={werte.bic} placeholder="BIC (optional)" className={`${feld} font-mono`} />
        <input name="faellig" type="date" defaultValue={werte.faellig} className={feld} />
        <input name="zweck" defaultValue={werte.zweck} placeholder="Verwendungszweck" className={feld} />
        <div className="flex items-center gap-3 sm:col-span-2">
          <Senden>Speichern</Senden>
          {state.error && <p className="text-[12px] text-rose-700">{state.error}</p>}
          {state.ok && <p className="text-[12px] text-emerald-700">{state.ok}</p>}
        </div>
      </form>
    </details>
  );
}

export function NachladenKnopf() {
  const [state, action, pending] = useActionState(rechnungenNachladen, { error: "" });
  return (
    <form action={action} className="flex items-center gap-2">
      <button type="submit" disabled={pending} className={knopfLeise}>
        {pending ? "Lädt … (bis zu 2 Min.)" : "Rechnungen nachladen (45 Tage)"}
      </button>
      {state.ok && <span className="text-[12px] text-emerald-700">{state.ok}</span>}
      {state.error && <span className="text-[12px] text-rose-700">{state.error}</span>}
    </form>
  );
}
