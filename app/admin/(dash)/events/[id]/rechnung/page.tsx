import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { getFeier, getKontakt, listPositionen } from "@/lib/crm";
import { Beleg, DokumentLeiste } from "@/components/admin/crm/dokumente";

export const metadata = { title: "Rechnung" };

export default async function RechnungPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin();
  const feier = await getFeier(id);
  if (!feier) notFound();
  const [positionen, kontakt] = await Promise.all([
    listPositionen(id),
    feier.kontaktId ? getKontakt(feier.kontaktId) : null,
  ]);
  return (
    <div>
      <DokumentLeiste
        zurueck={`/admin/events/${id}`}
        text="Entsteht aus der Akte. Zum Ändern die Feier bearbeiten."
      />
      <Beleg art="rechnung" feier={feier} kontakt={kontakt} positionen={positionen} />
    </div>
  );
}
