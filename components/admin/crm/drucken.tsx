"use client";

import { knopf } from "./stil";

export function Drucken() {
  return (
    <button type="button" onClick={() => window.print()} className={knopf}>
      Drucken / als PDF sichern
    </button>
  );
}
