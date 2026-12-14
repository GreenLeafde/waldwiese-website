import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listAnfragen, type Anfrage } from "@/lib/crm-anfragen";
import { KATEGORIEN, kiBereit, postfachBereit, type Kategorie } from "@/lib/crm-postfach";
import { listFeiern } from "@/lib/crm";
import { alleFeierAnfragenAnlegen, anfrageAlsFeier, anfrageErledigt } from "@/app/actions/crm";
import { Seitenkopf } from "@/components/admin/crm/ui";
import { AntwortForm, PostfachKnopf } from "@/components/admin/crm/anfragen-ui";
import { flaeche, knopf, knopfLeise } from "@/components/admin/crm/stil";
import { ANLAESSE, datumKurz } from "@/lib/crm-typen";

export const metadata = { title: "Anfragen" };

const zeit = (ms: number) =>
  new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  }).format(new Date(ms));

const PUNKT: Record<string, string> = {
  feier_anfrage: "bg-emerald-500",
  feier_rueckfrage: "bg-sky-500",
  reservierung: "bg-violet-500",
  gutschein: "bg-amber-500",
  bewerbung: "bg-fuchsia-500",
  lieferant: "bg-zinc-400",
  werbung: "bg-zinc-300",
  sonstiges: "bg-zinc-400",
};

export default async function AnfragenPage({
  searchParams,
}: {
  searchParams: Promise<{ art?: string }>;
}) {
  const sess = await requireAdmin();
  const { art } = await searchParams;
  const [alle, feiern] = await Promise.all([listAnfragen(), listFeiern()]);
  const feierTitel = new Map(feiern.map((f) => [f.id, f.titel]));
  const offenAlle = alle.filter((a) => a.status === "offen");
  const offen = art ? offenAlle.filter((a) => (a.kategorie ?? "neu") === art) : offenAlle;
  const erledigt = alle.filter((a) => a.status === "erledigt").slice(0, 60);
  const zaehler = new Map<string, number>();
  for (const a of offenAlle) zaehler.set(a.kategorie ?? "neu", (zaehler.get(a.kategorie ?? "neu") ?? 0) + 1);
  const pBereit = postfachBereit();
  const kBereit = kiBereit();

  return (
    <div>
      <Seitenkopf
        titel="Anfragen"
        unter="Kontaktformular und Postfach an einem Ort. Die KI sortiert, fasst zusammen und schreibt einen Antwortentwurf."
        rechts={<PostfachKnopf bereit={pBereit} />}
      />

      {(!pBereit || !kBereit) && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          {!pBereit && <p>Das Postfach ist noch nicht verbunden (IMAP_HOST, IMAP_USER, IMAP_PASS fehlen). Bis dahin kommen nur Website-Anfragen hier an.</p>}
          {!kBereit && <p>Die KI ist noch nicht eingerichtet (ANTHROPIC_API_KEY fehlt). Bis dahin wird nichts sortiert und es gibt keine Entwürfe.</p>}
        </div>
      )}

      {offenAlle.length > 0 && (
        <nav className="mb-3 flex flex-wrap gap-1 text-xs">
          <Link href="/admin/anfragen" className={`rounded-md border px-2 py-1 ${!art ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"}`}>
            Alle {offenAlle.length}
          </Link>
          {[...zaehler.entries()].map(([k, n]) => (
            <Link
              key={k}
              href={`/admin/anfragen?art=${k}`}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 ${art === k ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400"}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${PUNKT[k] ?? "bg-zinc-300"}`} />
              {KATEGORIEN[k as Kategorie] ?? "Noch nicht sortiert"} {n}
            </Link>
          ))}
        </nav>
      )}

      {(zaehler.get("feier_anfrage") ?? 0) > 0 && (
        <form action={alleFeierAnfragenAnlegen} className="mb-3 flex items-center gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-[13px]">
          <span className="flex-1 text-zinc-600">
            {zaehler.get("feier_anfrage")} Feier-Anfrage(n) ohne Feier. Aus jedem Absender wird eine Feier mit Kontakt (Status „Neu“).
          </span>
          <button type="submit" className={knopf}>
            Alle als Feiern anlegen
          </button>
        </form>
      )}

      {offen.length === 0 ? (
        <p className={`${flaeche} px-4 py-8 text-center text-[13px] text-zinc-500`}>Keine offenen Anfragen.</p>
      ) : (
        <ul className="space-y-3">
          {offen.map((a) => (
            <AnfrageKarte key={a.id} a={a} feierTitel={a.eventId ? feierTitel.get(a.eventId) : undefined} wer={sess.name} />
          ))}
        </ul>
      )}

      {erledigt.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-2 text-[13px] font-semibold text-zinc-500">Erledigt</h2>
          <ul className={`${flaeche} divide-y divide-zinc-100 text-[13px]`}>
            {erledigt.map((a) => (
              <li key={a.id} className="flex items-baseline gap-3 px-4 py-2">
                <span className="w-24 shrink-0 tabular-nums text-zinc-400">{zeit(a.at)}</span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{a.betreff ?? "Ohne Betreff"}</span>
                  <span className="text-zinc-500">
                    {" "}
                    · {a.name}
                    {a.kategorie && ` · ${KATEGORIEN[a.kategorie as Kategorie] ?? a.kategorie}`}
                    {a.beantwortetAm && " · beantwortet"}
                  </span>
                </span>
                {a.eventId ? (
                  <Link href={`/admin/events/${a.eventId}`} className="text-zinc-600 hover:underline">
                    zur Feier
                  </Link>
                ) : (
                  <form action={anfrageErledigt}>
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="status" value="offen" />
                    <button type="submit" className="text-zinc-500 hover:text-zinc-900 hover:underline">
                      wieder öffnen
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AnfrageKarte({ a, feierTitel, wer }: { a: Anfrage; feierTitel?: string; wer: string }) {
  const kat = a.kategorie as Kategorie | null;
  const e = a.eckdaten;
  const eck = [
    e?.datum && datumKurz(e.datum),
    e?.personen != null && `${e.personen} Pers.`,
    e?.anlass && ANLAESSE[e.anlass as keyof typeof ANLAESSE],
  ].filter(Boolean);
  const vorname = a.name.includes("@") ? "" : ` ${a.name}`;
  const antwortText = a.entwurf
    ? `Guten Tag${vorname},\n\n${a.entwurf}\n\nMit freundlichen Grüßen\n${wer}\nWald & Wiese · Restaurant in Sinzing\n0160 4265772 · restaurant-waldwiese.de`
    : "";

  return (
    <li className={`${flaeche} p-4`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {kat && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-1.5 py-0.5 text-xs text-zinc-600">
            <span className={`h-1.5 w-1.5 rounded-full ${PUNKT[kat] ?? "bg-zinc-300"}`} />
            {KATEGORIEN[kat] ?? kat}
          </span>
        )}
        {a.dringend && <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-xs font-medium text-rose-700">dringend</span>}
        <span className="text-[13px] font-semibold text-zinc-900">{a.betreff ?? "Ohne Betreff"}</span>
        <span className="ml-auto text-xs tabular-nums text-zinc-400">
          {a.quelle} · {zeit(a.at)}
        </span>
      </div>
      <p className="mt-1 text-[13px] text-zinc-500">
        {a.name}
        {a.email && a.email !== a.name && ` · ${a.email}`}
        {a.telefon && ` · ${a.telefon}`}
      </p>

      {a.zusammenfassung && <p className="mt-2 text-[13px] text-zinc-800">{a.zusammenfassung}</p>}
      {(eck.length > 0 || feierTitel) && (
        <p className="mt-1 text-xs text-zinc-500">
          {eck.join(" · ")}
          {feierTitel && (
            <>
              {eck.length > 0 && " · "}
              gehört zu{" "}
              <Link href={`/admin/events/${a.eventId}`} className="font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-2">
                {feierTitel}
              </Link>
            </>
          )}
        </p>
      )}

      <details className="mt-2 text-[13px]" open={!a.zusammenfassung}>
        <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-900">Originalnachricht</summary>
        <p className="mt-2 max-h-80 overflow-auto whitespace-pre-line rounded-md bg-zinc-50 p-3 text-zinc-700">{a.text}</p>
      </details>

      {a.email && (
        <details className="mt-2 text-[13px]" open={Boolean(a.entwurf)}>
          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-900">
            {a.entwurf ? "Antwort (KI-Entwurf)" : "Antwort schreiben"}
          </summary>
          <div className="mt-2">
            <AntwortForm
              id={a.id}
              an={a.email}
              betreff={a.betreff ? (a.betreff.startsWith("Re:") ? a.betreff : `Re: ${a.betreff}`) : "Ihre Anfrage bei Wald & Wiese"}
              text={antwortText || `Guten Tag${vorname},\n\n\n\nMit freundlichen Grüßen\n${wer}\nWald & Wiese · Restaurant in Sinzing\n0160 4265772 · restaurant-waldwiese.de`}
            />
          </div>
        </details>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
        {!a.eventId && (kat === null || kat === "feier_anfrage" || kat === "sonstiges") && (
          <form action={anfrageAlsFeier}>
            <input type="hidden" name="id" value={a.id} />
            <button type="submit" className={knopf}>
              Als Feier anlegen
            </button>
          </form>
        )}
        <form action={anfrageErledigt}>
          <input type="hidden" name="id" value={a.id} />
          <button type="submit" className={knopfLeise}>
            Erledigt
          </button>
        </form>
        <span className="ml-auto text-xs text-zinc-400">
          {a.quelle === "Website" &&
            (a.bestaetigtAm ? `Eingang bestätigt ${zeit(a.bestaetigtAm)}` : a.email ? "Bestätigung nicht versendet" : "keine E-Mail")}
        </span>
      </div>
    </li>
  );
}
