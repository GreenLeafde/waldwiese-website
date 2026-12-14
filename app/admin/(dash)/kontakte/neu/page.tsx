import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { kontaktSpeichern } from "@/app/actions/crm";
import { Seitenkopf, SpeicherForm } from "@/components/admin/crm/ui";
import { KontaktFelder } from "../felder";

export const metadata = { title: "Neuer Kontakt" };

export default async function NeuerKontaktPage() {
  await requireAdmin();
  return (
    <div className="max-w-2xl">
      <p className="mb-3 text-[13px]">
        <Link href="/admin/kontakte" className="text-zinc-500 hover:text-zinc-900 hover:underline">
          ← Kontakte
        </Link>
      </p>
      <Seitenkopf titel="Neuer Kontakt" />
      <SpeicherForm action={kontaktSpeichern} knopfText="Kontakt anlegen">
        <KontaktFelder />
      </SpeicherForm>
    </div>
  );
}
