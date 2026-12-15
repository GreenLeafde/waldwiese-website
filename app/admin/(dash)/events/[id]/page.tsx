import Link from "next/link";
import { Funke } from "@/components/admin/crm/assistent";
import { getStand } from "@/lib/crm-stand";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/admin-auth";
import {
  ANLAESSE,
  POSITION_ARTEN,
  STATUS,
  TERMIN_ARTEN,
  aufgabenVonFeier,
  datumKurz,
  datumLang,
  euro,
  getFeier,
  heute,
  hinweise,
  listAblauf,
  listExtras,
  listKontakte,
  listLog,
  listPositionen,
  menge,
  statusLabel,
  termineVonFeier,
  type PositionArt,
} from "@/lib/crm";
import { listUsers } from "@/lib/crm-users";
import { listDateien, listMails, mailBereit } from "@/lib/crm-post";
import { MailForm } from "@/components/admin/crm/mail-form";
import { SCHICHTEN, mindestumsatz, storno, zusatzstunden } from "@/lib/konditionen";
import {
  feierStandAktualisieren,
  ablaufHinzu,
  ablaufWeg,
  aufgabeHinzu,
  aufgabeUmschalten,
  aufgabeWeg,
  dateiHochladen,
  dateiWeg,
  feierLoeschen,
  feierSpeichern,
  geldSpeichern,
  notizAnhaengen,
  positionHinzu,
  positionWeg,
  statusSetzen,
  terminHinzu,
  terminUmschalten,
  terminWeg,
} from "@/app/actions/crm";
import { FeierFelder } from "@/components/admin/crm/feier-felder";
import { ShowBereich } from "@/components/admin/crm/show-bereich";
import { getShow, listKuenstler, listMarketing, listVerkaeufe } from "@/lib/crm-shows";
import { Abschnitt, Feld, Mini, Senden, SpeicherForm } from "@/components/admin/crm/ui";
import { MenueRechner } from "@/components/admin/crm/menue-rechner";
import { STATUS_FARBE, feld, flaeche } from "@/components/admin/crm/stil";

export const maxDuration = 300;
export const metadata = { title: "Feier" };

const zeitpunkt = (ms: number) =>
  new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  }).format(new Date(ms));

export default async function FeierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sess = await requireViewer();
  if (sess.rolle === "kueche") redirect(`/admin/events/${id}/laufzettel`);

  const feier = await getFeier(id);
  if (!feier) notFound();

  const [ablauf, positionen, termine, aufgaben, protokoll, extras, kontakte, users, alleHinweise] =
    await Promise.all([
      listAblauf(id),
      listPositionen(id),
      termineVonFeier(id),
      aufgabenVonFeier(id),
      listLog(id),
      listExtras(true),
      listKontakte(),
      listUsers(),
      hinweise(),
    ]);
  const [dateien, mails, stand] = await Promise.all([listDateien(id), listMails(id), getStand(id)]);
  const eigen = feier.anlass === "eigenes_event";
  const showDaten = eigen
    ? await Promise.all([getShow(id), listVerkaeufe(id), listKuenstler(id), listMarketing(id)])
    : null;
  const team = users.filter((u) => u.aktiv).map((u) => u.name);
  const offen = alleHinweise.filter((h) => h.eventId === id);
  const kontakt = kontakte.find((k) => k.id === feier.kontaktId);
  const mitPreis = positionen.filter((p) => p.preisCents != null);
  const ohnePreis = positionen.length - mitPreis.length;

  const t = heute();
  const tage = feier.datum
    ? Math.round((Date.parse(`${feier.datum}T12:00:00Z`) - Date.parse(`${t}T12:00:00Z`)) / 86400000)
    : null;
  const countdown =
    tage == null ? "Datum offen" : tage === 0 ? "Heute" : tage > 0 ? `in ${tage} Tag${tage === 1 ? "" : "en"}` : `vor ${-tage} Tag${tage === -1 ? "" : "en"}`;
  const stufe = STATUS.findIndex((x) => x.id === feier.status);
  const zeile = "flex items-baseline justify-between gap-3 py-1.5";

  // Konditionen 2027: Mindestumsatz je Schicht, Zusatzstunden, Storno.
  const mu = mindestumsatz(feier.datum, feier.schicht);
  const extra = zusatzstunden(feier.schicht, { einlass: feier.zeitEinlass, beginn: feier.zeitBeginn, ende: feier.zeitEnde });
  const extraCents = extra.reduce((a, x) => a + x.cents, 0);
  const ausgleich = mu ? Math.max(0, mu.cents - feier.summeCents) : 0;
  const sto = mu && feier.status !== "verloren" && feier.status !== "durchgefuehrt" && feier.status !== "abgerechnet"
    ? storno(feier.datum, feier.gebuchtAm, mu.cents, t)
    : null;

  return (
    <div>
      <div className="mb-4">
        <p className="mb-1 text-xs text-zinc-500">
          <Link href={eigen ? "/admin/shows" : "/admin/events"} className="hover:text-zinc-900">
            {eigen ? "Eigene Events" : "Feiern"}
          </Link>
          <span className="mx-1.5 text-zinc-300">/</span>
          {ANLAESSE[feier.anlass]}
        </p>
        <h1 className="text-xl font-semibold text-zinc-900">{feier.titel}</h1>
        <p className="mt-1 text-[13px] text-zinc-500">
          {datumLang(feier.datum)}
          {feier.zeitBeginn && ` · ${feier.zeitBeginn} Uhr`}
          {feier.personen != null && ` · ${feier.personen} Personen`}
          {kontakt && (
            <>
              {" · "}
              <Link href={`/admin/kontakte/${kontakt.id}`} className="text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900">
                {kontakt.firma ? `${kontakt.firma}, ${kontakt.name}` : kontakt.name}
              </Link>
            </>
          )}
        </p>
      </div>

      {/* Status als Schrittfolge: ein Klick setzt den Status */}
      {!eigen && (
      <form action={statusSetzen} className="mb-4 flex flex-wrap items-center gap-1">
        <input type="hidden" name="id" value={id} />
        {STATUS.filter((x) => x.id !== "verloren").map((x, i) => {
          const an = x.id === feier.status;
          const durch = feier.status !== "verloren" && i < stufe;
          return (
            <button
              key={x.id}
              type="submit"
              name="status"
              value={x.id}
              aria-pressed={an}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                an
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : durch
                    ? "border-zinc-200 bg-zinc-100 text-zinc-700 hover:border-zinc-400"
                    : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-400 hover:text-zinc-900"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${an || durch ? STATUS_FARBE[x.id].punkt : "bg-zinc-300"}`} />
              {x.label}
            </button>
          );
        })}
        {feier.status === "verloren" && (
          <span className="inline-flex h-7 items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700">
            Verloren{feier.verlorenGrund ? `: ${feier.verlorenGrund}` : ""}
          </span>
        )}
      </form>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_272px]">
        <aside className="space-y-4 lg:sticky lg:top-16 lg:order-2">
          {offen.length > 0 && (
            <div className="rounded-xl border border-[#fbbf24]/20 bg-[linear-gradient(180deg,rgba(251,191,36,.08),rgba(251,191,36,.02))] px-3.5 py-3 text-[13px]">
              <p className="mb-1.5 text-[11.5px] font-medium text-[#fcd34d]">Achtung</p>
              <ul className="space-y-1.5">
                {offen.map((h, i) => (
                  <li key={i} className={`flex gap-2 ${h.dringend ? "text-[#fde7b0]" : "text-zinc-600"}`}>
                    <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${h.dringend ? "bg-amber-400 shadow-[0_0_6px_#fbbf24]" : "bg-zinc-400"}`} />
                    {h.text}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={`${flaeche} px-3 py-2 text-[13px] sm:grid sm:grid-cols-2 sm:gap-x-8 lg:block`}>
            {[
              ["Termin", countdown],
              ["Personen", feier.personen != null ? String(feier.personen) : "offen"],
              ["Summe", mitPreis.length ? euro(feier.summeCents) : "offen"],
              [
                "Anzahlung",
                feier.anzahlungCents == null ? "keine" : feier.anzahlungBezahltAm ? "bezahlt" : `${euro(feier.anzahlungCents)} offen`,
              ],
              ["Zuständig", feier.zustaendig ?? "–"],
              ["Telefon", kontakt?.telefon ?? "–"],
              ["E-Mail", kontakt?.email ?? "–"],
            ].map(([l, w]) => (
              <div key={l} className={zeile}>
                <span className="text-zinc-500">{l}</span>
                <span className="min-w-0 truncate text-right font-medium text-zinc-900">{w}</span>
              </div>
            ))}
          </div>

          {feier.schicht && (
            <div className={`${flaeche} px-3 py-2 text-[13px]`}>
              <p className="pb-1 text-xs font-medium text-zinc-500">Konditionen</p>
              <div className={zeile}>
                <span className="text-zinc-500">Schicht</span>
                <span className="font-medium">{SCHICHTEN[feier.schicht].label}</span>
              </div>
              <div className={zeile}>
                <span className="text-zinc-500">Mindestumsatz</span>
                <span className="font-medium tabular-nums">{mu ? euro(mu.cents) : "Datum fehlt"}</span>
              </div>
              {mu && (
                <div className={zeile}>
                  <span className="text-zinc-500">Fehlt noch</span>
                  <span className={`font-medium tabular-nums ${ausgleich > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                    {ausgleich > 0 ? euro(ausgleich) : "erreicht"}
                  </span>
                </div>
              )}
              <div className={zeile}>
                <span className="text-zinc-500">Zusatzstunden</span>
                <span className="font-medium tabular-nums">
                  {extra.length ? `${extra.length} · ${euro(extraCents)}` : "keine"}
                </span>
              </div>
              {extra.length > 0 && (
                <p className="pb-1 text-xs text-zinc-400">{extra.map((x) => `${x.von}–${x.bis}`).join(", ")}</p>
              )}
              {sto && (
                <div className={`${zeile} border-t border-zinc-100 mt-1 pt-2`}>
                  <span className="text-zinc-500">Absage heute</span>
                  <span className="text-right font-medium tabular-nums">
                    {sto.satz} % · {euro(sto.cents)}
                  </span>
                </div>
              )}
              {sto && (
                <p className="text-xs text-zinc-400">
                  {sto.text}
                  {sto.abDatum && `, nächste Stufe ab ${datumKurz(sto.abDatum)}`}
                  {!feier.gebuchtAm && (feier.status === "neu" || feier.status === "angebot") && " · noch nicht bestätigt"}
                </p>
              )}
            </div>
          )}

          <div className={`${flaeche} p-1 text-[13px]`}>
            {[
              ["Küchen-Laufzettel", "laufzettel"],
              ["Angebot", "angebot"],
              ["Rechnung", "rechnung"],
            ].map(([l, h]) => (
              <Link key={h} href={`/admin/events/${id}/${h}`} className="flex h-8 items-center justify-between rounded-md px-2 text-zinc-700 hover:bg-white/[0.05] hover:text-zinc-900">
                {l} <span className="text-zinc-400">↗</span>
              </Link>
            ))}
          </div>

          <form action={statusSetzen} className="flex gap-2">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="status" value="verloren" />
            <input name="grund" maxLength={300} defaultValue={feier.verlorenGrund ?? ""} placeholder="Abgesagt? Grund" className={feld} />
            <Senden leise>Verloren</Senden>
          </form>
        </aside>

        <div className="min-w-0 lg:order-1">
        {showDaten && <span hidden data-nav-pfad="/admin/shows" />}
        {showDaten && (
          <ShowBereich eventId={id} show={showDaten[0]} verkaeufe={showDaten[1]} kuenstler={showDaten[2]} marketing={showDaten[3]} heute={t} />
        )}
        {!eigen && (
        <section className="ki-rand ki-auf mb-5 overflow-hidden rounded-2xl bg-[#121316] p-5">
          <div className="ki-aura opacity-60" aria-hidden>
            <span className="-right-16 -top-24 h-56 w-72 bg-[#9b72ff]/20" />
            <span className="-left-20 bottom-[-40%] h-56 w-72 bg-[#4f8cff]/15 [animation-delay:-4s]" />
          </div>
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-[12px] text-zinc-500">
              <Funke className="h-4 w-4" />
              <span className="ki-text whitespace-nowrap text-[13px] font-semibold">KI-Stand</span>
              {stand && (
                <span className="inline-flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 rounded-full ${stand.wartetAuf === "uns" ? "bg-amber-400 shadow-[0_0_6px_#fbbf24]" : stand.wartetAuf === "kunde" ? "bg-sky-400 shadow-[0_0_6px_#38bdf8]" : "bg-emerald-400 shadow-[0_0_6px_#34d399]"}`} />
                  {stand.wartetAuf === "uns" ? "Wir sind dran" : stand.wartetAuf === "kunde" ? "Wartet auf Kunde" : "Alles geklärt"}
                  {stand.letzterKontaktAt && ` · letzter Kontakt ${new Date(stand.letzterKontaktAt).toLocaleDateString("de-DE")}${stand.letzterVon ? ` (${stand.letzterVon === "kunde" ? "Kunde" : "wir"})` : ""}`}
                </span>
              )}
            </p>
            <form action={feierStandAktualisieren}>
              <input type="hidden" name="id" value={id} />
              <button type="submit" className="rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-[12px] text-zinc-600 hover:border-[#9b72ff]/50 hover:bg-[#9b72ff]/10 hover:text-zinc-900">
                {stand ? "Neu zusammenfassen" : "Stand von der KI erstellen lassen"}
              </button>
            </form>
          </div>
          {stand ? (
            <>
              <p className="relative mt-3 text-[14.5px] leading-relaxed text-zinc-800">{stand.stand}</p>
              {stand.naechsterSchritt && (
                <p className="relative mt-3 flex gap-2 rounded-lg bg-white/[0.04] px-3 py-2 text-[13.5px] font-medium text-zinc-900">
                  <span className="ki-text shrink-0 whitespace-nowrap">Nächster Schritt</span>
                  <span>{stand.naechsterSchritt}</span>
                </p>
              )}
              {stand.offen.length > 0 && (
                <ul className="relative mt-3 flex flex-wrap gap-1.5">
                  {stand.offen.map((o) => (
                    <li key={o} className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[12px] text-zinc-600">
                      {o}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="relative mt-2 text-[13px] text-zinc-500">Noch keine Zusammenfassung. Die KI liest dafür alle Mails und Notizen zu dieser Feier.</p>
          )}
        </section>
        )}
        <Abschnitt titel="Eckdaten" id="eckdaten">
          <SpeicherForm action={feierSpeichern}>
            <input type="hidden" name="id" value={id} />
            <FeierFelder feier={feier} kontakte={kontakte} team={team} />
          </SpeicherForm>
        </Abschnitt>

        <Abschnitt titel="Ablauf" id="ablauf">
          {ablauf.length > 0 && (
            <ul className="mb-4 divide-y divide-zinc-100 text-[13px]">
              {ablauf.map((a) => (
                <li key={a.id} className="flex items-baseline gap-4 py-2">
                  <span className="w-12 shrink-0 font-medium tabular-nums">{a.zeit}</span>
                  <span className="flex-1">
                    {a.titel}
                    {a.notiz && <span className="text-zinc-500"> – {a.notiz}</span>}
                  </span>
                  <form action={ablaufWeg}>
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="id" value={a.id} />
                    <Mini>Entfernen</Mini>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={ablaufHinzu} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="eventId" value={id} />
            <Feld label="Uhrzeit" className="w-28">
              <input type="time" name="zeit" required className={feld} />
            </Feld>
            <Feld label="Was passiert" className="min-w-40 flex-1">
              <input name="titel" required maxLength={160} placeholder="z. B. Glühweinempfang" className={feld} />
            </Feld>
            <Feld label="Hinweis" className="min-w-40 flex-1">
              <input name="notiz" maxLength={400} className={feld} />
            </Feld>
            <Senden leise>Hinzufügen</Senden>
          </form>
        </Abschnitt>

        <Abschnitt
          id="bestellung"
          titel="Bestellung"
          rechts={
            <span className="text-[13px] text-zinc-500">
              {mitPreis.length > 0 && `Summe ${euro(feier.summeCents)}`}
              {ohnePreis > 0 && ` · ${ohnePreis} ohne Preis`}
            </span>
          }
        >
          <MenueRechner eventId={id} personen={feier.personen} muCents={eigen ? null : (mu?.cents ?? null)} summeCents={feier.summeCents} />

          {(Object.keys(POSITION_ARTEN) as PositionArt[]).map((art) => {
            const liste = positionen.filter((p) => p.art === art);
            if (!liste.length) return null;
            return (
              <div key={art} className="mb-4">
                <p className="mb-1 text-xs font-medium uppercase tracking-[0.12em] text-zinc-400">
                  {POSITION_ARTEN[art]}
                </p>
                <ul className="divide-y divide-zinc-100 text-[13px]">
                  {liste.map((p) => (
                    <li key={p.id} className="flex items-baseline gap-4 py-2">
                      <span className="w-16 shrink-0 text-right font-medium tabular-nums">
                        {menge(p.menge)}
                        {p.einheit ? ` ${p.einheit}` : " ×"}
                      </span>
                      <span className="flex-1">
                        {p.bezeichnung}
                        {p.notiz && <span className="text-zinc-500"> – {p.notiz}</span>}
                      </span>
                      <span className="w-40 shrink-0 text-right tabular-nums text-zinc-600">
                        {p.preisCents == null
                          ? "Preis offen"
                          : `${euro(p.preisCents)} · ${euro(Math.round(p.menge * p.preisCents))}`}
                      </span>
                      <form action={positionWeg}>
                        <input type="hidden" name="eventId" value={id} />
                        <input type="hidden" name="id" value={p.id} />
                        <Mini>Entfernen</Mini>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          {extras.length > 0 && (
            <form action={positionHinzu} className="mb-3 flex flex-wrap items-end gap-3">
              <input type="hidden" name="eventId" value={id} />
              <Feld label="Aus dem Katalog" className="min-w-48 flex-1">
                <select name="extraId" required defaultValue="" className={feld}>
                  <option value="" disabled>
                    Auswählen …
                  </option>
                  {extras.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {x.preisCents != null ? ` – ${euro(x.preisCents)}${x.einheit ? ` / ${x.einheit}` : ""}` : ""}
                    </option>
                  ))}
                </select>
              </Feld>
              <Feld label="Menge" className="w-24">
                <input name="menge" inputMode="decimal" defaultValue={feier.personen ?? 1} className={feld} />
              </Feld>
              <Feld label="Hinweis" className="min-w-32 flex-1">
                <input name="notiz" maxLength={400} className={feld} />
              </Feld>
              <Senden leise>Hinzufügen</Senden>
            </form>
          )}

          <form action={positionHinzu} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="eventId" value={id} />
            <Feld label="Art" className="w-32">
              <select name="art" defaultValue="menue" className={feld}>
                {Object.entries(POSITION_ARTEN).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Feld>
            <Feld label="Menge" className="w-20">
              <input name="menge" inputMode="decimal" defaultValue={1} className={feld} />
            </Feld>
            <Feld label="Bezeichnung" className="min-w-40 flex-1">
              <input name="bezeichnung" required maxLength={200} placeholder="z. B. Menü vegetarisch" className={feld} />
            </Feld>
            <Feld label="Einzelpreis €" className="w-28">
              <input name="preis" inputMode="decimal" placeholder="offen" className={feld} />
            </Feld>
            <Feld label="USt" className="w-24">
              <select name="ust" defaultValue="" className={feld}>
                <option value="">auto</option>
                <option value="7">7 %</option>
                <option value="19">19 %</option>
              </select>
            </Feld>
            <Feld label="Hinweis" className="min-w-32 flex-1">
              <input name="notiz" maxLength={400} className={feld} />
            </Feld>
            <Senden leise>Hinzufügen</Senden>
          </form>
          <p className="mt-2 text-xs text-zinc-400">
            USt „auto“: Essen 7 %, Getränke und Extras 19 %. Preise sind Bruttopreise.{" "}
            <Link href="/admin/katalog" className="underline">
              Katalog pflegen
            </Link>
          </p>
        </Abschnitt>

        <Abschnitt titel="Besprechungen & Fristen" id="termine">
          {termine.length > 0 && (
            <ul className="mb-4 divide-y divide-zinc-100 text-[13px]">
              {termine.map((t) => (
                <li key={t.id} className="flex items-baseline gap-4 py-2">
                  <span className="w-28 shrink-0 tabular-nums">
                    {datumKurz(t.datum)}
                    {t.zeit && ` ${t.zeit}`}
                  </span>
                  <span className={`flex-1 ${t.erledigt ? "text-zinc-400 line-through" : ""}`}>
                    <span className="text-zinc-500">{TERMIN_ARTEN[t.art]}: </span>
                    {t.titel}
                    {t.ort && <span className="text-zinc-500"> · {t.ort}</span>}
                    {t.notiz && <span className="text-zinc-500"> – {t.notiz}</span>}
                  </span>
                  <form action={terminUmschalten}>
                    <input type="hidden" name="id" value={t.id} />
                    <Mini>{t.erledigt ? "Wieder offen" : "Erledigt"}</Mini>
                  </form>
                  <form action={terminWeg}>
                    <input type="hidden" name="id" value={t.id} />
                    <Mini>Entfernen</Mini>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={terminHinzu} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="eventId" value={id} />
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
            <Senden leise>Hinzufügen</Senden>
          </form>
        </Abschnitt>

        <Abschnitt titel="Aufgaben" id="aufgaben">
          {aufgaben.length > 0 && (
            <ul className="mb-4 divide-y divide-zinc-100 text-[13px]">
              {aufgaben.map((a) => (
                <li key={a.id} className="flex items-baseline gap-4 py-2">
                  <form action={aufgabeUmschalten}>
                    <input type="hidden" name="id" value={a.id} />
                    <button
                      type="submit"
                      aria-label={a.erledigtAm ? "Wieder öffnen" : "Als erledigt markieren"}
                      className={`h-4 w-4 translate-y-0.5 rounded-sm border ${
                        a.erledigtAm ? "border-waldgruen bg-waldgruen" : "border-zinc-300"
                      }`}
                    />
                  </form>
                  <span className={`flex-1 ${a.erledigtAm ? "text-zinc-400 line-through" : ""}`}>
                    {a.titel}
                    {a.zustaendig && <span className="text-zinc-500"> · {a.zustaendig}</span>}
                    {a.faellig && <span className="text-zinc-500"> · bis {datumKurz(a.faellig)}</span>}
                  </span>
                  <form action={aufgabeWeg}>
                    <input type="hidden" name="id" value={a.id} />
                    <Mini>Entfernen</Mini>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={aufgabeHinzu} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="eventId" value={id} />
            <Feld label="Aufgabe" className="min-w-48 flex-1">
              <input name="titel" required maxLength={200} className={feld} />
            </Feld>
            <Feld label="Wer" className="w-36">
              <input name="zustaendig" list="crm-team" maxLength={80} className={feld} />
            </Feld>
            <Feld label="Bis" className="w-40">
              <input type="date" name="faellig" className={feld} />
            </Feld>
            <Senden leise>Hinzufügen</Senden>
          </form>
        </Abschnitt>

        <Abschnitt titel="Anzahlung & Rechnung" id="geld">
          <SpeicherForm action={geldSpeichern}>
            <input type="hidden" name="id" value={id} />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Feld label="Anzahlung €">
                <input
                  name="anzahlung"
                  inputMode="decimal"
                  defaultValue={feier.anzahlungCents != null ? (feier.anzahlungCents / 100).toFixed(2).replace(".", ",") : ""}
                  className={feld}
                />
              </Feld>
              <Feld label="Anzahlung bezahlt am">
                <input type="date" name="bezahltAm" defaultValue={feier.anzahlungBezahltAm ?? ""} className={feld} />
              </Feld>
              <Feld label="Rechnungsnummer">
                <input name="rechnungNr" maxLength={40} defaultValue={feier.rechnungNr ?? ""} placeholder="z. B. 2026-004" className={feld} />
              </Feld>
              <Feld label="Rechnungsdatum">
                <input type="date" name="rechnungDatum" defaultValue={feier.rechnungDatum ?? ""} className={feld} />
              </Feld>
              <Feld label="Zahlungshinweis auf der Rechnung" className="col-span-2 md:col-span-4">
                <textarea
                  name="zahlungshinweis"
                  rows={2}
                  maxLength={600}
                  defaultValue={feier.zahlungshinweis ?? ""}
                  placeholder="z. B. Bereits bezahlt am … per Karte. / Bitte überweisen Sie den Betrag bis … auf das Konto …"
                  className={feld}
                />
              </Feld>
            </div>
          </SpeicherForm>
        </Abschnitt>

        <Abschnitt titel="Dateien" id="dateien">
          {dateien.length > 0 && (
            <ul className="mb-4 divide-y divide-zinc-100 text-[13px]">
              {dateien.map((d) => (
                <li key={d.id} className="flex items-baseline gap-4 py-2">
                  <a href={`/admin/events/${id}/datei/${d.id}`} target="_blank" className="flex-1 font-medium hover:underline">
                    {d.name}
                  </a>
                  <span className="text-zinc-400">
                    {Math.max(1, Math.round(d.groesse / 1024))} KB · {d.wer} · {zeitpunkt(d.at)}
                  </span>
                  <form action={dateiWeg}>
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="id" value={d.id} />
                    <Mini>Entfernen</Mini>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <SpeicherForm action={dateiHochladen} knopfText="Ablegen">
            <input type="hidden" name="eventId" value={id} />
            <input
              type="file"
              name="datei"
              required
              accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
              className="block w-full text-[13px] text-zinc-600 file:mr-3 file:h-8 file:rounded-md file:border file:border-solid file:border-zinc-300 file:bg-white file:px-3 file:text-[13px] file:font-medium file:text-zinc-800"
            />
          </SpeicherForm>
          <p className="mt-2 text-xs text-zinc-400">PDF, Bild, Word oder Excel, höchstens 3 MB. Zum Beispiel die Rechnung aus der Kasse.</p>
        </Abschnitt>

        <Abschnitt titel="Mail schreiben" id="mail">
          {!mailBereit() ? (
            <p className="text-[13px] text-zinc-500">Der Mailversand ist hier nicht eingerichtet (RESEND_API_KEY fehlt).</p>
          ) : (
            <MailForm
              eventId={id}
              an={kontakt?.email ?? ""}
              anrede={kontakt ? `Guten Tag ${kontakt.name},` : "Guten Tag,"}
              gruss={`Mit freundlichen Grüßen\n${sess.name}\nWald & Wiese · Restaurant in Sinzing\n0160 4265772 · restaurant-waldwiese.de`}
              dateien={dateien.map((d) => ({ id: d.id, name: d.name }))}
              vorlagen={[
                {
                  id: "eingang",
                  label: "Eingangsbestätigung",
                  betreff: `Ihre Anfrage${feier.datum ? ` für den ${datumKurz(feier.datum)}` : ""} ist bei uns angekommen`,
                  text: `vielen Dank für Ihre Anfrage${feier.datum ? ` für den ${datumKurz(feier.datum)}` : ""}. Sie ist gut bei uns angekommen, und wir melden uns so bald wie möglich mit einem Angebot bei Ihnen.\n\nWenn es eilt, erreichen Sie uns telefonisch unter 0160 4265772.`,
                },
                {
                  id: "rechnung",
                  label: "Rechnung",
                  betreff: `Ihre Veranstaltung am ${datumKurz(feier.datum)} – Rechnung${feier.rechnungNr ? ` ${feier.rechnungNr}` : ""}`,
                  text: `vielen Dank, dass Sie Ihre Veranstaltung am ${datumKurz(feier.datum)} bei uns gefeiert haben. Wir hoffen, es hat Ihnen und Ihren Gästen gefallen.\n\nIm Anhang finden Sie die Rechnung${feier.rechnungNr ? ` ${feier.rechnungNr}` : ""}. Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer auf das in der Rechnung genannte Konto.\n\nBei Fragen melden Sie sich gern.`,
                },
                {
                  id: "angebot",
                  label: "Angebot",
                  betreff: `Ihr Angebot für den ${datumKurz(feier.datum)}`,
                  text: `vielen Dank für Ihre Anfrage. Im Anhang finden Sie unser Angebot für Ihre Feier am ${datumKurz(feier.datum)}.\n\nGeben Sie uns gern kurz Bescheid, ob es so für Sie passt oder ob wir etwas anpassen sollen.`,
                },
                {
                  id: "personen",
                  label: "Personenzahl erfragen",
                  betreff: `Ihre Feier am ${datumKurz(feier.datum)} – endgültige Personenzahl`,
                  text: `Ihre Feier am ${datumKurz(feier.datum)} rückt näher, und wir freuen uns auf Sie.\n\nDamit Küche und Service gut planen können, brauchen wir noch die endgültige Personenzahl und eventuelle Allergien oder Unverträglichkeiten.`,
                },
              ]}
            />
          )}
          {mails.length > 0 && (
            <ul className="mt-5 divide-y divide-zinc-100 border-t border-zinc-200 text-[13px]">
              {mails.map((m) => (
                <li key={m.id} className="py-2">
                  <details>
                    <summary className="flex cursor-pointer items-baseline gap-4">
                      <span className="w-24 shrink-0 tabular-nums text-zinc-400">{zeitpunkt(m.at)}</span>
                      <span className="flex-1 font-medium">{m.betreff}</span>
                      <span className="text-zinc-500">
                        an {m.an}
                        {m.anhaenge.length > 0 && ` · ${m.anhaenge.length} Anhang`}
                      </span>
                    </summary>
                    <p className="mt-2 whitespace-pre-line rounded-md bg-zinc-50 p-3 text-zinc-700">{m.text}</p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </Abschnitt>

        <Abschnitt titel="Verlauf" id="verlauf">
          <form action={notizAnhaengen} className="mb-4 flex gap-3">
            <input type="hidden" name="id" value={id} />
            <input name="text" required maxLength={600} placeholder="Kurze Notiz, z. B. „Mit Frau X telefoniert, Menü B gewünscht“" className={feld} />
            <Senden leise>Notieren</Senden>
          </form>
          <ul className="space-y-1.5 text-[13px]">
            {protokoll.map((l) => (
              <li key={l.id} className="flex gap-4">
                <span className="w-28 shrink-0 tabular-nums text-zinc-400">{zeitpunkt(l.at)}</span>
                <span className="flex-1">
                  <span className="text-zinc-500">{l.wer}: </span>
                  {l.text}
                </span>
              </li>
            ))}
          </ul>
        </Abschnitt>

        <Abschnitt titel="Feier löschen">
          <form action={feierLoeschen} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="id" value={id} />
            <Feld label="Zum Löschen LÖSCHEN eintippen – das lässt sich nicht rückgängig machen" className="w-full max-w-md">
              <input name="bestaetigung" autoComplete="off" className={feld} />
            </Feld>
            <Senden leise>Endgültig löschen</Senden>
          </form>
          <p className="mt-2 text-xs text-zinc-400">
            Abgesagte Anfragen besser auf „{statusLabel("verloren")}“ setzen, dann bleiben sie für die Auswertung erhalten.
          </p>
        </Abschnitt>
        </div>
      </div>
    </div>
  );
}
