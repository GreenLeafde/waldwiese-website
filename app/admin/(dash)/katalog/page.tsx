import { requireAdmin } from "@/lib/admin-auth";
import { POSITION_ARTEN, euro, listExtras } from "@/lib/crm";
import { extraAktiv, extraSpeichern } from "@/app/actions/crm";
import { Abschnitt, Feld, Mini, Seitenkopf, Senden } from "@/components/admin/crm/ui";
import { feld } from "@/components/admin/crm/stil";

export const metadata = { title: "Katalog" };

export default async function KatalogPage() {
  await requireAdmin();
  const extras = await listExtras();
  return (
    <div className="max-w-4xl">
      <Seitenkopf
        titel="Katalog"
        unter="Menüs, Getränkepauschalen und Extras, die ihr immer wieder anbietet. Einmal hier eintragen, dann in jeder Feier mit einem Klick hinzufügen."
      />
      {extras.length === 0 ? (
        <p className="border-t border-zinc-200 py-8 text-zinc-500">
          Der Katalog ist noch leer. Trag unten ein, was ihr anbietet, zum Beispiel Sektempfang, Glühweinempfang oder ein Menü. Den Preis kannst du offen lassen.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 border-t border-zinc-200 text-[13px]">
          {extras.map((x) => (
            <li key={x.id} className={`py-3 ${x.aktiv ? "" : "opacity-50"}`}>
              <form action={extraSpeichern} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={x.id} />
                <Feld label="Bezeichnung" className="min-w-48 flex-1">
                  <input name="name" required maxLength={160} defaultValue={x.name} className={feld} />
                </Feld>
                <Feld label="Art" className="w-32">
                  <select name="art" defaultValue={x.art} className={feld}>
                    {Object.entries(POSITION_ARTEN).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Feld>
                <Feld label="Einheit" className="w-28">
                  <input name="einheit" maxLength={30} defaultValue={x.einheit ?? ""} placeholder="Pers." className={feld} />
                </Feld>
                <Feld label="Preis € (brutto)" className="w-32">
                  <input
                    name="preis"
                    inputMode="decimal"
                    defaultValue={x.preisCents != null ? (x.preisCents / 100).toFixed(2).replace(".", ",") : ""}
                    placeholder="offen"
                    className={feld}
                  />
                </Feld>
                <Feld label="USt" className="w-24">
                  <select name="ust" defaultValue={String(x.ust)} className={feld}>
                    <option value="7">7 %</option>
                    <option value="19">19 %</option>
                  </select>
                </Feld>
                <Senden leise>Sichern</Senden>
              </form>
              <form action={extraAktiv} className="mt-1">
                <input type="hidden" name="id" value={x.id} />
                <input type="hidden" name="aktiv" value={x.aktiv ? "0" : "1"} />
                <Mini>{x.aktiv ? "Aus dem Angebot nehmen" : "Wieder anbieten"}</Mini>
                {x.preisCents != null && (
                  <span className="ml-3 text-xs text-zinc-400">
                    {euro(x.preisCents)}
                    {x.einheit ? ` je ${x.einheit}` : ""}
                  </span>
                )}
              </form>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6">
        <Abschnitt titel="Neuer Eintrag">
          <form action={extraSpeichern} className="flex flex-wrap items-end gap-3">
            <Feld label="Bezeichnung" className="min-w-48 flex-1">
              <input name="name" required maxLength={160} className={feld} />
            </Feld>
            <Feld label="Art" className="w-32">
              <select name="art" defaultValue="extra" className={feld}>
                {Object.entries(POSITION_ARTEN).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Feld>
            <Feld label="Einheit" className="w-28">
              <input name="einheit" maxLength={30} placeholder="Pers." className={feld} />
            </Feld>
            <Feld label="Preis € (brutto)" className="w-32">
              <input name="preis" inputMode="decimal" placeholder="offen" className={feld} />
            </Feld>
            <Feld label="USt" className="w-24">
              <select name="ust" defaultValue="19" className={feld}>
                <option value="7">7 %</option>
                <option value="19">19 %</option>
              </select>
            </Feld>
            <Senden>Eintragen</Senden>
          </form>
          <p className="mt-2 text-xs text-zinc-400">
            Speisen 7 %, Getränke und sonstige Leistungen 19 % – im Zweifel kurz mit der Steuerberatung abstimmen.
          </p>
        </Abschnitt>
      </div>
    </div>
  );
}
