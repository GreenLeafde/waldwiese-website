"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/actions/admin";
import { sucheAction } from "@/app/actions/crm";
import type { Rolle } from "@/lib/crm-typen";
import { Assistent, Funke } from "@/components/admin/crm/assistent";
import type { Treffer } from "@/lib/crm";

type Punkt = { label: string; href: string };
type Gruppe = { titel: string | null; punkte: Punkt[] };

const KUECHE: Gruppe[] = [
  {
    titel: null,
    punkte: [
      { label: "Feiern", href: "/admin/events" },
      { label: "Kalender", href: "/admin/kalender" },
      { label: "Küchenplan", href: "/admin/kueche" },
    ],
  },
];

function navFuer(rolle: Rolle): Gruppe[] {
  if (rolle === "kueche") return KUECHE;
  const gruppen: Gruppe[] = [
    {
      titel: null,
      punkte: [
        { label: "Heute", href: "/admin" },
        { label: "Assistent", href: "/admin/assistent" },
        { label: "Anfragen", href: "/admin/anfragen" },
        { label: "Feiern", href: "/admin/events" },
        { label: "Eigene Events", href: "/admin/shows" },
        { label: "Kalender", href: "/admin/kalender" },
        { label: "Küchenplan", href: "/admin/kueche" },
        { label: "Kontakte", href: "/admin/kontakte" },
        { label: "Katalog", href: "/admin/katalog" },
        { label: "KI-Wissen", href: "/admin/ki-wissen" },
        { label: "Zahlungen", href: "/admin/zahlungen" },
      ],
    },
    {
      titel: "Betrieb",
      punkte: [
        { label: "Aufgaben", href: "/admin/aufgaben" },
        { label: "Zeiten", href: "/admin/zeiten" },
        { label: "Team", href: "/admin/team" },
      ],
    },
    {
      titel: "Marketing",
      punkte: [
        { label: "Auswertungen", href: "/admin/analytics" },
        { label: "Newsletter", href: "/admin/newsletter" },
        { label: "Bewertungen", href: "/admin/bewertungen" },
        { label: "Versand", href: "/admin/versand" },
        { label: "Akquise", href: "/admin/akquise" },
      ],
    },
  ];
  if (rolle === "inhaber")
    gruppen.push({
      titel: "Einstellungen",
      punkte: [{ label: "Zugänge", href: "/admin/zugaenge" }],
    });
  return gruppen;
}

function aktiv(pfad: string, href: string): boolean {
  return href === "/admin" ? pfad === "/admin" : pfad.startsWith(href);
}

export function AdminShell({
  name,
  rolle,
  children,
}: {
  name: string;
  rolle: Rolle;
  children: React.ReactNode;
}) {
  const echterPfad = usePathname() ?? "/admin";
  // Eine Seite kann per <span data-nav-pfad="…"> sagen, welcher Menüpunkt aktiv ist
  // (z. B. eigene Events, die technisch unter /admin/events/<id> liegen).
  const [ueber, setUeber] = useState<{ fuer: string; pfad: string } | null>(null);
  useEffect(() => {
    const p = document.querySelector("[data-nav-pfad]")?.getAttribute("data-nav-pfad");
    setUeber(p ? { fuer: echterPfad, pfad: p } : null);
  }, [echterPfad]);
  const pfad = ueber && ueber.fuer === echterPfad ? ueber.pfad : echterPfad;
  const gruppen = navFuer(rolle);
  const [menue, setMenue] = useState(false);
  const [suche, setSuche] = useState(false);
  const [kiOffen, setKi] = useState(false);
  const aufKiSeite = echterPfad.startsWith("/admin/assistent");
  const ki = kiOffen && !aufKiSeite;

  useEffect(() => setMenue(false), [pfad]);
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSuche((v) => !v);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j" && rolle !== "kueche") {
        e.preventDefault();
        if (aufKiSeite) return;
        setKi((v) => !v);
      }
    };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [rolle, aufKiSeite]);

  const start = rolle === "kueche" ? "/admin/events" : "/admin";
  const alle = gruppen.flatMap((g) => g.punkte);
  const hier = [...alle].sort((x, y) => y.href.length - x.href.length).find((p) => aktiv(pfad, p.href));

  /** `breit`: mit Beschriftung (grosse Fenster und aufgeklapptes Menue), sonst nur Icons. */
  const nav = (breit: boolean) => (
    <nav className={`flex-1 overflow-y-auto py-2 ${breit ? "px-2" : "px-1.5"}`}>
      {gruppen.map((g, i) => (
        <div key={i} className={i ? "mt-5" : ""}>
          {g.titel &&
            (breit ? (
              <p className="px-2 pb-1 text-[11.5px] font-medium text-zinc-400">{g.titel}</p>
            ) : (
              <div className="mx-2 mb-2 border-t border-zinc-200" />
            ))}
          {g.punkte.map((p) => {
            const an = aktiv(pfad, p.href);
            return (
              <Link
                key={p.href}
                href={p.href}
                title={breit ? undefined : p.label}
                aria-label={p.label}
                aria-current={an ? "page" : undefined}
                className={`group relative flex h-7 items-center gap-2 rounded-md text-[13px] transition-colors ${
                  breit ? "px-2" : "justify-center"
                } ${an ? "bg-white/[0.07] text-zinc-900" : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-900"}`}
              >
                {an && breit && <span className="absolute -left-2 top-1.5 h-4 w-[3px] rounded-r bg-[linear-gradient(#4f8cff,#9b72ff)] shadow-[0_0_10px_#7d7bff]" aria-hidden />}
                <Icon name={p.href} an={an} />
                {breit && p.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
  const initialen = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const marke = (
    <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] bg-[#2f6f4f] text-[11px] font-semibold text-[#e8f3ec]">
      W
    </span>
  );
  const fuss = (breit: boolean) => (
    <div className={`flex items-center gap-2 py-3 ${breit ? "px-3" : "justify-center px-1"}`}>
      <span
        title={name}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-[10px] font-semibold text-zinc-700"
      >
        {initialen}
      </span>
      {breit && (
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-medium text-zinc-900">{name}</p>
          <div className="flex gap-2.5 text-[11px] text-zinc-500">
            <form action={logoutAction}>
              <button type="submit" className="hover:text-zinc-900">
                Abmelden
              </button>
            </form>
            <Link href="/" target="_blank" className="hover:text-zinc-900">
              Website ↗
            </Link>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-svh bg-[var(--crm-bg)] text-zinc-900 sm:flex print:block print:bg-white">
      {/* Schmale Icon-Leiste (ab 640 px) bzw. volle Seitenleiste (ab 1024 px) */}
      <aside className="sticky top-0 hidden h-svh w-12 shrink-0 flex-col bg-[var(--crm-bg)] sm:flex lg:hidden print:hidden">
        <Link href={start} className="flex h-12 items-center justify-center" aria-label="Start">
          {marke}
        </Link>
        {nav(false)}
        {fuss(false)}
      </aside>
      <aside className="sticky top-0 hidden h-svh w-[220px] shrink-0 flex-col bg-[var(--crm-bg)] lg:flex print:hidden">
        <Link href={start} className="mx-2 mt-2 flex h-9 items-center gap-2 rounded-md px-2 text-[13px] font-semibold text-zinc-900 hover:bg-white/[0.04]">
          {marke}
          Wald &amp; Wiese
        </Link>
        {nav(true)}
        {fuss(true)}
      </aside>

      {/* Aufgeklapptes Menue auf dem Handy */}
      {menue && (
        <div className="fixed inset-0 z-40 flex sm:hidden print:hidden" onClick={() => setMenue(false)}>
          <div className="flex w-64 flex-col border-r border-zinc-200 bg-[var(--crm-bg)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-11 items-center gap-2 border-b border-zinc-200 px-3 text-[13px] font-semibold">
              {marke}
              Wald &amp; Wiese
            </div>
            {nav(true)}
            {fuss(true)}
          </div>
          <div className="flex-1 bg-zinc-900/20" />
        </div>
      )}

      <div className={`min-w-0 flex-1 lg:py-2 lg:pr-2 print:p-0 ${ki ? "xl:pr-[436px]" : ""}`}>
       <div className="bg-[var(--crm-panel)] lg:h-[calc(100svh-16px)] lg:overflow-y-auto lg:rounded-[10px] lg:border lg:border-white/[0.06] print:h-auto print:overflow-visible print:border-0 print:bg-white">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b border-white/[0.06] bg-[var(--crm-panel)]/85 px-3 backdrop-blur-md sm:px-5 print:hidden">
          <button
            type="button"
            onClick={() => setMenue(true)}
            aria-label="Menü"
            className="-ml-1 flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 sm:hidden"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M3 6h14M3 10h14M3 14h14" />
            </svg>
          </button>
          <p className="truncate text-[13px] font-medium text-zinc-900">{hier?.label ?? "Admin"}</p>
          <button
            type="button"
            onClick={() => setSuche(true)}
            className="ml-auto flex h-7 items-center gap-2 rounded-md pl-2 pr-1.5 text-[13px] text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-800 sm:w-44"
          >
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 3.5 3.5" strokeLinecap="round" />
            </svg>
            <span className="hidden sm:inline">Suchen</span>
            <kbd className="ml-auto hidden rounded bg-white/[0.06] px-1.5 py-px font-sans text-[10.5px] text-zinc-500 sm:inline">
              Strg K
            </kbd>
          </button>
          {rolle !== "kueche" && !aufKiSeite && (
            <button
              type="button"
              onClick={() => setKi((v) => !v)}
              aria-pressed={ki}
              title="Assistent (Strg J)"
              data-aktiv={ki ? "1" : "0"}
              className={`ki-rand inline-flex h-7 items-center gap-2 whitespace-nowrap rounded-full bg-[#131417] px-3 text-[13px] text-zinc-800 transition hover:text-zinc-900`}
            >
              <Funke className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">KI fragen</span>
              <kbd className="hidden rounded bg-white/[0.06] px-1.5 py-px font-sans text-[10.5px] text-zinc-500 md:inline">Strg J</kbd>
            </button>
          )}
          {rolle !== "kueche" && (
            <Link
              href="/admin/events/neu"
              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-zinc-900 px-2.5 text-[13px] font-medium text-[var(--crm-panel)] hover:bg-white"
            >
              <span className="text-sm leading-none">+</span> Neue Feier
            </Link>
          )}
        </header>
        <main className="px-3 py-6 sm:px-6 lg:px-10 lg:py-8 print:p-0">
          <div key={echterPfad} className="crm-rein mx-auto max-w-[1160px] print:max-w-none">{children}</div>
        </main>
       </div>
      </div>

      {suche && <Suche zu={() => setSuche(false)} punkte={alle} />}
      {rolle !== "kueche" && <Assistent offen={ki} zu={() => setKi(false)} />}
    </div>
  );
}

const ICONS: Record<string, string> = {
  "/admin/bewertungen": "M10 3.5l1.9 3.9 4.3.6-3.1 3 .7 4.3L10 13.3l-3.8 2 .7-4.3-3.1-3 4.3-.6L10 3.5Z",
  "/admin/assistent": "M9 3c.4 3 2 4.6 5 5-3 .4-4.6 2-5 5-.4-3-2-4.6-5-5 3-.4 4.6-2 5-5ZM15 12c.25 1.6 1.1 2.45 2.7 2.7-1.6.25-2.45 1.1-2.7 2.7-.25-1.6-1.1-2.45-2.7-2.7 1.6-.25 2.45-1.1 2.7-2.7Z",
  "/admin/anfragen": "M3 11.5 5.5 4h9l2.5 7.5V16H3v-4.5ZM3 11.5h4.5l1 2h3l1-2H17",
  "/admin": "M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1V9.5Z",
  "/admin/events": "M10 3l2 4.3 4.7.6-3.4 3.3.8 4.7L10 13.7 5.900 15.9l.8-4.7L3.300 7.9 8 7.300 10 3Z",
  "/admin/shows": "M3 6.5h14v2a1.5 1.5 0 0 0 0 3v2H3v-2a1.5 1.5 0 0 0 0-3v-2ZM12 6.5v7",
  "/admin/kalender": "M4 5.500h12a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.500a1 1 0 0 1 1-1ZM3 9h14M7 3.500v3M13 3.500v3",
  "/admin/kueche": "M6 3v5a2 2 0 0 0 2 2v7M10 3v5a2 2 0 0 1-2 2M8 3v4M14 17V3c-1.700 1-2.500 3-2.500 5.500 0 1.400.800 2.200 2.500 2.500",
  "/admin/kontakte": "M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 17c.500-3 2.800-4.500 6-4.500s5.500 1.500 6 4.500",
  "/admin/ki-wissen": "M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6L10 3Z",
  "/admin/katalog": "M4 4h5v5H4V4ZM11 4h5v5h-5V4ZM4 11h5v5H4v-5ZM11 11h5v5h-5v-5Z",
  "/admin/zahlungen": "M3 6h14v9H3V6ZM3 9h14M6 12.5h3",
  "/admin/aufgaben": "M4 10.500 8 14.500 16 5.500",
  "/admin/zeiten": "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 6v4l2.500 2",
  "/admin/team": "M7 9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM2.500 16c.300-2.500 2-4 4.500-4s4.200 1.500 4.500 4M13.500 9a2 2 0 1 0 0-4M14 12c2 .200 3.200 1.500 3.500 3.500",
  "/admin/analytics": "M4 16V9M8.500 16V4M13 16v-5M17 16V7",
  "/admin/newsletter": "M3 5.500h14v9H3v-9ZM3 6l7 5 7-5",
  "/admin/versand": "M3 10 17 4l-4 13-3-5.500L3 10ZM10 11.500 17 4",
  "/admin/akquise": "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  "/admin/zugaenge": "M8 11a3.500 3.500 0 1 1 3-1.700L17 15.500V17h-2.500v-1.500H13V14l-2-2",
};

function Icon({ name, an }: { name: string; an: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`h-4 w-4 shrink-0 ${an ? "text-zinc-900" : "text-zinc-500 group-hover:text-zinc-800"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={ICONS[name] ?? ""} />
    </svg>
  );
}

function Suche({ zu, punkte }: { zu: () => void; punkte: Punkt[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [treffer, setTreffer] = useState<Treffer[]>([]);
  const [wahl, setWahl] = useState(0);
  const lauf = useRef(0);

  useEffect(() => {
    const nr = ++lauf.current;
    if (q.trim().length < 2) {
      setTreffer([]);
      return;
    }
    const t = setTimeout(async () => {
      const r = await sucheAction(q).catch(() => []);
      if (nr === lauf.current) setTreffer(r);
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const seiten = punkte.filter((p) =>
    p.label.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const liste: { key: string; titel: string; zusatz: string; href: string }[] = [
    ...treffer.map((t) => ({
      key: t.art + t.id,
      titel: t.titel,
      zusatz: t.art === "feier" ? `Feier · ${t.zusatz}` : `Kontakt${t.zusatz ? ` · ${t.zusatz}` : ""}`,
      href: t.art === "feier" ? `/admin/events/${t.id}` : `/admin/kontakte/${t.id}`,
    })),
    ...seiten.map((p) => ({ key: p.href, titel: p.label, zusatz: "Seite", href: p.href })),
  ];

  useEffect(() => setWahl(0), [q, treffer.length]);

  const gehe = (href: string) => {
    zu();
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-900/30 px-4 pt-[12vh] print:hidden"
      onClick={zu}
    >
      <div
        role="dialog"
        aria-label="Suche"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") zu();
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setWahl((w) => Math.min(w + 1, liste.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setWahl((w) => Math.max(w - 1, 0));
            }
            if (e.key === "Enter" && liste[wahl]) gehe(liste[wahl].href);
          }}
          placeholder="Feier, Kontakt oder Seite suchen …"
          className="w-full border-b border-zinc-200 px-4 py-3 text-sm outline-none placeholder:text-zinc-400"
        />
        <ul className="max-h-80 overflow-y-auto py-1">
          {liste.length === 0 && (
            <li className="px-4 py-3 text-[13px] text-zinc-500">
              {q.trim().length < 2 ? "Mindestens zwei Buchstaben tippen." : "Nichts gefunden."}
            </li>
          )}
          {liste.map((l, i) => (
            <li key={l.key}>
              <button
                type="button"
                onMouseEnter={() => setWahl(i)}
                onClick={() => gehe(l.href)}
                className={`flex w-full items-baseline justify-between gap-4 px-4 py-2 text-left text-[13px] ${
                  i === wahl ? "bg-zinc-100" : ""
                }`}
              >
                <span className="truncate">{l.titel}</span>
                <span className="shrink-0 text-xs text-zinc-400">{l.zusatz}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
