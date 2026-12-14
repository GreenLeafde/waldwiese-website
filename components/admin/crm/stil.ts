/** Gemeinsame Klassen — bewusst ohne "use client", damit Server-Seiten sie als Text bekommen. */

export const feld =
  "block w-full min-h-8 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-[13px] leading-5 text-zinc-900 outline-none transition placeholder:text-zinc-400 hover:border-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10";
export const knopf =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-waldgruen px-3 text-[13px] font-medium text-white transition-colors hover:bg-waldgruen-dark disabled:opacity-50";
export const knopfLeise =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-300 bg-white px-3 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50";
export const kleinLink =
  "text-xs text-zinc-400 underline-offset-2 hover:text-zinc-900 hover:underline";

/** Umrandete Flaeche. Keine Schatten. */
export const flaeche = "rounded-lg border border-zinc-200 bg-white";

/** Farbe je Status: nur ein Punkt, der Rest bleibt neutral. */
export const STATUS_FARBE: Record<string, { punkt: string; balken: string }> = {
  neu: { punkt: "bg-sky-500", balken: "bg-sky-500" },
  angebot: { punkt: "bg-amber-500", balken: "bg-amber-500" },
  bestaetigt: { punkt: "bg-emerald-500", balken: "bg-emerald-500" },
  anzahlung: { punkt: "bg-teal-600", balken: "bg-teal-600" },
  durchgefuehrt: { punkt: "bg-violet-500", balken: "bg-violet-500" },
  abgerechnet: { punkt: "bg-zinc-400", balken: "bg-zinc-400" },
  verloren: { punkt: "bg-rose-500", balken: "bg-rose-500" },
};
