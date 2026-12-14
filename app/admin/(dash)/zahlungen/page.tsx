import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listZahlungen } from "@/lib/crm-zahlungen";
import { ZahlungKarte } from "@/components/admin/crm/zahlung-karte";
import { NachladenKnopf } from "@/components/admin/crm/zahlung-ui";
import { stichtage } from "@/components/admin/crm/tickets-meta";

export const maxDuration = 300;
export const metadata = { title: "Zahlungen" };

const euro = (c: number) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

export default async function ZahlungenPage({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  await requireAdmin();
  const { ansicht = "offen" } = await searchParams;
  const { heute } = stichtage();
  const alle = await listZahlungen();
  const offen = alle.filter((z) => z.status === "offen");
  const ueber = offen.filter((z) => z.faellig && z.faellig < heute);
  const woche = new Date(Date.parse(`${heute}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const dieseWoche = offen.filter((z) => z.faellig && z.faellig >= heute && z.faellig <= woche);
  const summe = (l: typeof offen) => l.reduce((s, z) => s + (z.betragCents ?? 0), 0);
  const liste = ansicht === "erledigt" ? alle.filter((z) => z.status !== "offen") : offen;

  return (
    <div className="max-w-4xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">Zahlungen</h1>
          <p className="mt-0.5 text-[13px] text-zinc-500">
            Rechnungen aus dem Postfach. Die KI liest die PDF aus – vor dem Überweisen kurz mit der PDF vergleichen.
          </p>
        </div>
        <NachladenKnopf />
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          ["Offen", offen.length, summe(offen), "text-zinc-900"],
          ["Überfällig", ueber.length, summe(ueber), ueber.length ? "text-rose-700" : "text-zinc-900"],
          ["Fällig in 7 Tagen", dieseWoche.length, summe(dieseWoche), dieseWoche.length ? "text-amber-700" : "text-zinc-900"],
        ].map(([l, n, s, farbe]) => (
          <div key={l as string} className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
            <p className="text-[12px] text-zinc-500">{l}</p>
            <p className={`mt-0.5 text-xl font-semibold tabular-nums ${farbe}`}>{euro(s as number)}</p>
            <p className="text-[12px] text-zinc-400">{n as number} Rechnung(en)</p>
          </div>
        ))}
      </div>

      <nav className="mb-3 flex gap-1 border-b border-zinc-200">
        {[
          ["offen", `Zu bezahlen (${offen.length})`],
          ["erledigt", "Erledigt"],
        ].map(([k, l]) => (
          <Link
            key={k}
            href={k === "offen" ? "/admin/zahlungen" : `/admin/zahlungen?ansicht=${k}`}
            className={`-mb-px border-b-2 px-2.5 pb-2 pt-1 text-[13px] ${ansicht === k ? "border-zinc-900 font-semibold text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}
          >
            {l}
          </Link>
        ))}
      </nav>

      {liste.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 px-4 py-12 text-center text-[13px] text-zinc-500">
          {ansicht === "erledigt" ? "Noch nichts erledigt." : "Keine offenen Rechnungen. Neue PDF-Rechnungen aus dem Postfach erscheinen hier automatisch."}
        </p>
      ) : (
        <div className="space-y-3">
          {liste.map((z) => (
            <ZahlungKarte key={z.id} z={z} heute={heute} mitTicket />
          ))}
        </div>
      )}
    </div>
  );
}
