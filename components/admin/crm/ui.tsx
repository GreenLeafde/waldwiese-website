"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/actions/crm";

import { kleinLink, knopf, knopfLeise } from "./stil";

export function Feld({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block truncate text-xs font-medium text-zinc-500">{label}</span>
      {children}
    </label>
  );
}

export function Senden({
  children,
  leise = false,
  className = "",
}: {
  children: React.ReactNode;
  leise?: boolean;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${leise ? knopfLeise : knopf} ${className}`}>
      {pending ? "Moment …" : children}
    </button>
  );
}

/** Kleiner Textknopf in Listen (Entfernen, Erledigt …). */
export function Mini({ children, title }: { children: React.ReactNode; title?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} title={title} className={`${kleinLink} disabled:opacity-40`}>
      {children}
    </button>
  );
}

/** Formular mit Rueckmeldung ("Gespeichert." oder Fehlertext). */
export function SpeicherForm({
  action,
  children,
  knopfText = "Speichern",
  className = "",
}: {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  children: React.ReactNode;
  knopfText?: string;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, { error: "" });
  return (
    <form action={formAction} className={className}>
      {children}
      <div className="mt-4 flex items-center gap-3">
        <Senden>{knopfText}</Senden>
        {state.error && (
          <p role="alert" className="text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.ok && !state.error && (
          <p role="status" className="text-[13px] text-zinc-500">
            {state.ok}
          </p>
        )}
      </div>
    </form>
  );
}

export function Abschnitt({
  titel,
  rechts,
  children,
  id,
}: {
  titel: string;
  rechts?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="mb-4 scroll-mt-16 rounded-xl border border-white/[0.07] bg-white/[0.02] print:border-0 print:bg-white">
      <div className="flex h-11 items-center justify-between gap-4 border-b border-white/[0.06] px-4">
        <h2 className="text-[13px] font-semibold text-zinc-900">{titel}</h2>
        {rechts}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Seitenkopf({
  titel,
  unter,
  rechts,
}: {
  titel: string;
  unter?: React.ReactNode;
  rechts?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-900">{titel}</h1>
        {unter && <p className="mt-0.5 text-[13px] text-zinc-500">{unter}</p>}
      </div>
      {rechts && <div className="flex flex-wrap items-center gap-2 print:hidden">{rechts}</div>}
    </div>
  );
}
