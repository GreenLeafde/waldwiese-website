import { STATUS, type Status } from "@/lib/crm-typen";
import { STATUS_FARBE } from "./stil";

/** Status als Punkt mit Text. */
export function StatusMarke({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-xs font-medium text-zinc-700">
      <span className={`h-2 w-2 rounded-full ${STATUS_FARBE[status].punkt}`} />
      {STATUS.find((s) => s.id === status)?.label}
    </span>
  );
}

const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** Datum kompakt: "Fr 18. Dez". */
export function DatumBlock({ datum, heute = false }: { datum: string | null; heute?: boolean }) {
  if (!datum) return <span className="w-20 shrink-0 text-[13px] text-zinc-400">Datum offen</span>;
  const d = new Date(`${datum}T12:00:00Z`);
  return (
    <span className={`w-20 shrink-0 text-[13px] tabular-nums ${heute ? "font-semibold text-tonwarm-dark" : "text-zinc-500"}`}>
      {heute ? "Heute" : `${WT[d.getUTCDay()]} ${d.getUTCDate()}. ${MON[d.getUTCMonth()]}`}
    </span>
  );
}

export function Kennzahl({
  label,
  wert,
  zusatz,
  warn = false,
}: {
  label: string;
  wert: React.ReactNode;
  zusatz?: React.ReactNode;
  warn?: boolean;
}) {
  return (
    <div className="bg-white px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tracking-tight tabular-nums ${warn ? "text-rose-600" : "text-zinc-900"}`}>
        {wert}
      </p>
      {zusatz && <p className="mt-0.5 text-xs text-zinc-400">{zusatz}</p>}
    </div>
  );
}
