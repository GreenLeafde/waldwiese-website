import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listAnfragen, type Anfrage } from "@/lib/crm-anfragen";
import { kiBereit, postfachBereit } from "@/lib/crm-postfach";
import { listFeiern } from "@/lib/crm";
import { anhangZaehler } from "@/lib/crm-zahlungen";
import { PostfachKnopf } from "@/components/admin/crm/anfragen-ui";
import { TicketListe } from "@/components/admin/crm/ticket-liste";
import { ANSICHTEN, filterQuery, filtere, leseFilter, passtAnsicht, stichtage, type Ansicht, type TicketZeile } from "@/components/admin/crm/tickets-meta";
import { ANLAESSE, datumKurz } from "@/lib/crm-typen";

export const maxDuration = 300;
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

const KACHELN = [
  { key: "antworten", label: "antworten", farbe: "bg-emerald-50 text-emerald-900 ring-emerald-200", zahl: "text-emerald-700" },
  { key: "bezahlen", label: "bezahlen", farbe: "bg-amber-50 text-amber-900 ring-amber-200", zahl: "text-amber-700" },
  { key: "pruefen", label: "prüfen", farbe: "bg-sky-50 text-sky-900 ring-sky-200", zahl: "text-sky-700" },
  { key: "bewerbung", label: "Bewerbungen", farbe: "bg-fuchsia-50 text-fuchsia-900 ring-fuchsia-200", zahl: "text-fuchsia-700" },
] as const;

export default async function AnfragenPage({
  searchParams,
}: {
  searchParams: Promise<{ ansicht?: string; q?: string }>;
}) {
  const sess = await requireAdmin();
  const f = leseFilter(await searchParams);
  const [alle, feiern, anhZahl] = await Promise.all([listAnfragen(), listFeiern(), anhangZaehler()]);
  const feierTitel = new Map(feiern.map((x) => [x.id, x.titel]));
  const liste = filtere(alle, f, sess.name);
  const zaehler = Object.fromEntries(
    (Object.keys(ANSICHTEN) as Ansicht[]).map((k) => [k, alle.filter((a) => passtAnsicht(a, k, sess.name)).length]),
  ) as Record<Ansicht, number>;
  const zuTun = alle.filter((a) => passtAnsicht(a, "offen", sess.name));

  const zeilen: TicketZeile[] = liste.slice(0, 300).map((a) => ({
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
    anhaenge: anhZahl.get(a.id) ?? 0,
    zahlung: null,
    aktion: a.aktion,
    aufgabe: a.aufgabe,
  }));

  const pBereit = postfachBereit();
  const kBereit = kiBereit();
  const tab = (k: Ansicht) => `/admin/anfragen${filterQuery({ ...f, ansicht: k })}`;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-zinc-900">Anfragen</h1>
        <div className="flex items-center gap-2">
          <form>
            {f.ansicht !== "offen" && <input type="hidden" name="ansicht" value={f.ansicht} />}
            <input
              name="q"
              defaultValue={f.q ?? ""}
              placeholder="Suchen …"
              className="h-8 w-44 rounded-full border-0 bg-zinc-100 px-3 text-[13px] outline-none ring-zinc-300 placeholder:text-zinc-400 focus:bg-white focus:ring-1"
            />
          </form>
          <PostfachKnopf bereit={pBereit} />
        </div>
      </div>

      {(!pBereit || !kBereit) && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          {!pBereit ? "Postfach nicht verbunden. " : ""}
          {!kBereit ? "KI nicht eingerichtet." : ""}
        </p>
      )}

      {f.ansicht === "offen" && !f.q && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {KACHELN.map((k) => {
            const n = zuTun.filter((a) => (a.kategorie === "bewerbung" ? "bewerbung" : a.aktion) === k.key).length;
            return (
              <div key={k.key} className={`rounded-2xl px-4 py-3 ring-1 ring-inset ${k.farbe}`}>
                <p className={`text-3xl font-semibold tabular-nums ${n ? k.zahl : "text-zinc-300"}`}>{n}</p>
                <p className="text-[13px]">{k.label}</p>
              </div>
            );
          })}
        </div>
      )}

      <nav className="mb-5 flex flex-wrap gap-1 rounded-full bg-zinc-100 p-1 text-[13px]">
        {(Object.keys(ANSICHTEN) as Ansicht[]).map((k) => {
          const aktiv = f.ansicht === k;
          return (
            <Link
              key={k}
              href={tab(k)}
              className={`flex-1 rounded-full px-3 py-1.5 text-center transition ${aktiv ? "bg-white font-medium text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"}`}
            >
              {ANSICHTEN[k]}
              {(k === "offen" || k === "wartet") && zaehler[k] > 0 && <span className="ml-1 text-zinc-400">{zaehler[k]}</span>}
            </Link>
          );
        })}
      </nav>

      {f.q && (
        <p className="mb-3 text-[13px] text-zinc-500">
          Suche „{f.q}“ ·{" "}
          <Link href={`/admin/anfragen${filterQuery({ ...f, q: undefined })}`} className="underline">
            zurücksetzen
          </Link>
        </p>
      )}

      <TicketListe zeilen={zeilen} detailQuery={filterQuery(f)} gruppieren={f.ansicht === "offen" && !f.q} {...stichtage()} />
      {liste.length > zeilen.length && <p className="mt-2 text-[12px] text-zinc-400">Die ersten {zeilen.length} von {liste.length}.</p>}
    </div>
  );
}
