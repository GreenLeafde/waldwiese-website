import { ANLAESSE, type Feier, type Kontakt } from "@/lib/crm-typen";
import { Feld } from "./ui";
import { feld } from "./stil";
import { SCHICHTEN } from "@/lib/konditionen";

/** Die Eckdaten einer Feier — fuer "Neu" und fuer die Akte dasselbe Formular. */
export function FeierFelder({
  feier,
  kontakte,
  team,
  mitNeuemKontakt = false,
}: {
  feier?: Feier;
  kontakte: Kontakt[];
  team: string[];
  mitNeuemKontakt?: boolean;
}) {
  const f = feier;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
      <Feld label="Titel" className="col-span-2 sm:col-span-4">
        <input
          name="titel"
          required
          maxLength={160}
          defaultValue={f?.titel ?? ""}
          placeholder="z. B. Weihnachtsfeier Firma Muster"
          className={feld}
        />
      </Feld>
      <Feld label="Anlass" className="col-span-2">
        <select name="anlass" defaultValue={f?.anlass ?? "sonstiges"} className={feld}>
          {Object.entries(ANLAESSE).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Feld>

      <Feld label="Datum" className="col-span-2">
        <input type="date" name="datum" defaultValue={f?.datum ?? ""} className={feld} />
      </Feld>
      <Feld label="Einlass">
        <input type="time" name="zeitEinlass" defaultValue={f?.zeitEinlass ?? ""} className={feld} />
      </Feld>
      <Feld label="Beginn">
        <input type="time" name="zeitBeginn" defaultValue={f?.zeitBeginn ?? ""} className={feld} />
      </Feld>
      <Feld label="Essen ab">
        <input type="time" name="zeitEssen" defaultValue={f?.zeitEssen ?? ""} className={feld} />
      </Feld>
      <Feld label="Ende">
        <input type="time" name="zeitEnde" defaultValue={f?.zeitEnde ?? ""} className={feld} />
      </Feld>

      <Feld label="Personen">
        <input type="number" min={0} name="personen" defaultValue={f?.personen ?? ""} className={feld} />
      </Feld>
      <Feld label="davon Kinder">
        <input type="number" min={0} name="kinder" defaultValue={f?.kinder ?? ""} className={feld} />
      </Feld>
      <Feld label="Schicht (Mindestumsatz)" className="col-span-2">
        <select name="schicht" defaultValue={f?.schicht ?? ""} className={feld}>
          <option value="">– keine (Altvertrag / Tisch) –</option>
          {Object.entries(SCHICHTEN).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </Feld>
      <Feld label="Raum / Tische" className="col-span-2">
        <input name="raum" maxLength={120} defaultValue={f?.raum ?? ""} className={feld} />
      </Feld>
      <Feld label="Personenzahl final bis" className="col-span-2 sm:col-span-2">
        <input type="date" name="fristPersonen" defaultValue={f?.fristPersonen ?? ""} className={feld} />
      </Feld>

      <Feld label="Kontakt" className="col-span-2 sm:col-span-3">
        <select name="kontaktId" defaultValue={f?.kontaktId ?? ""} className={feld}>
          <option value="">{mitNeuemKontakt ? "– neu anlegen (unten) –" : "– kein Kontakt –"}</option>
          {kontakte.map((k) => (
            <option key={k.id} value={k.id}>
              {k.firma ? `${k.firma} – ${k.name}` : k.name}
            </option>
          ))}
        </select>
      </Feld>
      <Feld label="Zuständig" className="sm:col-span-2">
        <input name="zustaendig" list="crm-team" maxLength={80} defaultValue={f?.zustaendig ?? ""} className={feld} />
        <datalist id="crm-team">
          {team.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Feld>
      <Feld label="Anfrage kam über">
        <input
          name="quelle"
          list="crm-quellen"
          maxLength={80}
          defaultValue={f?.quelle ?? ""}
          className={feld}
        />
        <datalist id="crm-quellen">
          {["E-Mail", "Telefon", "Website-Formular", "Persönlich", "Instagram", "Empfehlung"].map((q) => (
            <option key={q} value={q} />
          ))}
        </datalist>
      </Feld>

      {mitNeuemKontakt && (
        <fieldset className="col-span-2 grid grid-cols-2 gap-4 rounded-md bg-zinc-50 p-4 sm:col-span-6 sm:grid-cols-4">
          <legend className="sr-only">Neuer Kontakt</legend>
          <p className="col-span-2 -mb-1 text-xs text-zinc-500 sm:col-span-4">
            Neuer Kontakt – nur ausfüllen, wenn oben keiner gewählt ist.
          </p>
          <Feld label="Name">
            <input name="kontaktName" maxLength={120} className={feld} />
          </Feld>
          <Feld label="Firma">
            <input name="kontaktFirma" maxLength={160} className={feld} />
          </Feld>
          <Feld label="E-Mail">
            <input type="email" name="kontaktEmail" maxLength={200} className={feld} />
          </Feld>
          <Feld label="Telefon">
            <input name="kontaktTelefon" maxLength={60} className={feld} />
          </Feld>
        </fieldset>
      )}

      <Feld label="Allergien & Unverträglichkeiten" className="col-span-2 sm:col-span-3">
        <textarea name="allergien" rows={3} maxLength={2000} defaultValue={f?.allergien ?? ""} className={feld} />
      </Feld>
      <Feld label="Hinweise für die Küche" className="col-span-2 sm:col-span-3">
        <textarea name="menueNotiz" rows={3} maxLength={4000} defaultValue={f?.menueNotiz ?? ""} className={feld} />
      </Feld>
      <Feld label="Interne Notiz (Wünsche, Absprachen)" className="col-span-2 sm:col-span-6">
        <textarea name="notiz" rows={4} maxLength={6000} defaultValue={f?.notiz ?? ""} className={feld} />
      </Feld>
    </div>
  );
}
