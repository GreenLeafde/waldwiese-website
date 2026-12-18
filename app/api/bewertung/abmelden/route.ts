import { NextResponse, type NextRequest } from "next/server";
import { abmelden, pruefeAbmeldeToken } from "@/lib/bewertung";

/**
 * Abmeldung aus der Bewertungs-Mail (lib/bewertung.ts). Ein Klick genügt,
 * die Adresse kommt auf die Sperrliste. POST = Ein-Klick aus dem
 * Mailprogramm (RFC 8058).
 */
async function sperre(t: string): Promise<boolean> {
  const email = pruefeAbmeldeToken(t);
  if (!email) return false;
  try {
    await abmelden(email);
    return true;
  } catch (err) {
    console.error("[bewertung] Abmeldung fehlgeschlagen:", err);
    return false;
  }
}

export async function GET(request: NextRequest) {
  const ok = await sperre(request.nextUrl.searchParams.get("t") ?? "");
  return NextResponse.redirect(new URL(`/bewertung-abgemeldet?status=${ok ? "ok" : "ungueltig"}`, request.url));
}

export async function POST(request: NextRequest) {
  await sperre(request.nextUrl.searchParams.get("t") ?? "");
  return new NextResponse(null, { status: 200 });
}
