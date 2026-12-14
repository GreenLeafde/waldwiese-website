import { requireInhaber } from "@/lib/admin-auth";
import { ROLLEN } from "@/lib/crm";
import { listUsers } from "@/lib/crm-users";
import { zugangAendern, zugangAnlegen } from "@/app/actions/crm";
import { Abschnitt, Feld, Mini, Seitenkopf, Senden, SpeicherForm } from "@/components/admin/crm/ui";
import { feld, knopf } from "@/components/admin/crm/stil";

export const metadata = { title: "Zugänge" };

export default async function ZugaengePage({ searchParams }: { searchParams: Promise<{ import?: string }> }) {
  const { import: importMeldung } = await searchParams;
  const sess = await requireInhaber();
  const users = await listUsers();
  return (
    <div className="max-w-3xl">
      <Seitenkopf
        titel="Zugänge"
        unter="Jede Person meldet sich mit ihrer E-Mail und einem eigenen Passwort an. So steht im Verlauf, wer was geändert hat."
      />
      {sess.uid === null && (
        <p className="mb-6 border-l-2 border-tonwarm pl-4 text-[13px] text-zinc-600">
          Du bist gerade mit dem gemeinsamen Team-Passwort angemeldet. Leg hier deinen eigenen Zugang an und melde dich danach mit deiner E-Mail an.
        </p>
      )}

      {users.length > 0 && (
        <ul className="divide-y divide-zinc-100 border-t border-zinc-200 text-[13px]">
          {users.map((u) => {
            const ich = u.id === sess.uid;
            return (
              <li key={u.id} className={`py-4 ${u.aktiv ? "" : "opacity-55"}`}>
                <p>
                  <span className="font-medium">{u.name}</span>
                  <span className="text-zinc-500"> · {u.email}</span>
                  {ich && <span className="text-zinc-400"> · das bist du</span>}
                  {!u.aktiv && <span className="text-tonwarm-dark"> · gesperrt</span>}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-3">
                  {!ich && (
                    <form action={zugangAendern} className="flex items-end gap-2">
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="aktion" value="rolle" />
                      <Feld label="Rolle" className="w-64">
                        <select name="wert" defaultValue={u.rolle} className={feld}>
                          {Object.entries(ROLLEN).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </Feld>
                      <Senden leise>Ändern</Senden>
                    </form>
                  )}
                  <form action={zugangAendern} className="flex items-end gap-2">
                    <input type="hidden" name="id" value={u.id} />
                    <input type="hidden" name="aktion" value="passwort" />
                    <Feld label="Neues Passwort (mind. 10 Zeichen)" className="w-56">
                      <input type="password" name="passwort" minLength={10} required autoComplete="new-password" className={feld} />
                    </Feld>
                    <Senden leise>Setzen</Senden>
                  </form>
                  {!ich && (
                    <form action={zugangAendern}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="aktion" value="aktiv" />
                      <input type="hidden" name="wert" value={u.aktiv ? "0" : "1"} />
                      <Mini>{u.aktiv ? "Zugang sperren" : "Wieder freigeben"}</Mini>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-6">
        <Abschnitt titel="Neuer Zugang">
          <SpeicherForm action={zugangAnlegen} knopfText="Zugang anlegen">
            <div className="grid grid-cols-2 gap-4">
              <Feld label="Name">
                <input name="name" required maxLength={80} className={feld} />
              </Feld>
              <Feld label="E-Mail">
                <input type="email" name="email" required maxLength={200} autoComplete="off" className={feld} />
              </Feld>
              <Feld label="Rolle">
                <select name="rolle" defaultValue="team" className={feld}>
                  {Object.entries(ROLLEN).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Feld>
              <Feld label="Passwort (mind. 10 Zeichen)">
                <input type="password" name="passwort" required minLength={10} autoComplete="new-password" className={feld} />
              </Feld>
            </div>
          </SpeicherForm>
        </Abschnitt>
        <Abschnitt titel="Daten importieren">
          <p className="mb-3 text-[13px] text-zinc-600">
            Für eine CRM-Export-Datei (.json.gz). Schon vorhandene Einträge bleiben unverändert, Zugänge werden nicht übernommen.
          </p>
          {importMeldung && <p className="mb-3 border-l-2 border-emerald-500 pl-3 text-[13px] text-zinc-700">{importMeldung}</p>}
          <form action="/admin/zugaenge/import" method="post" encType="multipart/form-data" className="flex flex-wrap items-center gap-3">
            <input type="file" name="datei" accept=".gz,.json,application/gzip,application/json" required className="text-[13px]" />
            <button type="submit" className={knopf}>Importieren</button>
          </form>
        </Abschnitt>
      </div>
    </div>
  );
}
