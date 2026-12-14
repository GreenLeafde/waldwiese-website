import { NextResponse, type NextRequest } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { anfragenEinordnen, postfachAbrufen, postfachBereit } from "@/lib/crm-postfach";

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
  const ki = await anfragenEinordnen(20);
  return NextResponse.json({ ok: !abruf.fehler && !ki.fehler, abruf, ki });
}
