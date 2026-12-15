import Link from "next/link";
import { requireViewer } from "@/lib/admin-auth";
import { ANLAESSE, datumLang, euro, heute, listFeiern } from "@/lib/crm";
import { Pipeline, type KartenStand } from "@/components/admin/crm/pipeline";
import { listStaende } from "@/lib/crm-stand";
import { Seitenkopf } from "@/components/admin/crm/ui";
import { StatusMarke } from "@/components/admin/crm/marke";
import { flaeche, knopfLeise } from "@/components/admin/crm/stil";

export const metadata = { title: "Feiern" };

export default async function FeiernPage({
  searchParams,
}: {
  searchParams: Promise<{ ansicht?: string }>;
}) {
  const sess = await requireViewer();
  const kueche = sess.rolle === "kueche";
  const { ansicht } = await searchParams;
  const alle = await listFeiern();
  const t = heute();
  // Die Kueche sieht nur, was fest ist und noch kommt.
  // Eigene Events haben ihre eigene Seite; die Kueche sieht sie hier mit.
  const feiern = kueche
    ? alle.filter((f) => ["bestaetigt", "anzahlung"].includes(f.status) && (!f.datum || f.datum >= t))
    : alle.filter((f) => f.anlass !== "eigenes_event");
  const liste = kueche || ansicht === "liste";
  const staende: Record<string, KartenStand> = {};
  if (!kueche) {
    const jetzt = Date.parse(`${t}T12:00:00Z`);
    for (const [id, st] of await listStaende())
      staende[id] = {
        wartetAuf: st.wartetAuf,
        naechsterSchritt: st.naechsterSchritt,
        tageSeitKontakt: st.letzterKontaktAt != null ? Math.max(0, Math.round((jetzt - st.letzterKontaktAt) / 86_400_000)) : null,
      };
  }

  return (
    <div>
      <Seitenkopf
        titel="Feiern"
        unter={
          kueche
            ? "Bestätigte Feiern, die noch kommen."
            : "Jede Anfrage von der ersten Mail bis zur Rechnung."
        }
        rechts={
          !kueche && (
            <>
              <Link href={liste ? "/admin/events" : "/admin/events?ansicht=liste"} className={knopfLeise}>
                {liste ? "Als Pipeline" : "Als Liste"}
              </Link>
            </>
          )
        }
      />

      {feiern.length === 0 ? (
        <p className={`${flaeche} px-6 py-12 text-center text-zinc-500`}>
          Noch keine Feier eingetragen.
          {!kueche && " Mit „Neue Feier“ legst du die erste Anfrage an."}
        </p>
      ) : liste ? (
        <div className={`overflow-x-auto ${flaeche}`}>
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="px-4 py-2.5 font-medium">Datum</th>
                <th className="px-4 py-2.5 font-medium">Feier</th>
                <th className="px-4 py-2.5 font-medium">Anlass</th>
                <th className="px-4 py-2.5 text-right font-medium">Pers.</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                {!kueche && <th className="px-4 py-2.5 text-right font-medium">Summe</th>}
              </tr>
            </thead>
            <tbody>
              {feiern.map((f) => (
                <tr key={f.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                  <td className="whitespace-nowrap px-4 py-3">{datumLang(f.datum)}</td>
                  <td className="px-4 py-3">
                    <Link href={`/admin/events/${f.id}`} className="font-medium hover:text-zinc-900 hover:underline">
                      {f.titel}
                    </Link>
                    {f.kontaktFirma && <span className="text-zinc-400"> · {f.kontaktFirma}</span>}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{ANLAESSE[f.anlass]}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{f.personen ?? "–"}</td>
                  <td className="px-4 py-3"><StatusMarke status={f.status} /></td>
                  {!kueche && (
                    <td className="px-4 py-3 text-right tabular-nums">
                      {f.summeCents ? euro(f.summeCents) : "–"}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <Pipeline feiern={feiern} darfAendern staende={staende} />
          {feiern.some((f) => f.status === "verloren") && (
            <p className="mt-2 text-[13px] text-zinc-500">
              {feiern.filter((f) => f.status === "verloren").length} verlorene Anfrage(n) stehen in der{" "}
              <Link href="/admin/events?ansicht=liste" className="underline">
                Liste
              </Link>
              .
            </p>
          )}
        </>
      )}
    </div>
  );
}
