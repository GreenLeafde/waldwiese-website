/** Farben und Filter fuer Tickets — ohne "use client", damit Server und Client sie teilen. */
import type { Anfrage, AnfrageStatus } from "@/lib/crm-anfragen";

export const KAT_STIL: Record<string, { punkt: string; balken: string; chip: string }> = {
  feier_anfrage: { punkt: "bg-emerald-500", balken: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  feier_rueckfrage: { punkt: "bg-sky-500", balken: "bg-sky-500", chip: "bg-sky-50 text-sky-800 ring-sky-200" },
  reservierung: { punkt: "bg-violet-500", balken: "bg-violet-500", chip: "bg-violet-50 text-violet-800 ring-violet-200" },
  gutschein: { punkt: "bg-amber-500", balken: "bg-amber-500", chip: "bg-amber-50 text-amber-800 ring-amber-200" },
  bewerbung: { punkt: "bg-fuchsia-500", balken: "bg-fuchsia-500", chip: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200" },
  lieferant: { punkt: "bg-slate-500", balken: "bg-slate-400", chip: "bg-slate-100 text-slate-700 ring-slate-200" },
  werbung: { punkt: "bg-zinc-300", balken: "bg-zinc-200", chip: "bg-zinc-50 text-zinc-500 ring-zinc-200" },
  sonstiges: { punkt: "bg-zinc-400", balken: "bg-zinc-300", chip: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
};
export const KAT_LEER = { punkt: "bg-zinc-300", balken: "bg-zinc-200", chip: "bg-white text-zinc-500 ring-zinc-200" };

export const STATUS_STIL: Record<AnfrageStatus, string> = {
  offen: "bg-sky-50 text-sky-800 ring-sky-200",
  in_arbeit: "bg-amber-50 text-amber-800 ring-amber-200",
  wartet: "bg-violet-50 text-violet-800 ring-violet-200",
  erledigt: "bg-zinc-100 text-zinc-500 ring-zinc-200",
};

export const ANSICHTEN = {
  offen: "Offen",
  meine: "Meine",
  dringend: "Dringend",
  neu: "Neu",
  wartet: "Wartet",
  faellig: "Wiedervorlage",
  erledigt: "Erledigt",
} as const;
export type Ansicht = keyof typeof ANSICHTEN;

export type Filter = { ansicht: Ansicht; art?: string; q?: string };

export function leseFilter(p: { ansicht?: string; art?: string; q?: string }): Filter {
  return {
    ansicht: p.ansicht && p.ansicht in ANSICHTEN ? (p.ansicht as Ansicht) : "offen",
    art: p.art || undefined,
    q: p.q?.trim() || undefined,
  };
}

export function filterQuery(f: Filter, extra: Record<string, string | undefined> = {}): string {
  const u = new URLSearchParams();
  const alle = { ansicht: f.ansicht === "offen" ? undefined : f.ansicht, art: f.art, q: f.q, ...extra };
  for (const [k, v] of Object.entries(alle)) if (v) u.set(k, v);
  const s = u.toString();
  return s ? `?${s}` : "";
}

const heuteIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

export function passtAnsicht(a: Anfrage, ansicht: Ansicht, ich: string): boolean {
  const aktiv = a.status !== "erledigt";
  switch (ansicht) {
    case "offen":
      return aktiv;
    case "meine":
      return aktiv && a.zustaendig === ich;
    case "dringend":
      return aktiv && a.dringend;
    case "neu":
      return a.status === "offen";
    case "wartet":
      return a.status === "wartet";
    case "faellig":
      return aktiv && a.faellig != null && a.faellig <= heuteIso();
    case "erledigt":
      return !aktiv;
  }
}

export function filtere(alle: Anfrage[], f: Filter, ich: string): Anfrage[] {
  const q = f.q?.toLowerCase();
  return alle.filter(
    (a) =>
      passtAnsicht(a, f.ansicht, ich) &&
      (!f.art || (a.kategorie ?? "neu") === f.art) &&
      (!q ||
        [a.name, a.email, a.betreff, a.zusammenfassung, a.text.slice(0, 4000)].some((x) => x?.toLowerCase().includes(q))),
  );
}

/** Schlanke Zeile fuer die Liste (ohne Mailtext). */
export type TicketZeile = {
  id: string;
  betreff: string;
  name: string;
  zusammenfassung: string | null;
  kategorie: string | null;
  status: AnfrageStatus;
  zustaendig: string | null;
  dringend: boolean;
  faellig: string | null;
  at: number;
  quelle: string;
  feier: { id: string; titel: string } | null;
  eck: string | null;
  beantwortet: boolean;
};

/** Heute und gestern als JJJJ-MM-TT (Berlin). */
export function stichtage(): { heute: string; gestern: string } {
  const f = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const jetzt = Date.now();
  return { heute: f(jetzt), gestern: f(jetzt - 86_400_000) };
}
