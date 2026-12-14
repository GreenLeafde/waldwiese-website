import { isAuthed } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";

export const metadata = {
  title: "Login",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  if (await isAuthed()) redirect("/admin");

  return (
    <main className="grid min-h-svh bg-white text-waldgruen lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-waldgruen p-12 text-mehlcreme lg:flex">
        <p className="font-display text-xl tracking-[0.14em]">WALD &amp; WIESE</p>
        <div>
          <p className="font-display text-4xl leading-tight">
            Alles zu jeder Feier.
            <br />
            An einem Ort.
          </p>
          <p className="mt-4 max-w-xs text-sm text-mehlcreme/60">
            Anfragen, Termine, Bestellungen und Laufzettel für Küche und Service.
          </p>
        </div>
        <p className="text-xs text-mehlcreme/40">Interner Bereich</p>
      </aside>

      <section className="flex items-center px-6 py-16 sm:px-16">
        <div className="w-full max-w-sm">
          <p className="font-display text-lg tracking-[0.14em] lg:hidden">WALD &amp; WIESE</p>
          <h1 className="mt-8 font-display text-3xl lg:mt-0">Anmelden</h1>
          <p className="mt-2 text-sm text-waldgruen/60">Nur für das Team von Wald &amp; Wiese.</p>
          <div className="mt-8">
            <LoginForm />
          </div>
        </div>
      </section>
    </main>
  );
}
