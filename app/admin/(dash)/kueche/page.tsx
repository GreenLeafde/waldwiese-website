import Link from "next/link";
import { requireViewer } from "@/lib/admin-auth";
import {
  datumKurz,
  feiernZwischen,
  heute,
  listAblauf,
  listPositionen,
  plusTage,
} from "@/lib/crm";
import { Laufzettel } from "@/components/admin/crm/dokumente";
import { Drucken } from "@/components/admin/crm/drucken";
import { Seitenkopf } from "@/components/admin/crm/ui";
import { knopfLeise } from "@/components/admin/crm/stil";

export const metadata = { title: "Küchenplan" };

export default async function KuechePage({
  searchParams,
}: {
  searchParams: Promise<{ ab?: string }>;
}) {
  await requireViewer();
  const { ab } = await searchParams;
  const t = heute();
  const basis = ab && /^\d{4}-\d{2}-\d{2}$/.test(ab) ? ab : t;
  // Auf den Montag der Woche zurueck.
  const montag = plusTage(basis, -((new Date(`${basis}T12:00:00Z`).getUTCDay() + 6) % 7));
  const sonntag = plusTage(montag, 6);

  const feiern = (await feiernZwischen(montag, sonntag)).filter((f) =>
    ["bestaetigt", "anzahlung", "durchgefuehrt"].includes(f.status),
  );
  const details = await Promise.all(
    feiern.map(async (f) => ({
      feier: f,
      ablauf: await listAblauf(f.id),
      positionen: await listPositionen(f.id),
    })),
  );

  return (
    <div>
      <Seitenkopf
        titel="Küchenplan"
        unter={`Woche ${datumKurz(montag)} bis ${datumKurz(sonntag)} · nur bestätigte Feiern`}
        rechts={
          <>
            <Link href={`/admin/kueche?ab=${plusTage(montag, -7)}`} className={knopfLeise}>
              ← Woche davor
            </Link>
            <Link href="/admin/kueche" className={knopfLeise}>
              Diese Woche
            </Link>
            <Link href={`/admin/kueche?ab=${plusTage(montag, 7)}`} className={knopfLeise}>
              Woche danach →
            </Link>
            <Drucken />
          </>
        }
      />
      {details.length === 0 ? (
        <p className="border-t border-zinc-200 py-10 text-zinc-500">
          In dieser Woche steht keine bestätigte Feier an.
        </p>
      ) : (
        <div className="space-y-8 print:space-y-0">
          {details.map((d) => (
            <div key={d.feier.id} className="print:break-after-page">
              <Laufzettel feier={d.feier} ablauf={d.ablauf} positionen={d.positionen} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
