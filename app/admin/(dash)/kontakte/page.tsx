import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listKontakte } from "@/lib/crm";
import { Seitenkopf } from "@/components/admin/crm/ui";
import { feld, knopf, knopfLeise } from "@/components/admin/crm/stil";

export const metadata = { title: "Kontakte" };

export default async function KontaktePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireAdmin();
  const { q = "" } = await searchParams;
  const kontakte = await listKontakte(q);
  return (
    <div>
      <Seitenkopf
        titel="Kontakte"
        unter="Personen und Firmen, die bei uns feiern oder angefragt haben."
        rechts={
          <Link href="/admin/kontakte/neu" className={knopf}>
            Neuer Kontakt
          </Link>
        }
      />
      <form className="mb-5 flex max-w-md gap-2">
        <input name="q" defaultValue={q} placeholder="Name, Firma oder E-Mail" className={feld} />
        <button type="submit" className={knopfLeise}>
          Suchen
        </button>
      </form>
      {kontakte.length === 0 ? (
        <p className="border-t border-zinc-200 py-10 text-zinc-500">
          {q ? "Kein Kontakt gefunden." : "Noch keine Kontakte. Sie entstehen auch automatisch, wenn du eine Feier anlegst."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Firma</th>
                <th className="py-2 pr-4 font-medium">E-Mail</th>
                <th className="py-2 pr-4 font-medium">Telefon</th>
                <th className="py-2 text-right font-medium">Feiern</th>
              </tr>
            </thead>
            <tbody>
              {kontakte.map((k) => (
                <tr key={k.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                  <td className="py-2.5 pr-4">
                    <Link href={`/admin/kontakte/${k.id}`} className="font-medium hover:text-zinc-900 hover:underline">
                      {k.name}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-4 text-zinc-600">{k.firma ?? "–"}</td>
                  <td className="py-2.5 pr-4 text-zinc-600">{k.email ?? "–"}</td>
                  <td className="py-2.5 pr-4 text-zinc-600">{k.telefon ?? "–"}</td>
                  <td className="py-2.5 text-right tabular-nums">{k.events}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
