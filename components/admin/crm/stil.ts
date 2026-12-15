/** Gemeinsame Klassen — bewusst ohne "use client", damit Server-Seiten sie als Text bekommen. */

export const feld =
  "block w-full min-h-8 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[13px] leading-5 text-zinc-900 outline-none transition placeholder:text-zinc-400 hover:border-white/[0.16] focus:border-[#9b72ff]/70 focus:bg-white/[0.05] focus:ring-[3px] focus:ring-[#9b72ff]/15 print:border-zinc-300 print:bg-white";
export const knopf =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-waldgruen px-3 text-[13px] font-medium text-white shadow-[0_1px_0_rgba(255,255,255,.4)_inset,0_4px_16px_-6px_rgba(255,255,255,.25)] transition hover:bg-waldgruen-dark disabled:opacity-50";
export const knopfLeise =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.09] bg-white/[0.03] px-3 text-[13px] font-medium text-zinc-800 transition hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-zinc-900 disabled:opacity-50";
export const kleinLink =
  "text-xs text-zinc-400 underline-offset-2 hover:text-zinc-900 hover:underline";

/** Umrandete Flaeche. Keine Schatten. */
export const flaeche = "rounded-xl border border-white/[0.07] bg-white/[0.02] print:border-zinc-200 print:bg-white";

/** Farbe je Status: nur ein Punkt, der Rest bleibt neutral. */
export const STATUS_FARBE: Record<string, { punkt: string; balken: string }> = {
  neu: { punkt: "bg-sky-400", balken: "bg-sky-400" },
  angebot: { punkt: "bg-amber-500", balken: "bg-amber-500" },
  bestaetigt: { punkt: "bg-emerald-500", balken: "bg-emerald-500" },
  anzahlung: { punkt: "bg-teal-600", balken: "bg-teal-600" },
  durchgefuehrt: { punkt: "bg-indigo-400", balken: "bg-indigo-400" },
  abgerechnet: { punkt: "bg-zinc-400", balken: "bg-zinc-400" },
  verloren: { punkt: "bg-rose-500", balken: "bg-rose-500" },
};
