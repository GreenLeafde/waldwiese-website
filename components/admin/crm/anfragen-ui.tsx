"use client";

import { useActionState } from "react";
import { anfrageBeantworten, postfachAktualisieren } from "@/app/actions/crm";
import { Feld, Senden } from "./ui";
import { feld } from "./stil";

export function PostfachKnopf({ bereit }: { bereit: boolean }) {
  const [state, action] = useActionState(postfachAktualisieren, { error: "" });
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      {(state.ok || state.error) && (
        <span className={`text-xs ${state.error ? "text-rose-700" : "text-zinc-500"}`}>
          {state.ok} {state.error}
        </span>
      )}
      <Senden leise={!bereit}>Postfach abrufen</Senden>
    </form>
  );
}

export function AntwortForm({
  id,
  an,
  betreff,
  text,
}: {
  id: string;
  an: string;
  betreff: string;
  text: string;
}) {
  const [state, action] = useActionState(anfrageBeantworten, { error: "" });
  if (state.ok && !state.error) return <p className="text-[13px] text-emerald-700">{state.ok}</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Feld label="An">
          <input type="email" name="an" required defaultValue={an} className={feld} />
        </Feld>
        <Feld label="Betreff">
          <input name="betreff" required maxLength={200} defaultValue={betreff} className={feld} />
        </Feld>
      </div>
      <Feld label="Text (KI-Entwurf, bitte prüfen)">
        <textarea name="text" required rows={10} defaultValue={text} className={feld} />
      </Feld>
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="sicher" className="h-3.5 w-3.5 accent-zinc-900" />
          Jetzt wirklich senden
        </label>
        <Senden>Antwort senden</Senden>
        {state.error && (
          <p role="alert" className="text-[13px] text-rose-700">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
