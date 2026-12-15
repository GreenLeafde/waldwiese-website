"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { assistentFragen, type AssistentAntwort, type ChatNachricht } from "@/lib/crm-assistent";

/** Ein Schritt im Assistenten-Chat. Der Verlauf lebt im Browser (nur für diese Sitzung). */
export async function assistentSchritt(verlauf: ChatNachricht[], frage: string): Promise<AssistentAntwort> {
  const sess = await requireAdmin();
  const text = frage.trim().slice(0, 4000);
  let bisher = Array.isArray(verlauf) ? verlauf : [];
  // Langer Verlauf: nur an einer Frage des Nutzers abschneiden (nie zwischen Werkzeug-Aufruf und Ergebnis).
  if (bisher.length > 60) {
    const ab = bisher.findIndex((m, i) => i >= bisher.length - 60 && m.role === "user" && typeof m.content === "string");
    bisher = ab > 0 ? bisher.slice(ab) : [];
  }
  if (!text) return { nachrichten: bisher, text: "", aenderungen: [] };
  try {
    const r = await assistentFragen([...bisher, { role: "user", content: text }], sess.name);
    if (r.aenderungen.length) revalidatePath("/admin", "layout");
    return r;
  } catch (e) {
    return { nachrichten: bisher, text: "", aenderungen: [], fehler: "Der Assistent ist gerade nicht erreichbar: " + (e instanceof Error ? e.message : String(e)) };
  }
}
