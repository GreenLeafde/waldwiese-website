"use client";

import { useMemo, useState, useTransition } from "react";
import { karteUebernehmen } from "@/app/actions/crm";
import {
  GAENGE,
  KARTE,
  KARTEN,
  aufNeunzig,
  gangPreis,
  gerichtName,
  gerichtVon,
  type Gang,
  type Karte,
  type MenueGang,
} from "@/lib/karte";
import { feld, knopf, knopfLeise } from "./stil";

const euro = (c: number) =>
  (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

const parseEuro = (t: string): number | null => {
  const n = Number(t.replace(/\s|€/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

const MENUE_GAENGE: Gang[] = ["vorspeise", "hauptgang", "beilage", "dessert"];

const GANG_FARBE: Record<Gang, string> = {
  vorspeise: "border-amber-200 bg-amber-50/60",
  hauptgang: "border-emerald-200 bg-emerald-50/60",
  beilage: "border-sky-200 bg-sky-50/60",
  dessert: "border-rose-200 bg-rose-50/60",
  kinder: "border-violet-200 bg-violet-50/60",
};

type Props = {
  eventId: string;
  personen: number | null;
  /** Mindestumsatz der Schicht in Cent, falls bekannt. */
  muCents: number | null;
  /** Was schon in der Bestellung steht (mit Preis). */
  summeCents: number;
};

export function MenueRechner(props: Props) {
  const [modus, setModus] = useState<"menue" | "karte">("menue");
  const [karte, setKarte] = useState<Karte>("abend");
  return (
    <div className="@container mb-5 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-semibold text-emerald-900">Aus der Karte</p>
        <Umschalter
          wert={modus}
          optionen={[
            ["menue", "Menü pro Person"],
            ["karte", "Nach Karte bestellen"],
          ]}
          onChange={(v) => setModus(v as "menue" | "karte")}
        />
        <Umschalter
          wert={karte}
          optionen={Object.entries(KARTEN) as [string, string][]}
          onChange={(v) => setKarte(v as Karte)}
        />
      </div>
      {modus === "menue" ? <MenueModus {...props} karte={karte} /> : <KartenModus {...props} karte={karte} />}
    </div>
  );
}

function Umschalter({
  wert,
  optionen,
  onChange,
}: {
  wert: string;
  optionen: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <div className="inline-flex rounded-md border border-emerald-200 bg-white p-0.5">
      {optionen.map(([k, l]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
            wert === k ? "bg-waldgruen text-white" : "text-zinc-600 hover:bg-emerald-50"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ Menü-Modus ------------------------------ */

function MenueModus({ eventId, personen, muCents, summeCents, karte }: Props & { karte: Karte }) {
  const leer = (): MenueGang[] => MENUE_GAENGE.map((gang) => ({ gang, wahl: [] }));
  const [gaenge, setGaenge] = useState<MenueGang[]>(leer);
  const [preisText, setPreisText] = useState<string | null>(null);
  const [pers, setPers] = useState(String(personen ?? ""));
  const [titel, setTitel] = useState("");
  const [laeuft, starten] = useTransition();
  const [fertig, setFertig] = useState<string | null>(null);

  const preise = gaenge.map(gangPreis);
  const kartenCents = preise.reduce((a, p) => a + (p?.cents ?? 0), 0);
  const vorschlag = aufNeunzig(kartenCents);
  const preisCents = preisText == null ? vorschlag : parseEuro(preisText);
  const anzahlGaenge = gaenge.filter((g) => g.wahl.length).length;
  const p = Number(pers);
  const personenOk = Number.isInteger(p) && p > 0;
  const gesamt = preisCents != null && personenOk ? preisCents * p : null;
  const abweichung = kartenCents > 0 && preisCents != null ? (preisCents - kartenCents) / kartenCents : null;

  const aendere = (gang: Gang, fn: (g: MenueGang) => MenueGang) =>
    setGaenge((alt) => alt.map((g) => (g.gang === gang ? fn(g) : g)));

  const uebernehmen = () => {
    if (preisCents == null || !personenOk || !anzahlGaenge) return;
    const fd = new FormData();
    fd.set("eventId", eventId);
    fd.set(
      "daten",
      JSON.stringify({
        modus: "menue",
        titel: titel.trim() || `Menü ${anzahlGaenge} ${anzahlGaenge === 1 ? "Gang" : "Gänge"}`,
        preisCents,
        personen: p,
        gaenge: gaenge.filter((g) => g.wahl.length),
      }),
    );
    starten(async () => {
      await karteUebernehmen(fd);
      setGaenge(leer());
      setPreisText(null);
      setTitel("");
      setFertig(`Menü mit ${p} Personen zu je ${euro(preisCents)} übernommen.`);
    });
  };

  return (
    <div className="grid gap-4 @3xl:grid-cols-[1fr_17rem]">
      <div className="grid gap-3 @lg:grid-cols-2">
        {gaenge.map((g, i) => (
          <GangKarte
            key={g.gang}
            gang={g}
            karte={karte}
            preis={preise[i]}
            onAdd={(id) => {
              setFertig(null);
              aendere(g.gang, (x) =>
                x.wahl.some((w) => w.id === id) ? x : { ...x, wahl: [...x.wahl, { id, v: 0, anzahl: null }] },
              );
            }}
            onChange={(j, w) => aendere(g.gang, (x) => ({ ...x, wahl: x.wahl.map((y, k) => (k === j ? w : y)) }))}
            onRemove={(j) => aendere(g.gang, (x) => ({ ...x, wahl: x.wahl.filter((_, k) => k !== j) }))}
          />
        ))}
      </div>

      <div className="rounded-lg border border-emerald-200 bg-white p-3 text-[13px]">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-emerald-800">Kalkulation pro Person</p>
        <ul className="mb-2 space-y-1">
          {preise.map((pr, i) =>
            pr ? (
              <li key={i} className="flex justify-between gap-2">
                <span className="text-zinc-600">
                  {GAENGE[gaenge[i].gang]}
                  {pr.grundlage === "teuerste" && <span className="text-zinc-400"> · teuerste Wahl</span>}
                  {pr.grundlage === "schnitt" && <span className="text-zinc-400"> · Schnitt</span>}
                </span>
                <span className="tabular-nums">{euro(pr.cents)}</span>
              </li>
            ) : null,
          )}
        </ul>
        {kartenCents === 0 ? (
          <p className="text-zinc-400">Wähle links Gerichte aus der Karte.</p>
        ) : (
          <>
            <div className="flex justify-between border-t border-zinc-100 pt-2 font-medium">
              <span>Laut Karte</span>
              <span className="tabular-nums">{euro(kartenCents)}</span>
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-xs font-medium text-zinc-500">
                Menüpreis pro Person{" "}
                {preisText != null && (
                  <button type="button" className="text-emerald-700 underline" onClick={() => setPreisText(null)}>
                    Vorschlag {euro(vorschlag)}
                  </button>
                )}
              </span>
              <input
                inputMode="decimal"
                value={preisText ?? (vorschlag / 100).toFixed(2).replace(".", ",")}
                onChange={(e) => setPreisText(e.target.value)}
                className={feld}
              />
            </label>
            {abweichung != null && Math.abs(abweichung) >= 0.005 && (
              <p className={`mt-1 text-xs ${abweichung < 0 ? "text-amber-700" : "text-zinc-500"}`}>
                {abweichung < 0 ? "" : "+"}
                {Math.round(abweichung * 100)} % gegenüber der Karte
              </p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-500">Personen</span>
                <input inputMode="numeric" value={pers} onChange={(e) => setPers(e.target.value)} className={feld} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-500">Bezeichnung</span>
                <input
                  value={titel}
                  onChange={(e) => setTitel(e.target.value)}
                  placeholder={`Menü ${anzahlGaenge} Gänge`}
                  maxLength={120}
                  className={feld}
                />
              </label>
            </div>
            {gesamt != null && (
              <div className="mt-3 flex justify-between rounded-md bg-emerald-50 px-2 py-1.5 font-semibold text-emerald-900">
                <span>Gesamt</span>
                <span className="tabular-nums">{euro(gesamt)}</span>
              </div>
            )}
            {gesamt != null && muCents != null && (
              <MuHinweis muCents={muCents} cents={gesamt + summeCents} schonDa={summeCents} />
            )}
            <button
              type="button"
              disabled={laeuft || preisCents == null || !personenOk}
              onClick={uebernehmen}
              className={`${knopf} mt-3 w-full`}
            >
              {laeuft ? "Moment …" : "In die Bestellung übernehmen"}
            </button>
            <p className="mt-2 text-xs text-zinc-400">
              Die Gänge landen als Hinweis an der Position und damit auf Laufzettel, Angebot und Rechnung.
            </p>
          </>
        )}
        {fertig && <p className="mt-2 text-xs font-medium text-emerald-700">{fertig}</p>}
      </div>
    </div>
  );
}

function MuHinweis({ muCents, cents, schonDa }: { muCents: number; cents: number; schonDa: number }) {
  const fehlt = muCents - cents;
  return (
    <p className={`mt-2 text-xs ${fehlt > 0 ? "text-amber-700" : "text-emerald-700"}`}>
      Mindestumsatz {euro(muCents)}
      {schonDa > 0 && ` (mit ${euro(schonDa)} aus der Bestellung)`}:{" "}
      {fehlt > 0 ? `es fehlen noch ${euro(fehlt)}` : "erreicht"}
    </p>
  );
}

function GangKarte({
  gang,
  karte,
  preis,
  onAdd,
  onChange,
  onRemove,
}: {
  gang: MenueGang;
  karte: Karte;
  preis: ReturnType<typeof gangPreis>;
  onAdd: (id: string) => void;
  onChange: (j: number, w: MenueGang["wahl"][number]) => void;
  onRemove: (j: number) => void;
}) {
  const auswahl = useMemo(() => {
    const eigene = KARTE.filter((d) => d.karte === karte && d.gang === gang.gang);
    const gruppen = new Map<string, typeof eigene>();
    for (const d of eigene) gruppen.set(d.kategorie, [...(gruppen.get(d.kategorie) ?? []), d]);
    return [...gruppen.entries()];
  }, [karte, gang.gang]);
  const mehrere = gang.wahl.length > 1;

  return (
    <div className={`rounded-lg border p-3 ${GANG_FARBE[gang.gang]}`}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-zinc-800">
          {GAENGE[gang.gang]}
          {gang.gang === "beilage" && <span className="font-normal text-zinc-400"> · optional</span>}
        </p>
        {preis && <span className="text-xs tabular-nums text-zinc-500">{euro(preis.cents)} p. P.</span>}
      </div>
      {gang.wahl.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {gang.wahl.map((w, j) => {
            const d = gerichtVon(w.id);
            if (!d) return null;
            return (
              <li key={w.id} className="rounded-md bg-white/80 px-2 py-1.5 text-[13px]">
                <div className="flex items-start gap-2">
                  <span className="flex-1">
                    {d.name}
                    {d.veggie && <span className="ml-1 text-xs text-emerald-700">{d.veggie}</span>}
                  </span>
                  <span className="tabular-nums text-zinc-500">{euro(d.varianten[w.v]?.cents ?? 0)}</span>
                  <button
                    type="button"
                    onClick={() => onRemove(j)}
                    aria-label={`${d.name} entfernen`}
                    className="text-zinc-400 hover:text-rose-600"
                  >
                    ×
                  </button>
                </div>
                {(d.varianten.length > 1 || mehrere) && (
                  <div className="mt-1 flex gap-2">
                    {d.varianten.length > 1 && (
                      <select
                        value={w.v}
                        onChange={(e) => onChange(j, { ...w, v: Number(e.target.value) })}
                        className={`${feld} min-h-7 py-0.5 text-xs`}
                      >
                        {d.varianten.map((v, k) => (
                          <option key={k} value={k}>
                            {gerichtName(d, k)} – {euro(v.cents)}
                          </option>
                        ))}
                      </select>
                    )}
                    {mehrere && (
                      <input
                        inputMode="numeric"
                        placeholder="Anzahl"
                        value={w.anzahl ?? ""}
                        onChange={(e) => {
                          const n = e.target.value.trim() === "" ? null : Number(e.target.value);
                          onChange(j, { ...w, anzahl: n != null && Number.isFinite(n) ? Math.max(0, Math.round(n)) : null });
                        }}
                        className={`${feld} min-h-7 !w-20 shrink-0 py-0.5 text-xs`}
                      />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mehrere && (
        <p className="mb-2 text-xs text-zinc-500">
          Zur Wahl: ohne Anzahlen rechnet der Rechner mit dem teuersten Gericht, mit Anzahlen mit dem Schnitt.
        </p>
      )}
      <select
        value=""
        onChange={(e) => e.target.value && onAdd(e.target.value)}
        className={`${feld} bg-white/90`}
      >
        <option value="">{gang.wahl.length ? "+ weiteres Gericht zur Wahl" : "+ Gericht wählen"}</option>
        {auswahl.map(([kat, liste]) => (
          <optgroup key={kat} label={kat}>
            {liste.map((d) => (
              <option key={d.id} value={d.id} disabled={gang.wahl.some((w) => w.id === d.id)}>
                {d.name} – {euro(d.varianten[0].cents)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

/* --------------------------- Nach Karte bestellen --------------------------- */

function KartenModus({ eventId, muCents, summeCents, karte }: Props & { karte: Karte }) {
  const [mengen, setMengen] = useState<Record<string, number>>({});
  const [suche, setSuche] = useState("");
  const [laeuft, starten] = useTransition();
  const [fertig, setFertig] = useState<string | null>(null);

  const gruppen = useMemo(() => {
    const q = suche.trim().toLowerCase();
    const liste = KARTE.filter(
      (d) => d.karte === karte && (!q || d.name.toLowerCase().includes(q) || d.kategorie.toLowerCase().includes(q)),
    );
    const m = new Map<string, typeof liste>();
    for (const d of liste) m.set(d.kategorie, [...(m.get(d.kategorie) ?? []), d]);
    return [...m.entries()];
  }, [karte, suche]);

  const posten = Object.entries(mengen)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => {
      const [id, v] = key.split("|");
      const d = gerichtVon(id);
      const cents = d?.varianten[Number(v)]?.cents ?? 0;
      return { id, v: Number(v), menge: n, d, cents };
    })
    .filter((p) => p.d);
  const summe = posten.reduce((a, p) => a + p.cents * p.menge, 0);
  const stueck = posten.reduce((a, p) => a + p.menge, 0);

  const setze = (key: string, n: number) => {
    setFertig(null);
    setMengen((m) => ({ ...m, [key]: Math.max(0, Math.min(5000, n)) }));
  };

  const uebernehmen = () => {
    if (!posten.length) return;
    const fd = new FormData();
    fd.set("eventId", eventId);
    fd.set("daten", JSON.stringify({ modus: "karte", posten: posten.map(({ id, v, menge }) => ({ id, v, menge })) }));
    starten(async () => {
      await karteUebernehmen(fd);
      setMengen({});
      setFertig(`${posten.length} Gericht${posten.length === 1 ? "" : "e"} übernommen.`);
    });
  };

  return (
    <div className="grid gap-4 @3xl:grid-cols-[1fr_17rem]">
      <div>
        <input
          value={suche}
          onChange={(e) => setSuche(e.target.value)}
          placeholder="Gericht suchen …"
          className={`${feld} mb-3`}
        />
        <div className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
          {gruppen.map(([kat, liste]) => (
            <div key={kat}>
              <p className="mb-1 text-xs font-medium uppercase tracking-[0.12em] text-emerald-800">{kat}</p>
              <ul className="divide-y divide-emerald-100 rounded-md border border-emerald-100 bg-white">
                {liste.flatMap((d) =>
                  d.varianten.map((v, k) => {
                    const key = `${d.id}|${k}`;
                    const n = mengen[key] ?? 0;
                    return (
                      <li key={key} className={`flex items-center gap-3 px-2.5 py-1.5 text-[13px] ${n ? "bg-emerald-50" : ""}`}>
                        <span className="flex-1">
                          {gerichtName(d, k)}
                          {d.veggie && <span className="ml-1 text-xs text-emerald-700">{d.veggie}</span>}
                        </span>
                        <span className="w-16 text-right tabular-nums text-zinc-500">{euro(v.cents)}</span>
                        <span className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => setze(key, n - 1)} className={`${knopfLeise} h-7 w-7 px-0`} aria-label="weniger">
                            −
                          </button>
                          <input
                            inputMode="numeric"
                            value={n || ""}
                            placeholder="0"
                            onChange={(e) => setze(key, Number(e.target.value) || 0)}
                            className={`${feld} min-h-7 !w-12 py-0.5 text-center`}
                          />
                          <button type="button" onClick={() => setze(key, n + 1)} className={`${knopfLeise} h-7 w-7 px-0`} aria-label="mehr">
                            +
                          </button>
                        </span>
                      </li>
                    );
                  }),
                )}
              </ul>
            </div>
          ))}
          {!gruppen.length && <p className="text-[13px] text-zinc-400">Nichts gefunden.</p>}
        </div>
      </div>
      <div className="rounded-lg border border-emerald-200 bg-white p-3 text-[13px]">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-emerald-800">Bestellung</p>
        {posten.length === 0 ? (
          <p className="text-zinc-400">Mit + Gerichte und Stückzahl wählen.</p>
        ) : (
          <>
            <ul className="mb-2 space-y-1">
              {posten.map((p) => (
                <li key={`${p.id}|${p.v}`} className="flex justify-between gap-2">
                  <span>
                    {p.menge}× {gerichtName(p.d!, p.v)}
                  </span>
                  <span className="tabular-nums text-zinc-500">{euro(p.cents * p.menge)}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between rounded-md bg-emerald-50 px-2 py-1.5 font-semibold text-emerald-900">
              <span>{stueck} Stück</span>
              <span className="tabular-nums">{euro(summe)}</span>
            </div>
            {muCents != null && <MuHinweis muCents={muCents} cents={summe + summeCents} schonDa={summeCents} />}
            <button type="button" disabled={laeuft} onClick={uebernehmen} className={`${knopf} mt-3 w-full`}>
              {laeuft ? "Moment …" : "In die Bestellung übernehmen"}
            </button>
            <p className="mt-2 text-xs text-zinc-400">Jedes Gericht wird eine eigene Position mit Kartenpreis (7 %).</p>
          </>
        )}
        {fertig && <p className="mt-2 text-xs font-medium text-emerald-700">{fertig}</p>}
      </div>
    </div>
  );
}
