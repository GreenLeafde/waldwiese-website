import { NextResponse, type NextRequest } from "next/server";
import { verifySubscriptionToken } from "@/lib/newsletter-token";
import { upsertContact } from "@/lib/contacts";
import { recordEvent } from "@/lib/analytics";

/**
 * Double-Opt-in Schritt 2: Bestätigungslink aus der Mail.
 *
 * GET (Klick auf den Link) bestätigt NICHT selbst, sondern zeigt eine Seite mit
 * einem Knopf. Grund: Sicherheits-Scanner von Firmen-Postfächern rufen jeden
 * Link einer Mail automatisch auf – sonst würden fremde Adressen „bestätigt“.
 * Erst der POST (Klick auf den Knopf) schreibt den Kontakt in die Liste.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const ziel = verifySubscriptionToken(token)
    ? `/newsletter/bestaetigt?status=bestaetigen&token=${encodeURIComponent(token)}`
    : "/newsletter/bestaetigt?status=ungueltig";
  return NextResponse.redirect(new URL(ziel, request.url));
}

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const token = typeof form?.get("token") === "string" ? String(form?.get("token")) : "";
  const verified = verifySubscriptionToken(token);
  const redirect = (status: string) =>
    NextResponse.redirect(new URL(`/newsletter/bestaetigt?status=${status}`, request.url), 303);

  if (!verified) return redirect("ungueltig");

  try {
    await upsertContact({
      email: verified.email,
      status: "subscribed",
      source: "sommelier",
    });
    await recordEvent({ type: "newsletter_confirmed" }).catch(() => {});
  } catch (err) {
    console.error("[newsletter] Kontakt speichern fehlgeschlagen:", err);
  }
  return redirect("ok");
}
