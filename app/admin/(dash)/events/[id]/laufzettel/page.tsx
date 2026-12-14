import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/admin-auth";
import { getFeier, listAblauf, listPositionen } from "@/lib/crm";
import { DokumentLeiste, Laufzettel } from "@/components/admin/crm/dokumente";

export const metadata = { title: "Küchen-Laufzettel" };

export default async function LaufzettelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sess = await requireViewer();
  const feier = await getFeier(id);
  if (!feier) notFound();
  const [ablauf, positionen] = await Promise.all([listAblauf(id), listPositionen(id)]);
  return (
    <div>
      <DokumentLeiste zurueck={sess.rolle === "kueche" ? "/admin/events" : `/admin/events/${id}`} />
      <Laufzettel feier={feier} ablauf={ablauf} positionen={positionen} />
    </div>
  );
}
