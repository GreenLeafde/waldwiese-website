import { requireAdmin } from "@/lib/admin-auth";
import { EINLADUNG_STATUS, aktivSeit, listEinladungen, type Einladung } from "@/lib/bewertung";
import { bewertungJetzt, bewertungSchalten, bewertungUeberspringen, bewertungWiederPlanen } from "@/app/actions/bewertung";
import { Mini, Seitenkopf, Senden } from "@/components/admin/crm/ui";

export const metadata = { title: "Bewertungen" };

const zeit = (ms: number) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

const PUNKT: Record<string, string> = {
  geplant: "bg-[#38bdf8]",
  gesendet: "bg-[#34d399]",
  uebersprungen: "bg-zinc-400",
  fehler: "bg-[#f87171]",
};

function Zeile({ e }: { e: Einladung }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.05] px-4 py-2.5 text-[13px] last:border-0">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PUNKT[e.status]}`} />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-zinc-900">{e.name}</span>
        <span className="ml-2 text-zinc-500">{e.email}</span>
      </span>
      <span className="w-40 whitespace-nowrap text-zinc-500">Besuch {zeit(e.besuch)}</span>
      <span className="w-56 truncate text-zinc-500" title={e.grund ?? undefined}>
        {e.status === "geplant" && `Mail ${zeit(e.sendenAb)}`}
        {e.status === "gesendet" && e.gesendetAm && `Gesendet ${zeit(e.gesendetAm)}`}
        {(e.status === "uebersprungen" || e.status === "fehler") && `${EINLADUNG_STATUS[e.status]}: ${e.grund ?? ""}`}
      </span>
      <span className="w-28 text-right">
        {e.status === "geplant" && (
          <form action={bewertungUeberspringen}>
            <input type="hidden" name="id" value={e.anfrageId} />
            <Mini title="Zum Beispiel bei Storno oder wenn der Gast nicht da war">Nicht senden</Mini>
          </form>
        )}
        {e.status === "uebersprungen" && Date.now() - e.besuch < 3 * 86_400_000 && (
          <form action={bewertungWiederPlanen}>
            <input type="hidden" name="id" value={e.anfrageId} />
            <Mini>Doch senden</Mini>
          </form>
        )}
      </span>
    </div>
  );
}

export default async function BewertungenPage() {
  await requireAdmin();
  const [seit, liste] = await Promise.all([aktivSeit(), listEinladungen()]);
  const geplant = liste.filter((e) => e.status === "geplant").sort((a, b) => a.sendenAb - b.sendenAb);
  const rest = liste.filter((e) => e.status !== "geplant");
  const gesendet30 = liste.filter((e) => e.status === "gesendet" && (e.gesendetAm ?? 0) > Date.now() - 30 * 86_400_000).length;

  return (
    <div className="max-w-4xl">
      <Seitenkopf
        titel="Bewertungen"
        unter="Gäste mit Online-Reservierung bekommen ein paar Stunden nach dem Besuch eine kurze Danke-Mail mit dem Link zur Google-Bewertung. Höchstens einmal in 180 Tagen, mit Abmeldelink."
        rechts={
          <form action={bewertungJetzt}>
            <Mini>Jetzt abgleichen</Mini>
          </form>
        }
      />

      <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
        <div className="text-[13px]">
          <p className="font-semibold text-zinc-900">
            {seit ? `Versand ist an (seit ${zeit(seit)})` : "Versand ist aus"}
          </p>
          <p className="mt-0.5 text-zinc-500">
            {seit
              ? `${geplant.length} geplant · ${gesendet30} in den letzten 30 Tagen gesendet. Lightspeed meldet keine Stornos: Bei Absagen unten „Nicht senden“ klicken.`
              : "Beim Einschalten werden nur Reservierungen ab jetzt eingeladen, ältere nicht. Vorher in Lightspeed den Hinweis an die Gäste setzen."}
          </p>
        </div>
        <form action={bewertungSchalten}>
          <input type="hidden" name="an" value={seit ? "0" : "1"} />
          <Senden>{seit ? "Ausschalten" : "Einschalten"}</Senden>
        </form>
      </section>

      <p className="mb-6 text-[13px] text-zinc-500">
        Kurzlink für Karten, QR-Codes und Instagram: <span className="font-medium text-zinc-900">restaurant-waldwiese.de/bewerten</span>
      </p>

      {geplant.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 px-1 text-[13px] font-semibold text-zinc-900">Geplant <span className="font-normal text-zinc-400">{geplant.length}</span></h2>
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.015]">
            {geplant.map((e) => <Zeile key={e.anfrageId} e={e} />)}
          </div>
        </section>
      )}

      {rest.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold text-zinc-900">Verlauf</h2>
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.015]">
            {rest.map((e) => <Zeile key={e.anfrageId} e={e} />)}
          </div>
        </section>
      )}

      {liste.length === 0 && <p className="py-8 text-[13px] text-zinc-500">Noch keine Einladungen.</p>}
    </div>
  );
}
