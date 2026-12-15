import {
  holeEingestempelte,
  holeMitarbeiter,
  naechsteNummer,
  stempelKonfiguriert,
  stempelProblem,
} from "@/lib/stempel";
import { MitarbeiterListe } from "@/components/admin/mitarbeiter-liste";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Team",
};

export default async function TeamStammPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold text-zinc-900">Team</h1>
        <p className="mt-0.5 max-w-2xl text-[13px] text-zinc-500">
          Wer stempeln darf — mit Personalnummer und Lohnart. Dieselbe Liste, die die
          bisherige Stempeluhr benutzt.
        </p>
      </div>

      {!stempelKonfiguriert() ? (
        <div className="rounded-lg bg-white p-6 ring-1 ring-zinc-200">
          <p className="font-medium text-zinc-900">Noch nicht verbunden</p>
          <p className="mt-2 text-sm text-zinc-600">{stempelProblem()}</p>
        </div>
      ) : (
        <Inhalt />
      )}
    </div>
  );
}

async function Inhalt() {
  let mitarbeiter: Awaited<ReturnType<typeof holeMitarbeiter>> = [];
  let imDienst: string[] = [];
  let fehler = "";

  try {
    const [liste, dienst] = await Promise.all([holeMitarbeiter(), holeEingestempelte()]);
    mitarbeiter = liste;
    imDienst = dienst.map((d) => d.name);
  } catch (e) {
    fehler = e instanceof Error ? e.message : "Die Liste konnte nicht geladen werden.";
  }

  if (fehler) {
    return (
      <div className="rounded-lg bg-white p-6 ring-1 ring-zinc-200">
        <p className="text-tonwarm-dark">{fehler}</p>
      </div>
    );
  }

  return (
    <MitarbeiterListe
      mitarbeiter={mitarbeiter}
      vorschlagNr={naechsteNummer(mitarbeiter)}
      imDienst={imDienst}
    />
  );
}
