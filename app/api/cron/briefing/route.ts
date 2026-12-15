import { NextResponse, type NextRequest } from "next/server";
import { Resend } from "resend";
import { cronAuthorized } from "@/lib/cron-auth";
import { tagesbriefing } from "@/lib/crm-briefing";
import { CONTACT, SITE } from "@/lib/site";

/**
 * Cron: Tagesbriefing jeden Morgen an info@ (CONTACT.email), freigegeben von
 * Emili am 15.12.2026. Täglich 6:00 UTC (= 7:00 Winterzeit / 8:00 Sommerzeit).
 *
 * Absender ist eine eigene @restaurant-waldwiese.de-Adresse, deshalb legt der
 * Postfach-Abruf daraus KEIN Ticket an (istEigene in lib/crm-postfach.ts).
 *
 * ?still=1 baut die Mail nur und gibt die Zahlen zurück, ohne zu senden.
 * ?vorschau=1 gibt das HTML zurück (zum Ansehen im Browser).
 */

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!cronAuthorized(request, "cron/briefing")) {
    return new NextResponse("unauthorized", { status: 401 });
  }
  const p = request.nextUrl.searchParams;
  try {
    const b = await tagesbriefing();
    if (p.get("vorschau") === "1") return new NextResponse(b.html, { headers: { "content-type": "text/html; charset=utf-8" } });
    if (p.get("still") === "1") return NextResponse.json({ ok: true, betreff: b.betreff, ...b.zahlen });

    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) return NextResponse.json({ ok: false, error: "RESEND_API_KEY fehlt" }, { status: 500 });
    const von =
      process.env.CONTACT_FROM_EMAIL?.trim() ||
      `Wald & Wiese <noreply@${SITE.url.replace(/^https?:\/\//, "").replace(/^www\./, "")}>`;
    const { error } = await new Resend(apiKey).emails.send({
      from: von,
      to: [CONTACT.email],
      subject: b.betreff,
      html: b.html,
      tags: [{ name: "mail_type", value: "tagesbriefing" }],
    });
    if (error) {
      console.error("[cron/briefing]", error.message);
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, gesendet: true, betreff: b.betreff, ...b.zahlen });
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    console.error("[cron/briefing]", m);
    return NextResponse.json({ ok: false, error: m }, { status: 500 });
  }
}
