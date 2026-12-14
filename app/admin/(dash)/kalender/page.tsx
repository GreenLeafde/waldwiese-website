import Link from "next/link";
import { requireViewer } from "@/lib/admin-auth";
import {
  TERMIN_ARTEN,
  feiernZwischen,
  heute,
  plusTage,
  termineZwischen,
} from "@/lib/crm";
import { terminHinzu } from "@/app/actions/crm";
import { Abschnitt, Feld, Seitenkopf, Senden } from "@/components/admin/crm/ui";
import { feld, knopfLeise } from "@/components/admin/crm/stil";

export const metadata = { title: "Kalender" };

const MONATE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

function verschiebe(monat: string, um: number): string {
  const [j, m] = monat.split("-").map(Number);
  const d = new Date(Date.UTC(j, m - 1 + um, 1));
  return d.toISOString().slice(0, 7);
}

export default async function KalenderPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const sess = await requireViewer();
  const kueche = sess.rolle === "kueche";
  const t = heute();
  const { m } = await searchParams;
  const monat = m && /^\d{4}-\d{2}$/.test(m) ? m : t.slice(0, 7);
  const [jahr, mon] = monat.split("-").map(Number);

  // Raster: ab dem Montag vor dem Ersten, immer ganze Wochen.
  const erster = `${monat}-01`;
  const wochentag = (new Date(`${erster}T12:00:00Z`).getUTCDay() + 6) % 7;
  const start = plusTage(erster, -wochentag);
  const tageImMonat = new Date(Date.UTC(jahr, mon, 0)).getUTCDate();
  const wochen = Math.ceil((wochentag + tageImMonat) / 7);
  const tage = Array.from({ length: wochen * 7 }, (_, i) => plusTage(start, i));
  const ende = tage[tage.length - 1];

  const [alleFeiern, alleTermine] = await Promise.all([
    feiernZwischen(start, ende),
    kueche ? Promise.resolve([]) : termineZwischen(start, ende),
  ]);
  const feiern = kueche
    ? alleFeiern.filter((f) => ["bestaetigt", "anzahlung", "durchgefuehrt"].includes(f.status))
    : alleFeiern;

  return (
    <div>
      <Seitenkopf
        titel={`${MONATE[mon - 1]} ${jahr}`}
        unter="Feiern, Besprechungen und Fristen. Zwei Feiern am selben Tag sind hervorgehoben."
        rechts={
          <>
            <Link href={`/admin/kalender?m=${verschiebe(monat, -1)}`} className={knopfLeise}>
              ← Zurück
            </Link>
            <Link href="/admin/kalender" className={knopfLeise}>
              Heute
            </Link>
            <Link href={`/admin/kalender?m=${verschiebe(monat, 1)}`} className={knopfLeise}>
              Weiter →
            </Link>
          </>
        }
      />

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        <div className="grid min-w-[760px] grid-cols-7 text-[13px]">
          {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((w) => (
            <p key={w} className="border-b border-r border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs font-medium text-zinc-500">
              {w}
            </p>
          ))}
          {tage.map((tag) => {
            const f = feiern.filter((x) => x.datum === tag);
            const te = alleTermine.filter((x) => x.datum === tag);
            const imMonat = tag.startsWith(monat);
            return (
              <div
                key={tag}
                className={`min-h-28 border-b border-r border-zinc-200 p-1.5 ${
                  f.length > 1 ? "bg-tonwarm/10" : imMonat ? "" : "bg-zinc-50"
                }`}
              >
                <p
                  className={`mb-1 text-xs tabular-nums ${
                    tag === t
                      ? "inline-block rounded bg-waldgruen px-1.5 py-0.5 font-medium text-white"
                      : imMonat
                        ? "text-zinc-500"
                        : "text-zinc-300"
                  }`}
                >
                  {Number(tag.slice(8))}
                </p>
                {f.map((x) => {
                  const fest = ["bestaetigt", "anzahlung", "durchgefuehrt", "abgerechnet"].includes(x.status);
                  return (
                    <Link
                      key={x.id}
                      href={`/admin/events/${x.id}`}
                      title={x.titel}
                      className={`mb-1 block truncate rounded px-1.5 py-0.5 text-xs ${
                        fest
                          ? "bg-waldgruen text-white"
                          : "border border-dashed border-zinc-300 text-waldgruen"
                      }`}
                    >
                      {x.zeitBeginn && <span className="tabular-nums">{x.zeitBeginn} </span>}
                      {x.titel}
                      {x.personen != null && ` (${x.personen})`}
                    </Link>
                  );
                })}
                {te.map((x) => (
                  <p
                    key={x.id}
                    title={x.eventTitel ? `${x.titel} – ${x.eventTitel}` : x.titel}
                    className={`mb-1 truncate px-1.5 text-xs ${x.erledigt ? "text-zinc-400 line-through" : "text-tonwarm-dark"}`}
                  >
                    {x.zeit && <span className="tabular-nums">{x.zeit} </span>}
                    {x.eventId ? (
                      <Link href={`/admin/events/${x.eventId}`}>{x.titel}</Link>
                    ) : (
                      x.titel
                    )}
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        Grün gefüllt = bestätigt · gestrichelt = Anfrage oder Angebot · orange Schrift = Besprechung oder Frist
      </p>

      {!kueche && (
        <div className="mt-8 max-w-4xl">
          <Abschnitt titel="Termin ohne Feier eintragen">
            <form action={terminHinzu} className="flex flex-wrap items-end gap-3">
              <Feld label="Art" className="w-36">
                <select name="art" defaultValue="besprechung" className={feld}>
                  {Object.entries(TERMIN_ARTEN).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Feld>
              <Feld label="Datum" className="w-40">
                <input type="date" name="datum" required className={feld} />
              </Feld>
              <Feld label="Uhrzeit" className="w-28">
                <input type="time" name="zeit" className={feld} />
              </Feld>
              <Feld label="Worum geht es" className="min-w-40 flex-1">
                <input name="titel" required maxLength={160} className={feld} />
              </Feld>
              <Senden leise>Eintragen</Senden>
            </form>
          </Abschnitt>
        </div>
      )}
    </div>
  );
}
