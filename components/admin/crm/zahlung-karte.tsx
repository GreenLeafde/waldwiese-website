import Link from "next/link";
import QRCode from "qrcode";
import { girocodeText, warnungen, type Zahlung } from "@/lib/crm-zahlungen";
import { rechnungNeuAuslesen, zahlungStatus } from "@/app/actions/crm";
import { Kopier, ZahlungKorrektur } from "./zahlung-ui";

const euro = (c: number | null) =>
  c == null ? "Betrag offen" : (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const datum = (iso: string | null) => (iso ? iso.split("-").reverse().join(".") : null);
const ibanSchoen = (i: string | null) => (i ? i.replace(/(.{4})/g, "$1 ").trim() : null);

const ART_TEXT = {
  ueberweisung: "Überweisung",
  lastschrift: "Lastschrift – wird eingezogen",
  bereits_bezahlt: "laut Beleg bereits bezahlt",
  keine: "keine Zahlung nötig",
} as const;

function StatusForm({ id, status, art, label, primaer = false }: { id: string; status: string; art?: string; label: string; primaer?: boolean }) {
  return (
    <form action={zahlungStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      {art && <input type="hidden" name="art" value={art} />}
      <button
        type="submit"
        className={
          primaer
            ? "h-8 rounded-md bg-emerald-700 px-3 text-[13px] font-medium text-white hover:bg-emerald-800"
            : "h-8 rounded-md px-2.5 text-[12px] text-zinc-600 ring-1 ring-inset ring-zinc-200 hover:bg-zinc-50"
        }
      >
        {label}
      </button>
    </form>
  );
}

export async function ZahlungKarte({ z, heute, mitTicket = false }: { z: Zahlung; heute: string; mitTicket?: boolean }) {
  const qrText = z.art === "ueberweisung" && z.status === "offen" ? girocodeText(z) : null;
  const qr = qrText ? await QRCode.toString(qrText, { type: "svg", errorCorrectionLevel: "M", margin: 1 }) : null;
  const w = z.status === "offen" ? await warnungen(z) : [];
  const ueber = z.status === "offen" && z.faellig != null && z.faellig < heute;
  const bald = z.status === "offen" && z.faellig != null && !ueber && z.faellig <= new Date(Date.parse(`${heute}T12:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10);
  const offen = z.status === "offen";

  return (
    <div className={`rounded-lg border bg-white ${ueber ? "border-rose-300" : "border-zinc-200"} ${offen ? "" : "opacity-75"}`}>
      <div className="flex flex-wrap items-start gap-4 p-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-lg font-semibold tabular-nums text-zinc-900">{euro(z.betragCents)}</p>
            <p className="truncate text-[14px] font-medium text-zinc-800">{z.empfaenger ?? z.absender ?? "Empfänger unbekannt"}</p>
            {offen && z.faellig && (
              <span className={`rounded-full px-2 py-0.5 text-[12px] ring-1 ring-inset ${ueber ? "bg-rose-50 text-rose-700 ring-rose-200" : bald ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-zinc-50 text-zinc-600 ring-zinc-200"}`}>
                {ueber ? "überfällig seit" : "fällig"} {datum(z.faellig)}
              </span>
            )}
            {!offen && (
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[12px] text-zinc-600">
                {z.status === "bezahlt" ? `bezahlt${z.bezahltVon ? ` von ${z.bezahltVon}` : ""}${z.bezahltAm ? ` am ${new Date(z.bezahltAm).toLocaleDateString("de-DE")}` : ""}` : ART_TEXT[z.art]}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[12px] text-zinc-500">
            {ART_TEXT[z.art]}
            {z.rechnungsnr && ` · Rechnung ${z.rechnungsnr}`}
            {z.rechnungsdatum && ` vom ${datum(z.rechnungsdatum)}`}
            {mitTicket && z.betreff && (
              <>
                {" · "}
                <Link href={`/admin/anfragen/${z.anfrageId}`} className="hover:underline">
                  Mail „{z.betreff.slice(0, 50)}“
                </Link>
              </>
            )}
          </p>
          {z.hinweis && <p className="mt-1 text-[12px] text-amber-800">ℹ {z.hinweis}</p>}
          {w.map((t) => (
            <p key={t} className="mt-1.5 rounded-md bg-rose-50 px-2 py-1 text-[12px] font-medium text-rose-800">
              ⚠ {t}
            </p>
          ))}

          {offen && z.art === "ueberweisung" && (
            <div className="mt-2 max-w-md divide-y divide-zinc-100 rounded-md border border-zinc-100">
              <Kopier label="Empfänger" wert={z.empfaenger} />
              <Kopier label="IBAN" wert={ibanSchoen(z.iban)} mono />
              <Kopier label="BIC" wert={z.bic} mono />
              <Kopier label="Betrag" wert={z.betragCents != null ? (z.betragCents / 100).toFixed(2).replace(".", ",") : null} mono />
              <Kopier label="Verwendungszweck" wert={z.zweck} />
              {!z.iban && <p className="px-2 py-1 text-[12px] text-amber-800">Keine Bankverbindung auf der Rechnung gefunden – bitte in der PDF nachsehen.</p>}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {offen ? (
              <>
                <StatusForm id={z.id} status="bezahlt" label="✓ Überwiesen" primaer />
                <StatusForm id={z.id} status="erledigt" art="lastschrift" label="Wird abgebucht" />
                <StatusForm id={z.id} status="erledigt" art="keine" label="Nichts zu zahlen" />
              </>
            ) : (
              <StatusForm id={z.id} status="offen" art="ueberweisung" label="Wieder offen" />
            )}
            {z.anhangId && (
              <a href={`/admin/anfragen/anhang/${z.anhangId}`} target="_blank" rel="noreferrer" className="h-8 rounded-md px-2.5 py-1.5 text-[12px] text-zinc-600 ring-1 ring-inset ring-zinc-200 hover:bg-zinc-50">
                PDF öffnen ↗
              </a>
            )}
            {z.anhangId && (
              <form action={rechnungNeuAuslesen}>
                <input type="hidden" name="anfrageId" value={z.anfrageId} />
                <input type="hidden" name="anhangId" value={z.anhangId} />
                <button type="submit" className="h-8 px-1 text-[12px] text-zinc-400 hover:text-zinc-900" title="KI liest die PDF noch einmal (legt einen neuen Eintrag an)">
                  neu auslesen
                </button>
              </form>
            )}
          </div>
          {offen && (
            <ZahlungKorrektur
              id={z.id}
              werte={{
                empfaenger: z.empfaenger ?? "",
                iban: z.iban ?? "",
                bic: z.bic ?? "",
                betrag: z.betragCents != null ? (z.betragCents / 100).toFixed(2).replace(".", ",") : "",
                faellig: z.faellig ?? "",
                zweck: z.zweck ?? "",
              }}
            />
          )}
        </div>
        {qr && (
          <figure className="w-36 shrink-0 text-center">
            <div className="rounded-md border border-zinc-200 p-1.5 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <figcaption className="mt-1 text-[11px] leading-tight text-zinc-500">Mit der Banking-App scannen (GiroCode)</figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}
