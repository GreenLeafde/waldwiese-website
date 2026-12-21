import Link from "next/link";
import { Funke } from "@/components/admin/crm/assistent";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { getAnfrage, listAnfrageLog, listAnfragen, weitereVomAbsender } from "@/lib/crm-anfragen";
import { kiBereit } from "@/lib/crm-postfach";
import { getFeier, listFeiern } from "@/lib/crm";
import { listUsers } from "@/lib/crm-users";
import { STATUS, ANLAESSE, datumKurz } from "@/lib/crm-typen";
import { anfrageAlsFeier, anfrageErledigt, ticketErledigtWeiter, ticketFeierZuordnen, ticketNotiz } from "@/app/actions/crm";
import { AntwortEditor, ArtWahl, DringendKnopf, FaelligWahl, StatusWahl, ZustaendigWahl } from "@/components/admin/crm/tickets-ui";
import { KAT_LEER, KAT_STIL, filterQuery, filtere, leseFilter, stichtage } from "@/components/admin/crm/tickets-meta";
import { Mini } from "@/components/admin/crm/ui";
import { anhangArt, listAnhaenge, zahlungenZuAnfrage } from "@/lib/crm-zahlungen";
import { rechnungNeuAuslesen } from "@/app/actions/crm";
import { ZahlungKarte } from "@/components/admin/crm/zahlung-karte";
import { feld, knopf, knopfLeise } from "@/components/admin/crm/stil";

export const metadata = { title: "Ticket" };

const TZ = "Europe/Berlin";
const datumZeit = (ms: number) =>
  new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(ms));
const kurz = (ms: number) =>
  new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(ms));

/** Trennt die neue Nachricht vom zitierten Verlauf darunter. */
function teile(text: string): { neu: string; alt: string | null } {
  const m = text.search(/\n\s*(?:>?\s*)(?:Von:|From:|-{3,}\s*(?:Original|Ursprüngliche)|Am .{4,80}schrieb|On .{4,80}wrote)/);
  if (m < 40) return { neu: text.trim(), alt: null };
  return { neu: text.slice(0, m).trim(), alt: text.slice(m).trim() };
}

function Kasten({ titel, children, rechts }: { titel: string; children: React.ReactNode; rechts?: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex h-9 items-center justify-between border-b border-zinc-100 px-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-wider text-zinc-400">{titel}</h2>
        {rechts}
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ansicht?: string; art?: string; q?: string; weg?: string }>;
}) {
  const sess = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const f = leseFilter(sp);
  const startWeg = sp.weg === "einladen" || sp.weg === "absagen" ? sp.weg : undefined;
  const a = await getAnfrage(id);
  if (!a) notFound();

  const [verlauf, weitere, alle, feiern, users, feier, anhaenge, zahlungen] = await Promise.all([
    listAnfrageLog(id),
    weitereVomAbsender(a),
    listAnfragen(),
    listFeiern(),
    listUsers().catch(() => []),
    a.eventId ? getFeier(a.eventId) : Promise.resolve(null),
    listAnhaenge(id),
    zahlungenZuAnfrage(id),
  ]);
  const pdfs = anhaenge.filter((x) => x.mime === "application/pdf");
  const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const leute = [...new Set([...users.filter((u) => u.aktiv).map((u) => u.name), sess.name].filter((n) => n && n !== "Team"))];

  // Position in der Liste, aus der man kam
  const liste = filtere(alle, f, sess.name);
  const pos = liste.findIndex((x) => x.id === id);
  const q = filterQuery(f);
  const vor = pos > 0 ? liste[pos - 1] : null;
  const nach = pos >= 0 && pos < liste.length - 1 ? liste[pos + 1] : null;
  const naechstesOffen = liste.slice(pos + 1).find((x) => x.status !== "erledigt") ?? liste.slice(0, Math.max(pos, 0)).find((x) => x.status !== "erledigt");
  const weiterUrl = naechstesOffen ? `/admin/anfragen/${naechstesOffen.id}${q}` : `/admin/anfragen${q}`;

  const { neu, alt } = teile(a.text);
  const e = a.eckdaten;
  const eck = [
    e?.datum && ["Termin", datumKurz(e.datum)],
    e?.personen != null && ["Personen", String(e.personen)],
    e?.anlass && e.anlass !== "sonstiges" && ["Anlass", ANLAESSE[e.anlass as keyof typeof ANLAESSE] ?? e.anlass],
  ].filter(Boolean) as [string, string][];
  const st = (a.kategorie && KAT_STIL[a.kategorie]) || KAT_LEER;
  const name = a.name.includes("@") ? "" : a.name;
  const unterschrift = sess.name && sess.name !== "Team" ? sess.name : "Ihr Team von Wald & Wiese";
  const kommende = feiern
    .filter((x) => x.status !== "verloren" && x.status !== "abgerechnet")
    .sort((x, y) => (x.datum ?? "9999").localeCompare(y.datum ?? "9999"));

  return (
    <div className="-mt-2">
      {/* Kopfleiste */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
        <Link href={`/admin/anfragen${q}`} className="rounded-md px-2 py-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
          ← Anfragen
        </Link>
        {pos >= 0 && (
          <span className="text-zinc-400 tabular-nums">
            {pos + 1} / {liste.length}
          </span>
        )}
        <span className="inline-flex">
          {vor ? (
            <Link href={`/admin/anfragen/${vor.id}${q}`} title="Vorheriges" className="rounded-l-md border border-white/[0.1] bg-white/[0.03] px-2 py-0.5 hover:bg-white/[0.07]">↑</Link>
          ) : (
            <span className="rounded-l-md border border-zinc-200 px-2 py-0.5 text-zinc-300">↑</span>
          )}
          {nach ? (
            <Link href={`/admin/anfragen/${nach.id}${q}`} title="Nächstes" className="-ml-px rounded-r-md border border-white/[0.1] bg-white/[0.03] px-2 py-0.5 hover:bg-white/[0.07]">↓</Link>
          ) : (
            <span className="-ml-px rounded-r-md border border-zinc-200 px-2 py-0.5 text-zinc-300">↓</span>
          )}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {a.status === "erledigt" ? (
            <form action={anfrageErledigt}>
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="status" value="in_arbeit" />
              <button type="submit" className={knopfLeise}>Wieder öffnen</button>
            </form>
          ) : (
            <form action={ticketErledigtWeiter}>
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="weiter" value={weiterUrl} />
              <button type="submit" className={knopf}>✓ Erledigt{naechstesOffen ? " & nächstes" : ""}</button>
            </form>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Hauptspalte */}
        <div className="min-w-0 space-y-4">
          <div className="relative overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02] p-5 pl-6">
            <span className={`absolute left-0 top-6 h-6 w-[3px] rounded-r ${st.balken}`} aria-hidden />
            <div className="flex flex-wrap items-center gap-1.5">
              <ArtWahl id={a.id} wert={a.kategorie} />
              <StatusWahl id={a.id} wert={a.status} />
              <DringendKnopf id={a.id} wert={a.dringend} gross />
            </div>
            {a.aufgabe && a.status !== "erledigt" && (
              <p className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6ee7b7]"><span className="h-1.5 w-1.5 rounded-full bg-[#34d399] shadow-[0_0_6px_#34d399]" />Zu tun</p>
            )}
            <h1 className={`${a.aufgabe ? "mt-1" : "mt-4"} text-[22px] font-semibold leading-snug text-zinc-900`}>
              {a.aufgabe && a.status !== "erledigt" ? a.aufgabe : a.betreff?.trim() || "Ohne Betreff"}
            </h1>
            <p className="mt-1.5 text-[13px] text-zinc-500">
              <span className="font-medium text-zinc-800">{a.name}</span>
              {a.email && a.email !== a.name && <> · {a.email}</>}
              {a.telefon && <> · {a.telefon}</>} · {a.quelle} · {datumZeit(a.at)}
            </p>

            {eck.length > 0 && (
              <dl className="mt-4 grid grid-cols-3 gap-2 sm:max-w-md">
                {eck.map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2">
                    <dt className="text-[11px] text-zinc-500">{k}</dt>
                    <dd className="truncate text-[15px] font-semibold text-zinc-900">{v}</dd>
                  </div>
                ))}
              </dl>
            )}

            {a.zusammenfassung && (
              <div className="ki-auf relative mt-5 overflow-hidden rounded-xl border border-[#9b72ff]/20 bg-[linear-gradient(135deg,rgba(79,140,255,.07),rgba(155,114,255,.06)_50%,rgba(232,107,180,.05))] p-4">
                <p className="flex items-center gap-1.5 text-[12px]">
                  <Funke className="h-3.5 w-3.5" />
                  <span className="ki-text font-semibold">KI-Zusammenfassung</span>
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-zinc-800">{a.zusammenfassung}</p>
              </div>
            )}
            {a.aufgabe && a.status !== "erledigt" && a.betreff && (
              <p className="mt-3 truncate text-[12px] text-zinc-400">Betreff: {a.betreff}</p>
            )}
          </div>

          {zahlungen.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-[12px] font-semibold uppercase tracking-wider text-zinc-400">Zahlung</h2>
              {zahlungen.map((z) => (
                <ZahlungKarte key={z.id} z={z} heute={stichtage().heute} />
              ))}
            </section>
          )}

          <Kasten titel="Nachricht">
            <div className="whitespace-pre-line text-[14px] leading-relaxed text-zinc-800">{neu || "(leer)"}</div>
            {alt && (
              <details className="mt-3">
                <summary className="cursor-pointer text-[12px] text-zinc-500 hover:text-zinc-900">Bisherigen Mailverlauf anzeigen</summary>
                <div className="mt-2 max-h-[28rem] overflow-auto whitespace-pre-line rounded-lg border border-white/[0.06] bg-black/20 p-3 text-[13px] text-zinc-600">{alt}</div>
              </details>
            )}
          </Kasten>

          {anhaenge.length > 0 && (
            <Kasten
              titel={`Anhänge (${anhaenge.length})`}
              rechts={
                pdfs.length > 0 && zahlungen.length === 0 && kiBereit() ? (
                  <form action={rechnungNeuAuslesen}>
                    <input type="hidden" name="anfrageId" value={a.id} />
                    <input type="hidden" name="anhangId" value={pdfs[0].id} />
                    <button type="submit" className="rounded-md bg-violet-700 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-violet-800">
                      Rechnung mit KI auslesen
                    </button>
                  </form>
                ) : null
              }
            >
              <ul className="flex flex-wrap gap-2">
                {anhaenge.map((h) => (
                  <li key={h.id}>
                    <a
                      href={`/admin/anfragen/anhang/${h.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-md border border-white/[0.08] px-2.5 py-1.5 text-[13px] hover:bg-white/[0.05]"
                    >
                      <span className={`rounded px-1 text-[10px] font-bold ${anhangArt(h.mime).ton}`}>{anhangArt(h.mime).text}</span>
                      <span className="max-w-64 truncate text-zinc-800">{h.name}</span>
                      <span className="text-[11px] text-zinc-400">{kb(h.groesse)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </Kasten>
          )}

          {a.email ? (
            <div id="antwort" className="scroll-mt-20">
            <Kasten titel={a.entwurf ? "Antwort · KI-Entwurf liegt bereit" : "Antwort"}>
              <AntwortEditor
                id={a.id}
                an={a.email}
                betreff={a.betreff ? (/^(re|aw):/i.test(a.betreff) ? a.betreff : `Re: ${a.betreff}`) : "Ihre Anfrage bei Wald & Wiese"}
                anrede={name ? `Guten Tag ${name},` : "Guten Tag,"}
                gruss={`Mit freundlichen Grüßen\n${unterschrift}\nWald & Wiese · Restaurant in Sinzing\n0160 4265772 · restaurant-waldwiese.de`}
                entwurf={a.entwurf}
                kiBereit={kiBereit()}
                art={a.kategorie === "bewerbung" ? "bewerbung" : a.kategorie === "feier_anfrage" ? "feier" : null}
                start={startWeg}
              />
            </Kasten>
            </div>
          ) : (
            <Kasten titel="Antwort">
              <p className="text-[13px] text-zinc-500">Keine E-Mail-Adresse vorhanden{a.telefon ? `, bitte anrufen: ${a.telefon}` : ""}.</p>
            </Kasten>
          )}

          <Kasten titel="Notizen & Verlauf">
            <form action={ticketNotiz} className="flex gap-2">
              <input type="hidden" name="id" value={a.id} />
              <input name="text" required maxLength={4000} placeholder="Interne Notiz, z. B. „Angerufen, ruft morgen zurück“" className={feld} />
              <button type="submit" className={knopfLeise}>Notiz</button>
            </form>
            <ol className="mt-3 space-y-2">
              {verlauf.map((v) => (
                <li key={v.id} className="flex gap-2 text-[13px]">
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${v.art === "notiz" ? "bg-amber-400" : "bg-zinc-300"}`} />
                  <div className={v.art === "notiz" ? "flex-1 rounded-md bg-amber-50 px-2.5 py-1.5" : "flex-1"}>
                    <p className={v.art === "notiz" ? "whitespace-pre-line text-zinc-900" : "text-zinc-600"}>{v.text}</p>
                    <p className="text-[11px] text-zinc-400">
                      {v.wer} · {kurz(v.at)}
                    </p>
                  </div>
                </li>
              ))}
              <li className="flex gap-2 text-[13px]">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-300" />
                <p className="text-zinc-500">
                  Eingegangen über {a.quelle} · {kurz(a.at)}
                  {a.bestaetigtAm && ` · Eingangsbestätigung ${kurz(a.bestaetigtAm)}`}
                </p>
              </li>
            </ol>
          </Kasten>
        </div>

        {/* Seitenleiste */}
        <aside className="space-y-4">
          <section className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="text-[13px]">
              <p className="mb-1 text-[12px] text-zinc-500">Zuständig</p>
              <ZustaendigWahl id={a.id} wert={a.zustaendig} leute={leute} />
              {a.beantwortetAm && <p className="mt-1 text-[11px] text-zinc-400">beantwortet {kurz(a.beantwortetAm)}</p>}
            </div>
            <div className="mt-3 text-[13px]">
              <p className="mb-1 text-[12px] text-zinc-500">Wiedervorlage</p>
              <FaelligWahl id={a.id} wert={a.faellig} heute={stichtage().heute} />
            </div>
          </section>

          <Kasten titel="Feier">
            {feier ? (
              <div className="space-y-2 text-[13px]">
                <Link href={`/admin/events/${feier.id}`} className="block rounded-md border border-emerald-200 bg-emerald-50/60 p-2.5 hover:bg-emerald-50">
                  <p className="font-medium text-zinc-900">{feier.titel}</p>
                  <p className="mt-0.5 text-[12px] text-zinc-600">
                    {feier.datum ? datumKurz(feier.datum) : "ohne Datum"}
                    {feier.personen != null && ` · ${feier.personen} Pers.`} · {STATUS.find((x) => x.id === feier.status)?.label ?? feier.status}
                  </p>
                  <p className="mt-1 text-[12px] font-medium text-emerald-800">Akte öffnen →</p>
                </Link>
                <form action={ticketFeierZuordnen}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="eventId" value="-" />
                  <Mini>Zuordnung lösen</Mini>
                </form>
              </div>
            ) : (
              <div className="space-y-3 text-[13px]">
                <form action={anfrageAlsFeier}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className={`${knopf} w-full`}>+ Als neue Feier anlegen</button>
                </form>
                {kommende.length > 0 && (
                  <form action={ticketFeierZuordnen} className="space-y-1.5">
                    <input type="hidden" name="id" value={a.id} />
                    <select name="eventId" className={feld} defaultValue="">
                      <option value="" disabled>
                        Zu bestehender Feier …
                      </option>
                      {kommende.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.datum ? `${datumKurz(x.datum)} · ` : ""}
                          {x.titel}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className={`${knopfLeise} w-full`}>Zuordnen</button>
                  </form>
                )}
              </div>
            )}
          </Kasten>

          <Kasten titel="Absender">
            <div className="space-y-1 text-[13px]">
              <p className="font-medium text-zinc-900">{a.name}</p>
              {a.email && (
                <a href={`mailto:${a.email}`} className="block truncate text-zinc-600 hover:underline">
                  {a.email}
                </a>
              )}
              {a.telefon && (
                <a href={`tel:${a.telefon.replace(/\s/g, "")}`} className="block text-zinc-600 hover:underline">
                  {a.telefon}
                </a>
              )}
            </div>
            {weitere.length > 0 && (
              <div className="mt-3 border-t border-zinc-100 pt-2">
                <p className="mb-1 text-[12px] text-zinc-400">Weitere Tickets ({weitere.length})</p>
                <ul className="space-y-1">
                  {weitere.map((w) => (
                    <li key={w.id}>
                      <Link href={`/admin/anfragen/${w.id}${q}`} className="flex items-center gap-2 rounded px-1 py-0.5 text-[12px] hover:bg-white/[0.05]">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${w.status === "erledigt" ? "bg-zinc-300" : "bg-sky-500"}`} />
                        <span className="min-w-0 flex-1 truncate text-zinc-700">{w.betreff ?? "Ohne Betreff"}</span>
                        <span className="shrink-0 tabular-nums text-zinc-400">{kurz(w.at).slice(0, 6)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Kasten>
        </aside>
      </div>
    </div>
  );
}
