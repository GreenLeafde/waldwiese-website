"use client";

import { useEffect, useState } from "react";
import { kommendeSchliesstage } from "@/lib/opening";

/**
 * Hinweis „24.12. und 01.01. geschlossen“ bei den Öffnungszeiten. Rechnet im
 * Browser, damit statisch gebaute Seiten nach dem Datum nicht veralten.
 */
export function ClosedDaysNote({ className = "" }: { className?: string }) {
  const [tage, setTage] = useState<string[]>([]);
  useEffect(() => {
    setTage(kommendeSchliesstage());
  }, []);
  if (!tage.length) return null;
  const liste = tage.length === 1 ? tage[0] : `${tage.slice(0, -1).join(", ")} und ${tage[tage.length - 1]}`;
  return <p className={className}>Am {liste} haben wir geschlossen.</p>;
}
