import Link from "next/link";
import { KONDITIONEN_TEXT, SCHICHTEN, mindestumsatz, zusatzstunden } from "@/lib/konditionen";
import { COMPANY, CONTACT, SITE } from "@/lib/site";
import {
  ANLAESSE,
  POSITION_ARTEN,
  datumLang,
  euro,
  menge,
  type Ablaufpunkt,
  type Feier,
  type Kontakt,
  type Position,
  type PositionArt,
} from "@/lib/crm-typen";
import { Drucken } from "./drucken";

/** Leiste ueber dem Blatt — erscheint nicht im Ausdruck. */
export function DokumentLeiste({ zurueck, text }: { zurueck: string; text?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <Link href={zurueck} className="text-sm text-waldgruen/55 hover:text-tonwarm-dark">
        ← Zurück
      </Link>
      <div className="flex items-center gap-4">
        {text && <p className="text-sm text-waldgruen/55">{text}</p>}
        <Drucken />
      </div>
    </div>
  );
}

const blatt =
  "papier mx-auto max-w-[190mm] border border-waldgruen/15 bg-white p-8 text-black print:max-w-none print:border-0 print:p-0";

/* ------------------------------ Laufzettel ------------------------------ */

export function Laufzettel({
  feier,
  ablauf,
  positionen,
  kompakt = false,
}: {
  feier: Feier;
  ablauf: Ablaufpunkt[];
  positionen: Position[];
  kompakt?: boolean;
}) {
  const zeiten = [
    ["Einlass", feier.zeitEinlass],
    ["Beginn", feier.zeitBeginn],
    ["Essen ab", feier.zeitEssen],
    ["Ende", feier.zeitEnde],
  ].filter(([, z]) => z) as [string, string][];

  return (
    <article className={`${blatt} ${kompakt ? "break-inside-avoid" : ""}`}>
      <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em]">
            Küchen-Laufzettel · {ANLAESSE[feier.anlass]}
          </p>
          <h1 className="mt-1 font-display text-3xl leading-tight">{feier.titel}</h1>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold leading-tight">{datumLang(feier.datum)}</p>
          <p className="mt-0.5 text-lg">
            {feier.personen != null ? `${feier.personen} Personen` : "Personenzahl offen"}
            {feier.kinder ? `, davon ${feier.kinder} Kinder` : ""}
          </p>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-base sm:grid-cols-4">
        {zeiten.map(([l, z]) => (
          <p key={l}>
            <span className="block text-xs uppercase tracking-wide text-black/55">{l}</span>
            <span className="text-xl font-semibold tabular-nums">{z}</span>
          </p>
        ))}
        {feier.raum && (
          <p className="col-span-2">
            <span className="block text-xs uppercase tracking-wide text-black/55">Raum / Tische</span>
            <span className="text-lg font-medium">{feier.raum}</span>
          </p>
        )}
      </div>

      {feier.allergien && (
        <div className="mt-5 border-2 border-black p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em]">Allergien & Unverträglichkeiten</p>
          <p className="mt-1 whitespace-pre-line text-lg font-medium">{feier.allergien}</p>
        </div>
      )}

      {(Object.keys(POSITION_ARTEN) as PositionArt[]).map((art) => {
        const liste = positionen.filter((p) => p.art === art);
        if (!liste.length) return null;
        return (
          <section key={art} className="mt-5">
            <h2 className="border-b border-black pb-1 text-sm font-semibold uppercase tracking-[0.14em]">
              {POSITION_ARTEN[art]}
            </h2>
            <table className="mt-1 w-full text-lg">
              <tbody>
                {liste.map((p) => (
                  <tr key={p.id} className="border-b border-black/15 align-baseline">
                    <td className="w-24 py-1.5 pr-4 text-right font-semibold tabular-nums">
                      {menge(p.menge)}
                      {p.einheit ? ` ${p.einheit}` : " ×"}
                    </td>
                    <td className="py-1.5">
                      {p.bezeichnung}
                      {p.notiz &&
                        p.notiz.split(" · ").map((z, i) => (
                          <span key={i} className="block text-base text-black/65">
                            {z}
                          </span>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      {positionen.length === 0 && (
        <p className="mt-5 text-lg text-black/60">Noch keine Bestellung eingetragen.</p>
      )}

      {ablauf.length > 0 && (
        <section className="mt-5">
          <h2 className="border-b border-black pb-1 text-sm font-semibold uppercase tracking-[0.14em]">
            Ablauf
          </h2>
          <table className="mt-1 w-full text-lg">
            <tbody>
              {ablauf.map((a) => (
                <tr key={a.id} className="border-b border-black/15 align-baseline">
                  <td className="w-24 py-1.5 pr-4 text-right font-semibold tabular-nums">{a.zeit}</td>
                  <td className="py-1.5">
                    {a.titel}
                    {a.notiz && <span className="block text-base text-black/65">{a.notiz}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {feier.menueNotiz && (
        <section className="mt-5">
          <h2 className="border-b border-black pb-1 text-sm font-semibold uppercase tracking-[0.14em]">
            Hinweise für die Küche
          </h2>
          <p className="mt-2 whitespace-pre-line text-lg">{feier.menueNotiz}</p>
        </section>
      )}

      <footer className="mt-6 flex justify-between border-t border-black/30 pt-2 text-xs text-black/55">
        <span>{feier.zustaendig ? `Zuständig: ${feier.zustaendig}` : "Zuständig: –"}</span>
        <span>Stand {new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date())}</span>
      </footer>
    </article>
  );
}

/* -------------------------- Angebot / Rechnung -------------------------- */

type Steuer = { satz: number; brutto: number; netto: number; steuer: number };

function steuern(positionen: Position[]): Steuer[] {
  const jeSatz = new Map<number, number>();
  for (const p of positionen) {
    if (p.preisCents == null) continue;
    jeSatz.set(p.ust, (jeSatz.get(p.ust) ?? 0) + Math.round(p.menge * p.preisCents));
  }
  return [...jeSatz.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([satz, brutto]) => {
      const netto = Math.round(brutto / (1 + satz / 100));
      return { satz, brutto, netto, steuer: brutto - netto };
    });
}

export function Beleg({
  art,
  feier,
  kontakt,
  positionen,
}: {
  art: "angebot" | "rechnung";
  feier: Feier;
  kontakt: Kontakt | null;
  positionen: Position[];
}) {
  const mitPreis = positionen.filter((p) => p.preisCents != null);
  const ohnePreis = positionen.filter((p) => p.preisCents == null);
  const st = steuern(positionen);
  const brutto = st.reduce((s, x) => s + x.brutto, 0);
  const netto = st.reduce((s, x) => s + x.netto, 0);
  const rechnung = art === "rechnung";
  const heuteText = new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Berlin",
  }).format(new Date());
  const tag = (d: string | null) => (d ? datumLang(d).replace(/^[^,]+,\s*/, "") : "–");
  const anzahlungDa = feier.anzahlungCents != null && feier.anzahlungBezahltAm != null;
  const mu = mindestumsatz(feier.datum, feier.schicht);
  const extra = zusatzstunden(feier.schicht, { einlass: feier.zeitEinlass, beginn: feier.zeitBeginn, ende: feier.zeitEnde });
  const extraCents = extra.reduce((a, x) => a + x.cents, 0);
  const ausgleich = mu ? Math.max(0, mu.cents - brutto) : 0;
  const fehltAufRechnung = rechnung && (ausgleich > 0 || extra.length > 0);

  return (
    <article className={`${blatt} text-[10.5pt] leading-relaxed`}>
      <header className="flex items-start justify-between gap-6">
        <p className="font-display text-2xl tracking-[0.12em]">WALD &amp; WIESE</p>
        <p className="text-right text-[8.5pt] leading-snug text-black/65">
          {SITE.legalName}
          <br />
          {CONTACT.street} · {CONTACT.postalCode} {CONTACT.city}
          <br />
          {CONTACT.phone} · {CONTACT.email}
          <br />
          restaurant-waldwiese.de
        </p>
      </header>

      <div className="mt-12 flex items-start justify-between gap-8">
        <div className="min-h-[32mm] w-[85mm]">
          <p className="mb-2 border-b border-black/30 pb-0.5 text-[7pt] text-black/55">
            Wald &amp; Wiese UG · {CONTACT.street} · {CONTACT.postalCode} {CONTACT.city}
          </p>
          {kontakt ? (
            <p className="whitespace-pre-line">
              {kontakt.firma && `${kontakt.firma}\n`}
              {kontakt.firma ? `z. Hd. ${kontakt.name}` : kontakt.name}
              {kontakt.adresse && `\n${kontakt.adresse}`}
            </p>
          ) : (
            <p className="text-red-700 print:hidden">Kein Kontakt an der Feier hinterlegt.</p>
          )}
          {kontakt && !kontakt.adresse && rechnung && (
            <p className="mt-1 text-xs text-red-700 print:hidden">
              Die Anschrift fehlt noch – beim Kontakt eintragen.
            </p>
          )}
        </div>
        <table className="text-[9.5pt]">
          <tbody>
            {rechnung ? (
              <>
                <Zeile l="Rechnungsnummer" r={feier.rechnungNr ?? "fehlt"} fehlt={!feier.rechnungNr} />
                <Zeile l="Rechnungsdatum" r={feier.rechnungDatum ? tag(feier.rechnungDatum) : "fehlt"} fehlt={!feier.rechnungDatum} />
                <Zeile l="Leistungsdatum" r={feier.datum ? tag(feier.datum) : "fehlt"} fehlt={!feier.datum} />
              </>
            ) : (
              <>
                <Zeile l="Datum" r={heuteText} />
                <Zeile l="Veranstaltung am" r={tag(feier.datum)} />
              </>
            )}
          </tbody>
        </table>
      </div>

      <h1 className="mt-10 font-display text-2xl">{rechnung ? "Rechnung" : "Angebot"}</h1>
      <p className="mt-2">
        {ANLAESSE[feier.anlass]} am {tag(feier.datum)} {" "}
        im Restaurant Wald &amp; Wiese
        {feier.personen != null && `, ${feier.personen} Personen`}
        {feier.zeitBeginn && !rechnung && `, Beginn ${feier.zeitBeginn} Uhr`}.
      </p>

      <table className="mt-6 w-full text-[9.5pt]">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="w-14 py-1.5 font-semibold">Menge</th>
            <th className="py-1.5 font-semibold">Leistung</th>
            <th className="w-24 py-1.5 text-right font-semibold">Einzelpreis</th>
            <th className="w-12 py-1.5 text-right font-semibold">USt</th>
            <th className="w-24 py-1.5 text-right font-semibold">Gesamt</th>
          </tr>
        </thead>
        <tbody>
          {mitPreis.map((p) => (
            <tr key={p.id} className="border-b border-black/15 align-baseline">
              <td className="py-1.5 tabular-nums">
                {menge(p.menge)}
                {p.einheit ? ` ${p.einheit}` : ""}
              </td>
              <td className="py-1.5">{p.bezeichnung}</td>
              <td className="py-1.5 text-right tabular-nums">{euro(p.preisCents)}</td>
              <td className="py-1.5 text-right tabular-nums">{p.ust} %</td>
              <td className="py-1.5 text-right tabular-nums">{euro(Math.round(p.menge * (p.preisCents ?? 0)))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="ml-auto mt-4 w-[80mm] text-[9.5pt]">
        <tbody>
          {st.map((x) => (
            <SteuerZeilen key={x.satz} x={x} />
          ))}
          <tr>
            <td className="py-0.5">Summe netto</td>
            <td className="py-0.5 text-right tabular-nums">{euro(netto)}</td>
          </tr>
          <tr className="border-t border-black text-[11pt] font-semibold">
            <td className="py-1.5">{rechnung ? "Rechnungsbetrag" : "Gesamtbetrag"}</td>
            <td className="py-1.5 text-right tabular-nums">{euro(brutto)}</td>
          </tr>
          {rechnung && anzahlungDa && (
            <>
              <tr>
                <td className="py-0.5">Anzahlung vom {tag(feier.anzahlungBezahltAm)}</td>
                <td className="py-0.5 text-right tabular-nums">– {euro(feier.anzahlungCents)}</td>
              </tr>
              <tr className="border-t border-black font-semibold">
                <td className="py-1">Noch offen</td>
                <td className="py-1 text-right tabular-nums">{euro(brutto - (feier.anzahlungCents ?? 0))}</td>
              </tr>
            </>
          )}
        </tbody>
      </table>

      {ohnePreis.length > 0 && (
        <p className="mt-4 text-xs text-red-700 print:hidden">
          Ohne Preis und deshalb nicht aufgeführt: {ohnePreis.map((p) => p.bezeichnung).join(", ")}.
        </p>
      )}

      {fehltAufRechnung && (
        <p className="mt-4 text-xs text-amber-700 print:hidden">
          Laut Konditionen noch abzurechnen:
          {ausgleich > 0 && ` Mindestumsatz-Ausgleich ${euro(ausgleich)}`}
          {ausgleich > 0 && extra.length > 0 && " ·"}
          {extra.length > 0 && ` ${extra.length} Zusatzstunde(n) ${euro(extraCents)}`}
          . Bitte als Position in der Bestellung eintragen (Steuersatz mit der Steuerberatung klären).
        </p>
      )}

      {rechnung ? (
        feier.zahlungshinweis && <p className="mt-8 whitespace-pre-line">{feier.zahlungshinweis}</p>
      ) : (
        <div className="mt-8 space-y-2">
          <p>Alle Preise verstehen sich inklusive der gesetzlichen Umsatzsteuer.</p>
          {feier.schicht && mu && (
            <p>
              Gebucht: {SCHICHTEN[feier.schicht].label}. Mindestumsatz für Speisen und Getränke: {euro(mu.cents)}.
              {extra.length > 0 && ` Dazu ${extra.length} Zusatzstunde(n) außerhalb der Schicht: ${euro(extraCents)}.`}
            </p>
          )}
          {feier.schicht && KONDITIONEN_TEXT.map((k) => <p key={k}>{k}</p>)}
          {feier.anzahlungCents != null && (
            <p>Zur Bestätigung des Termins bitten wir um eine Anzahlung von {euro(feier.anzahlungCents)}.</p>
          )}
          {feier.fristPersonen && (
            <p>Bitte teilen Sie uns die endgültige Personenzahl bis zum {tag(feier.fristPersonen)} mit.</p>
          )}
          <p>Wir freuen uns auf Ihre Rückmeldung.</p>
        </div>
      )}

      <footer className="mt-14 border-t border-black/25 pt-2 text-[7.5pt] leading-relaxed text-black/60">
        {SITE.legalName} · {CONTACT.street} · {CONTACT.postalCode} {CONTACT.city} · {COMPANY.ceoTitel}: {COMPANY.ceo}
        <br />
        {COMPANY.court}, {COMPANY.register} · USt-IdNr.: {COMPANY.vatId} · Steuernummer 244/142/00636
        <br />
        Bankverbindung: Wald &amp; Wiese UG · IBAN DE55 2022 0800 0057 9665 74
      </footer>
    </article>
  );
}

function Zeile({ l, r, fehlt = false }: { l: string; r: string; fehlt?: boolean }) {
  return (
    <tr>
      <td className="pr-6 text-black/60">{l}</td>
      <td className={`text-right font-medium ${fehlt ? "text-red-700" : ""}`}>{r}</td>
    </tr>
  );
}

function SteuerZeilen({ x }: { x: Steuer }) {
  return (
    <>
      <tr>
        <td className="py-0.5">
          Netto {x.satz} % (Brutto {euro(x.brutto)})
        </td>
        <td className="py-0.5 text-right tabular-nums">{euro(x.netto)}</td>
      </tr>
      <tr>
        <td className="py-0.5">Umsatzsteuer {x.satz} %</td>
        <td className="py-0.5 text-right tabular-nums">{euro(x.steuer)}</td>
      </tr>
    </>
  );
}
