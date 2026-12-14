import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listAnfragen, type Anfrage } from "@/lib/crm-anfragen";
import { KATEGORIEN, kiBereit, postfachBereit, type Kategorie } from "@/lib/crm-postfach";
import { listFeiern } from "@/lib/crm";
import { listUsers } from "@/lib/crm-users";
import { alleFeierAnfragenAnlegen } from "@/app/actions/crm";
import { PostfachKnopf } from "@/components/admin/crm/anfragen-ui";
import { TicketListe } from "@/components/admin/crm/tickets-ui";
import {
  ANSICHTEN,
  KAT_LEER,
  KAT_STIL,
  filterQuery,
  filtere,
  leseFilter,
  passtAnsicht,
  stichtage,
  type Ansicht,
  type TicketZeile,
} from "@/components/admin/crm/tickets-meta";
import { ANLAESSE, datumKurz } from "@/lib/crm-typen";

export const metadata = { title: "Anfragen" };

function eck(a: Anfrage): string | null {
  const e = a.eckdaten;
  const t = [
    e?.datum && datumKurz(e.datum),
    e?.personen != null && `${e.personen} P.`,
    e?.anlass && e.anlass !== "sonstiges" && ANLAESSE[e.anlass as keyof typeof ANLAESSE],
  ].filter(Boolean);
  return t.length ? t.join(" · ") : null;
}

export default async function AnfragenPage({
  searchParams,
}: {
  searchParams: Promise<{ ansicht?: string; art?: string; q?: string }>;
}) {
  const sess = await requireAdmin();
  const f = leseFilter(await searchParams);
  const [alle, feiern, users] = await Promise.all([listAnfragen(), listFeiern(), listUsers().catch(() => [])]);
  const feierTitel = new Map(feiern.map((x) => [x.id, x.titel]));
  const leute = [...new Set([...users.filter((u) => u.aktiv).map((u) => u.name), sess.name].filter((n) => n && n !== "Team"))];

  const ohneArt = filtere(alle, { ...f, art: undefined }, sess.name);
  const liste = filtere(alle, f, sess.name);
  const zaehlerArt = new Map<string, number>();
  for (const a of ohneArt) zaehlerArt.set(a.kategorie ?? "neu", (zaehlerArt.get(a.kategorie ?? "neu") ?? 0) + 1);
  const zaehlerAnsicht = Object.fromEntries(
    (Object.keys(ANSICHTEN) as Ansicht[]).map((k) => [k, alle.filter((a) => passtAnsicht(a, k, sess.name)).length]),
  ) as Record<Ansicht, number>;

  const zeilen: TicketZeile[] = liste.slice(0, 400).map((a) => ({
    id: a.id,
    betreff: a.betreff?.trim() || "Ohne Betreff",
    name: a.name,
    zusammenfassung: a.zusammenfassung,
    kategorie: a.kategorie,
    status: a.status,
    zustaendig: a.zustaendig,
    dringend: a.dringend,
    faellig: a.faellig,
    at: a.at,
    quelle: a.quelle,
    feier: a.eventId && feierTitel.has(a.eventId) ? { id: a.eventId, titel: feierTitel.get(a.eventId)! } : null,
    eck: eck(a),
    beantwortet: a.beantwortetAm != null,
  }));

  const pBereit = postfachBereit();
  const kBereit = kiBereit();
  const neueFeierAnfragen = alle.filter((a) => a.status !== "erledigt" && !a.eventId && a.kategorie === "feier_anfrage").length;
  const tab = (k: Ansicht) => `/admin/anfragen${filterQuery({ ...f, ansicht: k, art: undefined })}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">Anfragen</h1>
          <p className="mt-0.5 text-[13px] text-zinc-500">
            {zaehlerAnsicht.offen} offen · {zaehlerAnsicht.dringend} dringend · {zaehlerAnsicht.neu} neu
            {zaehlerAnsicht.faellig > 0 && <span className="text-rose-600"> · {zaehlerAnsicht.faellig} Wiedervorlage fällig</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="relative">
            {f.ansicht !== "offen" && <input type="hidden" name="ansicht" value={f.ansicht} />}
            {f.art && <input type="hidden" name="art" value={f.art} />}
            <input
              name="q"
              defaultValue={f.q ?? ""}
              placeholder="Suchen: Name, Firma, Betreff …"
              className="h-8 w-64 rounded-md border border-zinc-300 bg-white pl-8 pr-2 text-[13px] outline-none focus:border-zinc-900"
            />
            <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3 3" />
            </svg>
          </form>
          <PostfachKnopf bereit={pBereit} />
        </div>
      </div>

      {(!pBereit || !kBereit) && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          {!pBereit && <p>Das Postfach ist noch nicht verbunden (IMAP_HOST, IMAP_USER, IMAP_PASS fehlen).</p>}
          {!kBereit && <p>Die KI ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt).</p>}
        </div>
      )}

      <nav className="mb-3 flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-zinc-200">
        {(Object.keys(ANSICHTEN) as Ansicht[]).map((k) => {
          const aktiv = f.ansicht === k;
          const n = zaehlerAnsicht[k];
          return (
            <Link
              key={k}
              href={tab(k)}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 pb-2 pt-1 text-[13px] ${
                aktiv ? "border-zinc-900 font-semibold text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-900"
              }`}
            >
              {ANSICHTEN[k]}
              {k !== "erledigt" && n > 0 && (
                <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${k === "dringend" || k === "faellig" ? "bg-rose-100 text-rose-700" : "bg-zinc-100 text-zinc-600"}`}>{n}</span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Link
          href={`/admin/anfragen${filterQuery({ ...f, art: undefined })}`}
          className={`rounded-full px-2.5 py-1 text-[12px] ring-1 ring-inset ${!f.art ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-600 ring-zinc-200 hover:ring-zinc-400"}`}
        >
          Alle Arten {ohneArt.length}
        </Link>
        {[...zaehlerArt.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => {
            const st = KAT_STIL[k] ?? KAT_LEER;
            const aktiv = f.art === k;
            return (
              <Link
                key={k}
                href={`/admin/anfragen${filterQuery({ ...f, art: aktiv ? undefined : k })}`}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] ring-1 ring-inset ${aktiv ? "bg-zinc-900 text-white ring-zinc-900" : `${st.chip} hover:opacity-80`}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${st.punkt}`} />
                {KATEGORIEN[k as Kategorie] ?? "Noch nicht sortiert"} {n}
              </Link>
            );
          })}
        {f.q && (
          <Link href={`/admin/anfragen${filterQuery({ ...f, q: undefined })}`} className="ml-1 rounded-full bg-amber-50 px-2.5 py-1 text-[12px] text-amber-900 ring-1 ring-inset ring-amber-200">
            Suche „{f.q}“ ✕
          </Link>
        )}
      </div>

      {neueFeierAnfragen > 0 && f.ansicht !== "erledigt" && (
        <form action={alleFeierAnfragenAnlegen} className="mb-3 flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[13px]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <span className="flex-1 text-emerald-900">
            {neueFeierAnfragen} neue Feier-Anfrage(n) ohne Feier. Je Absender eine Feier mit Kontakt anlegen?
          </span>
          <button type="submit" className="rounded-md bg-emerald-700 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-emerald-800">
            Alle als Feiern anlegen
          </button>
        </form>
      )}

      <TicketListe
        zeilen={zeilen}
        leute={leute}
        detailQuery={filterQuery(f)}
        {...stichtage()}
      />
      {liste.length > zeilen.length && <p className="mt-2 text-[12px] text-zinc-400">Die ersten {zeilen.length} von {liste.length}. Mit der Suche eingrenzen.</p>}
    </div>
  );
}
