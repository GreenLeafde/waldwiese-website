/** Ticket-Konstanten ohne Server-Abhaengigkeiten (auch fuer Client-Komponenten). */

/** "offen" heisst in der Oberflaeche "Neu". */
export const ANFRAGE_STATUS = {
  offen: "Neu",
  in_arbeit: "In Arbeit",
  wartet: "Wartet auf Antwort",
  erledigt: "Erledigt",
} as const;
export type AnfrageStatus = keyof typeof ANFRAGE_STATUS;

export const KATEGORIEN_TEXT = {
  feier_anfrage: "Neue Feier-Anfrage",
  feier_rueckfrage: "Zu bestehender Feier",
  reservierung: "Tisch-Reservierung",
  gutschein: "Gutschein",
  bewerbung: "Bewerbung",
  lieferant: "Lieferant / Rechnung",
  werbung: "Werbung / Spam",
  sonstiges: "Sonstiges",
} as const;
