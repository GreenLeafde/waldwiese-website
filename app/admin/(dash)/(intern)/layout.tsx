import { requireAdmin } from "@/lib/admin-auth";

/**
 * Alles in diesem Ordner (Aufgaben, Zeiten, Team, Marketing) ist nur fuer
 * Inhaber und Team. Die Kueche sieht nur Feiern, Kalender und Kuechenplan.
 */
export default async function InternLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  return <>{children}</>;
}
