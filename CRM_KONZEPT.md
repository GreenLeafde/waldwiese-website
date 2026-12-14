# Wald & Wiese – Admin als CRM („Leitstand“)

Stand: 14.12.2026 · Entwurf zur Abnahme, noch nichts gebaut.

## Das Problem

Event-Anfragen (Weihnachtsfeiern, Hochzeiten, Geburtstage, Firmen) kommen per Mail, Telefon und Formular. Die Details sind verstreut: Uhrzeiten, Besprechungen, Menü, Extras wie Glühwein- oder Sektempfang oder der Zauberer. Die Küche hat keinen festen Laufzettel, und niemand sieht auf einen Blick, was offen ist.

**Ziel:** eine Stelle, an der jede Anfrage landet, ein Ticket bekommt und bis zur Rechnung durchläuft. Jeder im Team sieht denselben Stand, und eine KI kennt das Haus und hilft mit.

## Vorbilder für Bedienung und Look

| Vorbild | Was wir übernehmen |
|---|---|
| Tripleseat | Branchenstandard für Restaurant-Events: Event-Akte, Laufzettel für Küche und Service, Anzahlungen |
| Front / Superhuman | Gemeinsamer Posteingang, Zuweisen, Antworten in einem Fenster |
| Linear / Attio | Ruhiges, schnelles Interface, Tastatur (⌘K), Seitenleiste statt Kacheln |
| HubSpot | Pipeline als Spalten von „Neu“ bis „Abgerechnet“ |

**Look:** hell, viel Weißraum, Waldgrün nur als Akzent, gut lesbare Tabellen. Keine bunten Kacheln, kein KI-Glitzer. Auf dem Tablet in der Küche genauso bedienbar wie am PC.

## Aufbau (Seitenleiste)

1. **Heute (Cockpit):**
   - die Events heute und diese Woche
   - offene Tickets, überfällige Antworten, fehlende Angaben
   - Umsatz gestern (Lightspeed), Werbeausgaben, Website-Klicks
   - morgens ein kurzes KI-Briefing: „Das ist heute wichtig“
2. **Posteingang:**
   - Mails an info@ kommen automatisch herein. Die KI sortiert sie: Event-Anfrage, Reservierung, Gutschein, Bewerbung, Lieferant, Werbung/Spam.
   - Bei Event-Anfragen liest die KI Datum, Personenzahl, Anlass, Firma und Wünsche heraus und legt ein Ticket mit Vorschlag an.
   - Antworten direkt aus dem Admin. Die KI schreibt einen Entwurf in unserem Ton, ihr ändert ihn und schickt ihn ab. Der Mailverlauf bleibt am Ticket.
   - Zuweisen („Tanja übernimmt“), Status, Erinnerung: „seit 24 h unbeantwortet“.
3. **Anfragen (Pipeline):** Spalten Neu → Angebot raus → Bestätigt → Anzahlung da → Durchgeführt → Abgerechnet, dazu Verloren mit Grund. Karten verschieben per Drag & Drop.
4. **Events (die Akte pro Feier):**
   - **Eckdaten:** Anlass, Datum, Zeiten (Einlass, Beginn, Essen, Ende), Personen, Raum/Tische, Ansprechpartner
   - **Ablaufplan:** zum Beispiel 18:00 Glühweinempfang → 18:45 Vorspeise → 20:00 Zauberer
   - **Menü und Bestellungen:** Gerichte, Anzahl pro Gang, vegetarisch/vegan, Allergien, Kinder
   - **Extras aus einem Katalog:** Glühweinempfang, Sektempfang, Zauberer, Deko, Technik, Torte und mehr, mit Preis und Menge
   - **Besprechungen und Termine:** Vorgespräch, Menüprobe, Frist für die endgültige Personenzahl
   - **Geld:** Angebot, Anzahlung, Restbetrag, Rechnung (an die bestehende Rechnungsnummer anschließen)
   - **Aufgaben** mit Zuständigkeit und Frist, außerdem Notizen, Dateien und der komplette Mailverlauf
   - **Änderungsprotokoll:** wer hat wann was geändert
5. **Kalender:** Monat, Woche und Tag mit allen Events, Besprechungen und Sonderöffnungen. Dazu eine Ampel für die Auslastung (Raum belegt, Abend voll) und ein Abo-Link für die Handy-Kalender.
6. **Kontakte und Firmen:** Personen und Firmen mit allen bisherigen Events und Mails. Die bestehende Akquise wird hier eingebaut, zum Beispiel Infineon mit allen Weihnachtsfeiern.
7. **Dokumente:** auf Knopfdruck aus der Event-Akte, als PDF zum Drucken oder Mailen:
   - **Küchen-Laufzettel:** Zeiten, Gänge, Mengen, Allergien, große Schrift, eine Seite
   - **Service-Ablauf:** Tische, Getränke, Empfang, Programmpunkte
   - **Angebot**, **Auftragsbestätigung** und **Rechnung** im W&W-Briefpapier
   - **Wochenplan für die Küche:** alle Events der Woche auf einem Blatt
8. **Zahlen:**
   - Lightspeed (Umsatz, Gäste, Tage im Vergleich)
   - Werbung (Google und Meta: Ausgaben, Klicks, Kosten pro Reservierung)
   - Website-Analytics (gibt es schon) und Newsletter
   - alles in einem Bild, auch Event-Umsatz pro Monat und Anfrage-Quote
9. **Team:** wie heute (Aufgaben, Zeiten, Mitarbeiter), nur in der neuen Struktur.
10. **Wissen (das Gedächtnis der KI):** Fakten über W&W, die ihr pflegt: Karten, Räume, Kapazitäten, Preise, Extras, Regeln, Formulierungen, Öffnungszeiten. Die KI nutzt nur das und erfindet nichts.

## KI-Assistent (rechts ausklappbar, überall erreichbar)

- **Fragen zum Bestand:** „Was steht diese Woche an?“, „Welche Weihnachtsfeiern haben noch keine Anzahlung?“, „Wie viele vegane Menüs brauchen wir am Samstag?“
- **Aufträge:**
  - „Leg für die Mail von Frau X ein Event an.“
  - „Schreib ein Angebot für 40 Personen mit Sektempfang.“
  - „Erinner mich Dienstag an die Menüprobe.“
- **Mails:** Antwort, Nachfass und Absage als Entwurf mit Kurzbefehlen wie „freundlicher“, „kürzer“ oder „auf Englisch“. Abgeschickt wird nur, wenn ihr klickt.
- **Wächter:** Die KI meldet, wenn
  - eine Anfrage liegen bleibt,
  - 7 Tage vor einem Event das Menü fehlt,
  - eine Anzahlung überfällig ist,
  - zwei Events sich überschneiden.

## Damit nichts untergeht

- Jede Mail und jedes Formular wird ein Ticket. Ein Ticket schließt nur, wer es erledigt hat.
- Persönliche Logins statt eines Team-Passworts, damit „Zugewiesen an“ und das Protokoll funktionieren. Die Küche bekommt eine Leseansicht.
- Benachrichtigungen: Glocke im Admin, auf Wunsch eine tägliche Zusammenfassungs-Mail.

## Anbindungen – was dafür gebraucht wird

| Anbindung | Weg | Was fehlt |
|---|---|---|
| Mails info@ | IMAP abholen (alle 5 Min. per Cron), Senden per SMTP; Postfach liegt bei goserver (webgo) | Zugangsdaten des Postfachs; trägt Emili selbst als Vercel-Variable ein |
| KI | Claude-API (Anthropic) | API-Schlüssel; AV-Vertrag und ein Absatz in der Datenschutzerklärung |
| Lightspeed | K-Series-API (OAuth) | API-Zugang bei Lightspeed beantragen; bis dahin Import des Tagesberichts |
| Google Ads | Google-Ads-API | Developer-Token beantragen (dauert einige Tage); bis dahin Zahlen von Hand |
| Meta | Marketing-API mit System-User-Token | Token im Business Manager anlegen |
| Website-Formulare | intern, schon vorhanden | – |
| Kalender | ICS-Abo-Link | – |

## Ausbaustufen

1. **Fundament:**
   - neues Layout (Seitenleiste, ⌘K)
   - persönliche Logins
   - Kontakte, Events mit Akte, Kalender, Extras-Katalog
   - Küchen-Laufzettel und Angebot als PDF
   - Cockpit
2. **Posteingang und KI:** Mail-Abruf, Sortierung, Tickets, Antworten mit KI-Entwurf, Wissen.
3. **Assistent und Wächter:** Chat mit Aktionen, Erinnerungen, Tagesbriefing.
4. **Zahlen:** Lightspeed, Google, Meta und Website auf einer Seite.

Jede Stufe ist für sich nutzbar. Stufe 1 bringt schon Ordnung in die Weihnachtsfeiern, auch ohne KI.

## Offene Fragen an Emili

- Welche Postfächer sollen rein (nur info@ oder auch kontakt@ und persönliche)?
- Wer bekommt einen Login, und wer darf was (Inhaber, Service, Küche)?
- Preise für die Extras (Glühwein- und Sektempfang, Zauberer usw.): Liste von euch, nichts wird erfunden.
- Gibt es Vorlagen (Angebot, Laufzettel), an die wir uns halten sollen?
