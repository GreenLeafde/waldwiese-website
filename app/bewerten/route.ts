import { NextResponse } from "next/server";
import { GOOGLE_BEWERTEN_URL } from "@/lib/bewertung";

/**
 * Kurzlink restaurant-waldwiese.de/bewerten: führt direkt ins
 * Bewertungsfenster von Google. Für Mails, QR-Karten, Instagram-Bio.
 */
export function GET() {
  return NextResponse.redirect(GOOGLE_BEWERTEN_URL, 302);
}
