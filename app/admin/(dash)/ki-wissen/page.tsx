import { requireAdmin } from "@/lib/admin-auth";
import { getWissen } from "@/lib/crm-wissen";
import { Seitenkopf } from "@/components/admin/crm/ui";
import { WissenBearbeiten, WissenLernen } from "@/components/admin/crm/ki-wissen-ui";

export const metadata = { title: "KI-Wissen" };
export const maxDuration = 300;

const wann = (at: number) =>
  new Date(at).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

export default async function KiWissenPage() {
  await requireAdmin();
  const w = await getWissen();
  return (
    <div className="max-w-4xl">
      <Seitenkopf
        titel="KI-Wissen"
        unter="So bieten wir Feiern an und so antworten wir. Die KI liest dafür unsere gesendeten Mails und nutzt den Leitfaden für jeden Antwortentwurf und im Assistenten. Zusätzlich bekommt sie zu jeder Mail die drei ähnlichsten früheren Antworten."
      />
      <div className="mb-6 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
        <WissenLernen schonDa={!!w} />
        <p className="mt-3 text-xs text-zinc-500">
          Lädt die gesendeten Mails der letzten zwei Jahre aus dem Postfach und schreibt den Leitfaden neu. Dauert ein bis zwei Minuten. Eigene Änderungen unten werden dabei überschrieben.
        </p>
      </div>
      {w ? (
        <>
          <p className="mb-2 px-1 text-xs text-zinc-500">
            Gelernt am {wann(w.erstelltAt)} aus {w.quellen} Mails
            {w.bearbeitetVon && w.bearbeitetAt ? ` · zuletzt geändert von ${w.bearbeitetVon} am ${wann(w.bearbeitetAt)}` : ""}. Bitte prüfen: Was hier falsch steht (z. B. alte Preise), schreibt die KI sonst weiter.
          </p>
          <WissenBearbeiten text={w.text} />
        </>
      ) : (
        <p className="px-1 text-[13px] text-zinc-500">Noch nichts gelernt. Klick oben auf „Aus gesendeten Mails lernen“.</p>
      )}
    </div>
  );
}
