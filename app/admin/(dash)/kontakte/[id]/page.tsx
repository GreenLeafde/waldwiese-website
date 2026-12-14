import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { datumLang, euro, feiernVonKontakt, getKontakt, statusLabel } from "@/lib/crm";
import { kontaktSpeichern } from "@/app/actions/crm";
import { Abschnitt, Seitenkopf, SpeicherForm } from "@/components/admin/crm/ui";
import { KontaktFelder } from "../felder";

export const metadata = { title: "Kontakt" };

export default async function KontaktPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin();
  const k = await getKontakt(id);
  if (!k) notFound();
  const feiern = await feiernVonKontakt(id);
  return (
    <div className="max-w-2xl">
      <p className="mb-3 text-[13px]">
        <Link href="/admin/kontakte" className="text-zinc-500 hover:text-zinc-900 hover:underline">
          ← Kontakte
        </Link>
      </p>
      <Seitenkopf titel={k.name} unter={k.firma ?? undefined} />
      <SpeicherForm action={kontaktSpeichern}>
        <input type="hidden" name="id" value={id} />
        <KontaktFelder k={k} />
      </SpeicherForm>
      <div className="mt-8">
        <Abschnitt titel="Feiern">
          {feiern.length === 0 ? (
            <p className="text-[13px] text-zinc-500">Noch keine Feier mit diesem Kontakt.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 text-[13px]">
              {feiern.map((f) => (
                <li key={f.id} className="flex items-baseline gap-4 py-2">
                  <span className="w-32 shrink-0">{datumLang(f.datum)}</span>
                  <Link href={`/admin/events/${f.id}`} className="flex-1 font-medium hover:text-zinc-900 hover:underline">
                    {f.titel}
                  </Link>
                  <span className="text-zinc-500">{statusLabel(f.status)}</span>
                  <span className="w-24 text-right tabular-nums">{f.summeCents ? euro(f.summeCents) : "–"}</span>
                </li>
              ))}
            </ul>
          )}
        </Abschnitt>
      </div>
    </div>
  );
}
