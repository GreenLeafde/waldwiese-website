import type { Kontakt } from "@/lib/crm-typen";
import { Feld } from "@/components/admin/crm/ui";
import { feld } from "@/components/admin/crm/stil";

export function KontaktFelder({ k }: { k?: Kontakt }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Feld label="Name">
        <input name="name" required maxLength={120} defaultValue={k?.name ?? ""} className={feld} />
      </Feld>
      <Feld label="Firma">
        <input name="firma" maxLength={160} defaultValue={k?.firma ?? ""} className={feld} />
      </Feld>
      <Feld label="E-Mail">
        <input type="email" name="email" maxLength={200} defaultValue={k?.email ?? ""} className={feld} />
      </Feld>
      <Feld label="Telefon">
        <input name="telefon" maxLength={60} defaultValue={k?.telefon ?? ""} className={feld} />
      </Feld>
      <Feld label="Anschrift (für Angebot und Rechnung)" className="col-span-2">
        <textarea name="adresse" rows={2} maxLength={400} defaultValue={k?.adresse ?? ""} placeholder={"Straße Nr.\nPLZ Ort"} className={feld} />
      </Feld>
      <Feld label="Notiz" className="col-span-2">
        <textarea name="notiz" rows={3} maxLength={4000} defaultValue={k?.notiz ?? ""} className={feld} />
      </Feld>
    </div>
  );
}
