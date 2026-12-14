"use client";

import { useActionState, useState } from "react";
import { mailSenden } from "@/app/actions/crm";
import { Feld, Senden } from "./ui";
import { feld, knopfLeise } from "./stil";

type Vorlage = { id: string; label: string; betreff: string; text: string };

export function MailForm({
  eventId,
  an,
  anrede,
  gruss,
  dateien,
  vorlagen,
}: {
  eventId: string;
  an: string;
  anrede: string;
  gruss: string;
  dateien: { id: string; name: string }[];
  vorlagen: Vorlage[];
}) {
  const [state, action] = useActionState(mailSenden, { error: "" });
  const leer = `${anrede}\n\n\n\n${gruss}`;
  const [betreff, setBetreff] = useState("");
  const [text, setText] = useState(leer);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="eventId" value={eventId} />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-zinc-500">Vorlage:</span>
        {vorlagen.map((v) => (
          <button
            key={v.id}
            type="button"
            className={`${knopfLeise} h-7 px-2 text-xs`}
            onClick={() => {
              setBetreff(v.betreff);
              setText(`${anrede}\n\n${v.text}\n\n${gruss}`);
            }}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Feld label="An">
          <input type="email" name="an" required defaultValue={an} placeholder="name@firma.de" className={feld} />
        </Feld>
        <Feld label="Betreff">
          <input name="betreff" required maxLength={200} value={betreff} onChange={(e) => setBetreff(e.target.value)} className={feld} />
        </Feld>
      </div>
      <Feld label="Text">
        <textarea name="text" required rows={11} value={text} onChange={(e) => setText(e.target.value)} className={feld} />
      </Feld>
      {dateien.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-zinc-500">Anhänge</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            {dateien.map((d) => (
              <label key={d.id} className="inline-flex items-center gap-2">
                <input type="checkbox" name="anhang" value={d.id} className="h-3.5 w-3.5 accent-zinc-900" />
                {d.name}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-3">
        <label className="inline-flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="sicher" className="h-3.5 w-3.5 accent-zinc-900" />
          Jetzt wirklich senden
        </label>
        <Senden>Mail senden</Senden>
        {state.error && (
          <p role="alert" className="text-[13px] text-rose-700">
            {state.error}
          </p>
        )}
        {state.ok && !state.error && (
          <p role="status" className="text-[13px] text-emerald-700">
            {state.ok}
          </p>
        )}
      </div>
      <p className="text-xs text-zinc-400">
        Absender ist info@restaurant-waldwiese.de. Eine Kopie geht automatisch ins eigene Postfach.
      </p>
    </form>
  );
}
