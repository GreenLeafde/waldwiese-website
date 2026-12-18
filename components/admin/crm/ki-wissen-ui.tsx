"use client";

import { useActionState } from "react";
import { kiWissenLernen, kiWissenSpeichern } from "@/app/actions/crm";
import { Senden } from "./ui";
import { feld } from "./stil";

export function WissenLernen({ schonDa }: { schonDa: boolean }) {
  const [state, action] = useActionState(kiWissenLernen, { error: "" });
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Senden>{schonDa ? "Neu aus gesendeten Mails lernen" : "Aus gesendeten Mails lernen"}</Senden>
      {(state.ok || state.error) && (
        <span className={`text-xs ${state.error ? "text-rose-400" : "text-zinc-500"}`}>
          {state.ok} {state.error}
        </span>
      )}
    </form>
  );
}

export function WissenBearbeiten({ text }: { text: string }) {
  const [state, action] = useActionState(kiWissenSpeichern, { error: "" });
  return (
    <form action={action} className="space-y-3">
      <textarea name="text" defaultValue={text} rows={28} className={`${feld} font-mono text-[12.5px] leading-relaxed`} />
      <div className="flex flex-wrap items-center gap-3">
        <Senden leise>Änderungen speichern</Senden>
        {(state.ok || state.error) && (
          <span className={`text-xs ${state.error ? "text-rose-400" : "text-zinc-500"}`}>
            {state.ok} {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
