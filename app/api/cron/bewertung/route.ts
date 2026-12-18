import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { faelligeSenden, reservierungenUebernehmen } from "@/lib/bewertung";

/**
 * Cron (stündlich): neue Lightspeed-Reservierungen übernehmen und fällige
 * Bewertungs-Einladungen senden. Tut nichts, solange der Versand im Admin
 * (/admin/bewertungen) aus ist.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!cronAuthorized(request, "cron/bewertung")) {
    return new NextResponse("unauthorized", { status: 401 });
  }
  try {
    const neu = await reservierungenUebernehmen();
    const r = await faelligeSenden();
    if (r.fehler) console.error("[cron/bewertung]", r.fehler);
    return NextResponse.json({ ok: true, neu, ...r });
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    console.error("[cron/bewertung]", m);
    return NextResponse.json({ ok: false, error: m }, { status: 500 });
  }
}
