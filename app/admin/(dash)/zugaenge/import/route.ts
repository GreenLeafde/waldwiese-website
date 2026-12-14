import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/admin-auth";
import { crmImport } from "@/lib/crm-import";

export const runtime = "nodejs";
export const maxDuration = 60;

function zurueck(req: Request, text: string) {
  const url = new URL("/admin/zugaenge", req.url);
  url.searchParams.set("import", text);
  return Response.redirect(url, 303);
}

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess || sess.rolle !== "inhaber") return new Response("Nicht erlaubt", { status: 401 });
  const f = await req.formData();
  const datei = f.get("datei");
  if (!(datei instanceof File) || datei.size === 0) return zurueck(req, "Bitte eine Datei auswählen.");
  if (datei.size > 4_000_000) return zurueck(req, "Die Datei ist zu groß (max. 4 MB).");
  try {
    const r = await crmImport(new Uint8Array(await datei.arrayBuffer()));
    revalidatePath("/admin", "layout");
    return zurueck(req, `Importiert: ${r.neu} Einträge neu, ${r.vorhanden} waren schon da.`);
  } catch (e) {
    console.error("[crm-import]", e);
    return zurueck(req, `Import fehlgeschlagen: ${e instanceof Error ? e.message : "unbekannter Fehler"}`);
  }
}
