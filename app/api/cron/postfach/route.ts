import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { staendeAktualisieren } from "@/lib/crm-stand";
import { anfragenEinordnen, anhaengeNachtragen, postfachAbrufen, postfachBereit, rechnungenAuslesen, aufgabenBewerten } from "@/lib/crm-postfach";

/**
 * Cron: holt alle 15 Minuten neue Mails aus dem Postfach in den CRM-Eingang
 * und laesst sie von der KI einordnen. Liest nur, verschickt nichts.
 */

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request: NextRequest) {
  if (!cronAuthorized(request, "cron/postfach")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!postfachBereit()) return NextResponse.json({ ok: true, uebersprungen: "postfach nicht eingerichtet" });
  const abruf = await postfachAbrufen(2);
  const nachtrag = await anhaengeNachtragen(60, 10);
  const ki = await anfragenEinordnen(20);
  const rechnungen = await rechnungenAuslesen(5);
  const bewertung = await aufgabenBewerten(25);
  const staende = await staendeAktualisieren(4);
  return NextResponse.json({ ok: !abruf.fehler && !ki.fehler, abruf, nachtrag, ki, rechnungen, bewertung, staende });
}
