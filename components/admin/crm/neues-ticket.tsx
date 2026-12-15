"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { ticketNeu } from "@/app/actions/crm";
import { KATEGORIEN_TEXT } from "@/lib/crm-anfragen-typen";
import { feld, knopf, knopfLeise } from "./stil";

function Anlegen() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={knopf}>
      {pending ? "Wird angelegt …" : "Ticket anlegen"}
    </button>
  );
}

const Feld = ({ titel, children, voll }: { titel: string; children: React.ReactNode; voll?: boolean }) => (
  <label className={`block ${voll ? "sm:col-span-2" : ""}`}>
    <span className="mb-1 block text-[12px] font-medium text-zinc-500">{titel}</span>
    {children}
  </label>
);

/** Knopf + Fenster: Ticket von Hand anlegen (Anruf, Gespräch, Notiz). */
export function NeuesTicket() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={knopf}>
        + Neues Ticket
      </button>
      <dialog
        ref={ref}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl p-0 backdrop:bg-zinc-900/30"
      >
        <form action={ticketNeu} className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-zinc-900">Neues Ticket</h2>
            <button type="button" onClick={() => ref.current?.close()} className="rounded-full px-2 text-[18px] text-zinc-400 hover:text-zinc-900" aria-label="Schließen">
              ×
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Feld titel="Worum geht es? *" voll>
              <input name="worum" required maxLength={200} placeholder="z. B. Geburtstag 40 Personen im Mai" className={feld} autoFocus />
            </Feld>
            <Feld titel="Wer? *">
              <input name="name" required maxLength={120} placeholder="Name oder Firma" className={feld} />
            </Feld>
            <Feld titel="Wie kam es rein?">
              <select name="wie" className={feld} defaultValue="Telefon">
                <option>Telefon</option>
                <option>Vor Ort</option>
                <option>WhatsApp</option>
                <option>Instagram</option>
                <option>Sonstiges</option>
              </select>
            </Feld>
            <Feld titel="Telefon">
              <input name="telefon" type="tel" maxLength={60} className={feld} />
            </Feld>
            <Feld titel="E-Mail">
              <input name="email" type="email" maxLength={200} className={feld} />
            </Feld>
            <Feld titel="Art">
              <select name="art" className={feld} defaultValue="feier_anfrage">
                {Object.entries(KATEGORIEN_TEXT).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Feld>
            <Feld titel="Was ist zu tun?">
              <select name="aktion" className={feld} defaultValue="antworten">
                <option value="antworten">Antworten / zurückrufen</option>
                <option value="pruefen">Prüfen</option>
                <option value="bezahlen">Bezahlen</option>
              </select>
            </Feld>
            <Feld titel="Nächster Schritt" voll>
              <input name="aufgabe" maxLength={120} placeholder="z. B. Angebot bis Freitag schicken" className={feld} />
            </Feld>
            <Feld titel="Notizen" voll>
              <textarea name="text" rows={4} maxLength={8000} placeholder="Was wurde besprochen? Datum, Personen, Wünsche …" className={`${feld} py-2`} />
            </Feld>
          </div>
          <div className="mt-5 flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-[13px] text-zinc-700">
              <input type="checkbox" name="dringend" value="1" className="h-3.5 w-3.5 accent-rose-600" />
              Dringend
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => ref.current?.close()} className={knopfLeise}>
                Abbrechen
              </button>
              <Anlegen />
            </div>
          </div>
        </form>
      </dialog>
    </>
  );
}
