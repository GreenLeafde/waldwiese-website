import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listKontakte } from "@/lib/crm";
import { listUsers } from "@/lib/crm-users";
import { feierAnlegen } from "@/app/actions/crm";
import { FeierFelder } from "@/components/admin/crm/feier-felder";
import { Seitenkopf, SpeicherForm } from "@/components/admin/crm/ui";

export const metadata = { title: "Neue Feier" };

export default async function NeueFeierPage() {
  await requireAdmin();
  const [kontakte, users] = await Promise.all([listKontakte(), listUsers()]);
  return (
    <div className="max-w-4xl">
      <p className="mb-3 text-[13px]">
        <Link href="/admin/events" className="text-zinc-500 hover:text-zinc-900 hover:underline">
          ← Feiern
        </Link>
      </p>
      <Seitenkopf
        titel="Neue Feier"
        unter="Trag ein, was du schon weißt. Alles andere lässt sich später ergänzen."
      />
      <SpeicherForm action={feierAnlegen} knopfText="Feier anlegen">
        <FeierFelder
          kontakte={kontakte}
          team={users.filter((u) => u.aktiv).map((u) => u.name)}
          mitNeuemKontakt
        />
      </SpeicherForm>
    </div>
  );
}
