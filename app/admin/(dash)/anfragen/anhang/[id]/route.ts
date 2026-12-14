import { getSession } from "@/lib/admin-auth";
import { getAnhangDaten } from "@/lib/crm-zahlungen";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sess = await getSession();
  if (!sess || sess.rolle === "kueche") return new Response("Nicht erlaubt", { status: 401 });
  const { id } = await params;
  const d = await getAnhangDaten(id);
  if (!d) return new Response("Nicht gefunden", { status: 404 });
  return new Response(Buffer.from(d.daten, "base64"), {
    headers: {
      "Content-Type": d.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(d.name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
