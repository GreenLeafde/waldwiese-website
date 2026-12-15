import Link from "next/link";
import { waechter } from "@/lib/crm-waechter";
import { zaehleOffeneAnfragen } from "@/lib/crm-anfragen";
import { requireAdmin } from "@/lib/admin-auth";
import { cutoffMs, eventCounts } from "@/lib/analytics";
import { dbReachable } from "@/lib/db";
import {
  TERMIN_ARTEN,
  datumKurz,
  euro,
  feiernZwischen,
  heute,
  offeneAufgaben,
  plusTage,
  termineZwischen,
} from "@/lib/crm";
import { aufgabeUmschalten } from "@/app/actions/crm";
import { DbNotice } from "@/components/admin/db-notice";
import { Seitenkopf } from "@/components/admin/crm/ui";
import { KiZeile } from "@/components/admin/crm/assistent";
import { DatumBlock, Kennzahl, StatusMarke } from "@/components/admin/crm/marke";
import { flaeche } from "@/components/admin/crm/stil";

export const metadata = { title: "Heute" };

function Kasten({ titel, zahl, children }: { titel: string; zahl?: number; children: React.ReactNode }) {
  return (
    <section className={flaeche}>
      <h2 className="flex h-10 items-center gap-2 border-b border-zinc-200 px-4 text-[13px] font-semibold">
        {titel}
        {zahl != null && zahl > 0 && (
          <span className="text-xs font-normal text-zinc-400">{zahl}</span>
        )}
      </h2>
      <div className="px-4 py-1">{children}</div>
    </section>
  );
}

export default async function Heute() {
  const sess = await requireAdmin();

  if (!(await dbReachable())) {
    return (
      <div>
        <Seitenkopf titel="Heute" />
        <DbNotice />
      </div>
    );
  }

  const t = heute();
  const [feiern, termine, aufgaben, offen, web, kommend] = await Promise.all([
    feiernZwischen(t, plusTage(t, 14)),
    termineZwischen(t, plusTage(t, 14)),
    offeneAufgaben(),
    waechter(),
    eventCounts(cutoffMs(7)),
    feiernZwischen(t, plusTage(t, 365)),
  ]);
  const eingang = await zaehleOffeneAnfragen();
  const anfragen = kommend.filter((f) => f.status === "neu" || f.status === "angebot");
  const fest = kommend.filter((f) => f.status === "bestaetigt" || f.status === "anzahlung");
  const dringend = offen.filter((h) => h.dringend).length;
  const offeneTermine = termine.filter((x) => !x.erledigt);
  const tagText = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Berlin",
  }).format(new Date());

  return (
    <div>
      <Seitenkopf
        titel={`Guten Tag, ${sess.name.split(" ")[0]}`}
        unter={tagText}
      />

      <div className="mb-6">
        <KiZeile vorschlaege={["Was steht heute an?", "Was bleibt gerade liegen?", "Welche Feiern haben noch keine Bestellung?"]} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-zinc-200 bg-zinc-200 lg:grid-cols-4">
        <Kennzahl label="Feiern in 14 Tagen" wert={feiern.length} zusatz={`${feiern.filter((f) => f.datum === t).length} davon heute`} />
        <Link href="/admin/anfragen" className="contents"><Kennzahl label="Neue Anfragen" wert={eingang} zusatz={eingang ? "im Eingang, noch offen" : `${anfragen.length} Feier(n) im Angebot`} warn={eingang > 0} /></Link>
        <Kennzahl label="Fest gebucht, kommend" wert={euro(fest.reduce((n, f) => n + f.summeCents, 0))} zusatz={`${fest.length} Feier(n)`} />
        <Kennzahl label="Braucht Aufmerksamkeit" wert={offen.length} warn={dringend > 0} zusatz={dringend ? `${dringend} dringend` : "nichts Dringendes"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Kasten titel="Braucht Aufmerksamkeit" zahl={offen.length}>
          {offen.length === 0 ? (
            <p className="py-3 text-[13px] text-zinc-500">Nichts offen. Alles im Griff.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 text-[13px]">
              {offen.slice(0, 12).map((h, i) => (
                <li key={i} className="flex gap-2.5 py-2.5">
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${h.dringend ? "bg-rose-500" : "bg-zinc-400"}`} />
                  <span>
                  <Link href={h.href} className="font-medium hover:text-zinc-900 hover:underline">
                    {h.titel}
                  </Link>
                  <span className="text-zinc-500"> · {h.text}</span>
                  </span>
                </li>
              ))}
              {offen.length > 12 && (
                <li className="py-2 text-zinc-500">und {offen.length - 12} weitere</li>
              )}
            </ul>
          )}
        </Kasten>

        <Kasten titel="Feiern in den nächsten 14 Tagen" zahl={feiern.length}>
          {feiern.length === 0 ? (
            <p className="py-3 text-[13px] text-zinc-500">Keine Feier eingetragen.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 text-[13px]">
              {feiern.map((f) => (
                <li key={f.id}>
                  <Link href={`/admin/events/${f.id}`} className="group flex h-9 items-center gap-3">
                    <DatumBlock datum={f.datum} heute={f.datum === t} />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium group-hover:underline">{f.titel}</span>
                      <span className="text-zinc-400">
                        {f.zeitBeginn && ` · ${f.zeitBeginn}`}
                        {f.personen != null && ` · ${f.personen} Pers.`}
                      </span>
                    </span>
                    <StatusMarke status={f.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Kasten>

        <Kasten titel="Offene Aufgaben" zahl={aufgaben.length}>
          {aufgaben.length === 0 ? (
            <p className="py-3 text-[13px] text-zinc-500">Keine offenen Aufgaben zu Feiern.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 text-[13px]">
              {aufgaben.slice(0, 12).map((a) => (
                <li key={a.id} className="flex items-baseline gap-3 py-2">
                  <form action={aufgabeUmschalten}>
                    <input type="hidden" name="id" value={a.id} />
                    <button
                      type="submit"
                      aria-label="Als erledigt markieren"
                      className="h-4 w-4 translate-y-0.5 rounded-sm border border-zinc-300 hover:border-waldgruen"
                    />
                  </form>
                  <span className="flex-1">
                    {a.titel}
                    {a.eventId && (
                      <Link href={`/admin/events/${a.eventId}`} className="text-zinc-500 hover:text-zinc-900 hover:underline">
                        {" "}
                        · {a.eventTitel}
                      </Link>
                    )}
                    {a.zustaendig && <span className="text-zinc-500"> · {a.zustaendig}</span>}
                  </span>
                  {a.faellig && (
                    <span className={a.faellig < t ? "font-medium text-tonwarm-dark" : "text-zinc-500"}>
                      {a.faellig < t ? "überfällig " : "bis "}
                      {datumKurz(a.faellig)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Kasten>

        <Kasten titel="Besprechungen & Fristen" zahl={offeneTermine.length}>
          {offeneTermine.length === 0 ? (
            <p className="py-3 text-[13px] text-zinc-500">Nichts in den nächsten 14 Tagen.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 text-[13px]">
              {offeneTermine.map((x) => (
                <li key={x.id} className="flex items-baseline gap-4 py-2">
                  <span className="w-28 shrink-0 tabular-nums">
                    {x.datum === t ? "Heute" : datumKurz(x.datum)}
                    {x.zeit && ` ${x.zeit}`}
                  </span>
                  <span className="flex-1">
                    <span className="text-zinc-500">{TERMIN_ARTEN[x.art]}: </span>
                    {x.titel}
                    {x.eventId && (
                      <Link href={`/admin/events/${x.eventId}`} className="text-zinc-500 hover:text-zinc-900 hover:underline">
                        {" "}
                        · {x.eventTitel}
                      </Link>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Kasten>
      </div>

      <div className="mt-4">
        <Kasten titel="Website, letzte 7 Tage">
        <dl className="flex flex-wrap gap-x-12 gap-y-3 py-2 text-[13px]">
          {[
            ["Seitenaufrufe", web.pageview ?? 0],
            ["Reservierung geöffnet", web.reservation_open ?? 0],
            ["Newsletter-Anmeldungen", web.newsletter_signup ?? 0],
          ].map(([l, v]) => (
            <div key={l}>
              <dd className="text-lg font-semibold tabular-nums text-zinc-900">{v}</dd>
              <dt className="text-zinc-500">{l}</dt>
            </div>
          ))}
          <Link href="/admin/analytics" className="self-end pb-1 text-zinc-500 underline underline-offset-2 hover:text-zinc-900 hover:underline">
            Alle Auswertungen
          </Link>
        </dl>
      </Kasten>
      </div>
    </div>
  );
}
