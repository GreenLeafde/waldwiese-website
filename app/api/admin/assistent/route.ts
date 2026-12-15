import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/admin-auth";
import { assistentFragen, type ChatNachricht } from "@/lib/crm-assistent";
import { waechter } from "@/lib/crm-waechter";

/**
 * Assistent im Admin, als Strom (eine JSON-Zeile pro Ereignis):
 *   {typ:"werkzeug",text} · {typ:"text",delta} · {typ:"neu"} · {typ:"fertig",…} · {typ:"fehler",text}
 * Der Verlauf lebt im Browser; hier wird nichts gespeichert.
 */

export const runtime = "nodejs";
export const maxDuration = 120;

/** Langen Verlauf nur an einer Frage abschneiden – nie zwischen Werkzeug-Aufruf und Ergebnis. */
function kuerzen(v: ChatNachricht[]): ChatNachricht[] {
  if (v.length <= 60) return v;
  const ab = v.findIndex((m, i) => i >= v.length - 60 && m.role === "user" && typeof m.content === "string");
  return ab > 0 ? v.slice(ab) : [];
}

/** Für den Start des Chats: die wichtigsten Warnungen. */
export async function GET() {
  const sess = await getSession();
  if (!sess || sess.rolle === "kueche") return new Response("unauthorized", { status: 401 });
  try {
    const w = await waechter();
    return Response.json({ wichtig: w.slice(0, 4).map((x) => ({ href: x.href, titel: x.titel, text: x.text, dringend: x.dringend })) });
  } catch {
    return Response.json({ wichtig: [] });
  }
}

export async function POST(request: Request) {
  const sess = await getSession();
  if (!sess || sess.rolle === "kueche") return new Response("unauthorized", { status: 401 });

  let body: { verlauf?: unknown; frage?: unknown; seite?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const frage = typeof body.frage === "string" ? body.frage.trim().slice(0, 4000) : "";
  if (!frage) return new Response("bad request", { status: 400 });
  const verlauf = kuerzen(Array.isArray(body.verlauf) ? (body.verlauf as ChatNachricht[]) : []);
  const seite = typeof body.seite === "string" ? body.seite.slice(0, 200) : "";
  const inhalt = seite ? `[Geöffnet: ${seite}]\n${frage}` : frage;

  const enc = new TextEncoder();
  const strom = new ReadableStream({
    async start(ctrl) {
      const schick = (x: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(x) + "\n"));
      try {
        const r = await assistentFragen([...verlauf, { role: "user", content: inhalt }], sess.name, (e) => schick(e));
        if (r.fehler) schick({ typ: "fehler", text: r.fehler });
        else {
          if (r.aenderungen.length) revalidatePath("/admin", "layout");
          schick({ typ: "fertig", text: r.text, aenderungen: r.aenderungen, nachrichten: r.nachrichten });
        }
      } catch (e) {
        schick({ typ: "fehler", text: "Der Assistent ist gerade nicht erreichbar: " + (e instanceof Error ? e.message : String(e)) });
      } finally {
        ctrl.close();
      }
    },
  });
  return new Response(strom, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
