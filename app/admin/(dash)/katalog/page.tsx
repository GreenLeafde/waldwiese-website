import { requireAdmin } from "@/lib/admin-auth";
import { POSITION_ARTEN, euro, listExtras } from "@/lib/crm";
import type { PositionArt } from "@/lib/crm-typen";
import { extraAktiv, extraSpeichern } from "@/app/actions/crm";
import { Feld, Mini, Seitenkopf, Senden } from "@/components/admin/crm/ui";
import { feld } from "@/components/admin/crm/stil";

export const metadata = { title: "Katalog" };

type Extra = Awaited<ReturnType<typeof listExtras>>[number];

const ART_PUNKT: Record<PositionArt, string> = {
  menue: "bg-[#34d399] shadow-[0_0_6px_#34d399]",
  getraenk: "bg-[#38bdf8] shadow-[0_0_6px_#38bdf8]",
  extra: "bg-[#e86bb4] shadow-[0_0_6px_#e86bb4]",
};

function Felder({ x }: { x?: Extra }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_7rem_8rem_6rem]">
      <Feld label="Bezeichnung">
        <input name="name" required maxLength={160} defaultValue={x?.name} className={feld} />
      </Feld>
      <Feld label="Art">
        <select name="art" defaultValue={x?.art ?? "extra"} className={feld}>
          {Object.entries(POSITION_ARTEN).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Feld>
      <Feld label="Einheit">
        <input name="einheit" maxLength={30} defaultValue={x?.einheit ?? ""} placeholder="Pers." className={feld} />
      </Feld>
      <Feld label="Preis € (brutto)">
        <input
          name="preis"
          inputMode="decimal"
          defaultValue={x?.preisCents != null ? (x.preisCents / 100).toFixed(2).replace(".", ",") : ""}
          placeholder="offen"
          className={feld}
        />
      </Feld>
      <Feld label="USt">
        <select name="ust" defaultValue={String(x?.ust ?? 19)} className={feld}>
          <option value="7">7 %</option>
          <option value="19">19 %</option>
        </select>
      </Feld>
    </div>
  );
}

function Zeile({ x }: { x: Extra }) {
  return (
    <details className="group border-b border-white/[0.05] last:border-0 open:bg-white/[0.02]">
      <summary className="flex h-11 cursor-pointer list-none items-center gap-3 px-4 text-[13px] transition-colors hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ART_PUNKT[x.art as PositionArt] ?? "bg-zinc-400"}`} />
        <span className={`min-w-0 flex-1 truncate font-medium ${x.aktiv ? "text-zinc-900" : "text-zinc-400 line-through"}`}>{x.name}</span>
        <span className="hidden w-32 truncate text-zinc-500 sm:block" title={x.einheit ?? undefined}>{x.einheit ?? ""}</span>
        <span className="hidden w-12 text-right text-[12px] text-zinc-400 sm:block">{x.ust} %</span>
        <span className={`w-24 text-right tabular-nums ${x.preisCents != null ? "text-zinc-900" : "text-zinc-400"}`}>
          {x.preisCents != null ? euro(x.preisCents) : "offen"}
        </span>
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 4 4 4-4 4" />
        </svg>
      </summary>
      <div className="px-4 pb-4 pt-2">
        <form action={extraSpeichern}>
          <input type="hidden" name="id" value={x.id} />
          <Felder x={x} />
          <div className="mt-3 flex items-center gap-4">
            <Senden>Speichern</Senden>
          </div>
        </form>
        <form action={extraAktiv} className="mt-2">
          <input type="hidden" name="id" value={x.id} />
          <input type="hidden" name="aktiv" value={x.aktiv ? "0" : "1"} />
          <Mini>{x.aktiv ? "Aus dem Angebot nehmen" : "Wieder anbieten"}</Mini>
        </form>
      </div>
    </details>
  );
}

export default async function KatalogPage() {
  await requireAdmin();
  const extras = await listExtras();
  const aktiv = extras.filter((x) => x.aktiv);
  const aus = extras.filter((x) => !x.aktiv);
  const gruppen = (Object.keys(POSITION_ARTEN) as PositionArt[])
    .map((art) => ({ art, liste: aktiv.filter((x) => x.art === art) }))
    .filter((g) => g.liste.length > 0);

  return (
    <div className="max-w-4xl">
      <Seitenkopf
        titel="Katalog"
        unter="Was ihr immer wieder anbietet. Einmal eintragen, dann in jeder Feier mit einem Klick hinzufügen. Zum Ändern auf eine Zeile klicken."
      />

      <details className="group/neu mb-6 rounded-xl border border-white/[0.07] bg-white/[0.02]">
        <summary className="flex h-11 cursor-pointer list-none items-center gap-2 px-4 text-[13px] font-medium text-zinc-700 hover:text-zinc-900 [&::-webkit-details-marker]:hidden">
          <span className="text-base leading-none transition-transform group-open/neu:rotate-45">+</span>
          Neuer Eintrag
        </summary>
        <form action={extraSpeichern} className="border-t border-white/[0.05] p-4">
          <Felder />
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Senden>Eintragen</Senden>
            <p className="text-xs text-zinc-400">Speisen 7 %, Getränke und sonstige Leistungen 19 %. Im Zweifel kurz mit der Steuerberatung abstimmen.</p>
          </div>
        </form>
      </details>

      {extras.length === 0 ? (
        <p className="py-8 text-[13px] text-zinc-500">
          Der Katalog ist noch leer. Trag oben ein, was ihr anbietet, zum Beispiel Sektempfang, Glühweinempfang oder ein Menü. Den Preis kannst du offen lassen.
        </p>
      ) : (
        <div className="space-y-6">
          {gruppen.map((g) => (
            <section key={g.art}>
              <h2 className="mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold text-zinc-900">
                <span className={`h-1.5 w-1.5 rounded-full ${ART_PUNKT[g.art]}`} />
                {POSITION_ARTEN[g.art]}
                <span className="font-normal text-zinc-400">{g.liste.length}</span>
              </h2>
              <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.015]">
                {g.liste.map((x) => (
                  <Zeile key={x.id} x={x} />
                ))}
              </div>
            </section>
          ))}
          {aus.length > 0 && (
            <details className="group/aus">
              <summary className="cursor-pointer list-none px-1 text-[13px] text-zinc-500 hover:text-zinc-900 [&::-webkit-details-marker]:hidden">
                <span className="mr-1 inline-block text-[10px] transition group-open/aus:rotate-90">▶</span>
                Nicht mehr im Angebot ({aus.length})
              </summary>
              <div className="mt-2 overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.015]">
                {aus.map((x) => (
                  <Zeile key={x.id} x={x} />
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
