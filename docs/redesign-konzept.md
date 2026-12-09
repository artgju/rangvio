# Rangvio Redesign: Konzept und Arbeitsstand

Stand: 9. Dezember 2026. Branch `claude/redesign-basis`. Nichts davon ist auf `main` oder veröffentlicht.

## Auftrag

App (Kunden- und Shop-Oberfläche) und Verkaufsseite komplett überarbeiten: Premium, eigene Identität, Mikro-Interaktionen, Emotion. Funktionen erhalten, Tests grün. Videos, Trailer und Launch kommen erst danach. **Rangvio ist branchenneutral**: Barbershops sind die ersten Kunden, aber Design, Texte und Vorlagen müssen für jedes Geschäft mit Stammkunden passen.

## Identität: „Die Stempelkarte ist erwachsen geworden“

- **Gefühl:** Stammgast sein. Status statt Rabattjagd.
- **Heldenobjekt:** die Karte. Ihr Material folgt dem Rang (Graphit, Bronze, Silber, Gold, Platin, Obsidian), mit Glanz, der auf Zeiger und Gerätelage reagiert (`web/src/card.jsx`, `materialFor`).
- **Stempel-Moment:** Jede Buchung landet als Stempel („+3“) auf der Karte. Beim Aufstieg wechselt das Material.
- **Farben:** Tinte `#0d0c0f`, Papier `#f4f0e8`, Akzent „Champagner“ `#d6b98c` (hell `#e7cfa6`, sehr hell `#f3e4c6`). Kein Orange und kein Lime (Vural, 9.12.: Orange wirkte wie AI-Slop). Stempel auf hellen Materialien in Tinte.
- **Schrift (selbst gehostet, `web/src/fonts.css`):** Bricolage Grotesque (Display), Geist (Text), Geist Mono (Zahlen, Codes), Instrument Serif kursiv (emotionale Akzentwörter).
- **Zeichen:** Rang-Winkel (Chevrons) statt Balkendiagramm.

## Geplante Bausteine

1. **Kundenkarte (`customer.jsx`)**, dunkel: Karte in 3D, QR direkt sichtbar plus Vollbild-Scanmodus, Rangleiter mit Fortschritt („Noch 2× Haarschnitt bis Gold“), Vorteile jetzt und im nächsten Rang, Verlauf, Live-Aktualisierung mit Stempel- und Aufstiegsanimation. Registrierung: Name wird live auf die Karte geprägt.
2. **Team-Ansicht (`barber.jsx`)**: großer Scanner, Stammkunden-Moment (wievielter Besuch, zuletzt wann), Leistungen als Kacheln, Vorschau „steigt heute auf“, Buchungsbestätigung mit Stempel.
3. **Inhaber/Admin (`admin.jsx`)**: Übersicht mit Kennzahlen (Mitglieder, Besuche, Aufstiege, Rangverteilung, letzte Buchungen), neuer QR-Aufsteller, Branchenvorlagen beim Anlegen eines Shops.
4. **Server:** `viewCard` um Rangliste, Rangposition, Verlauf erweitern; neuer Endpunkt `GET /api/shops/:id/insights`; Texte neutral („Shop“ statt „Barbershop“, Rolle „Team“); Branchenvorlagen in `rules.mjs`. Bestehende Tests müssen grün bleiben.
5. **Verkaufsseite (`landing.jsx`, `landing-demo.jsx`)**: rein code-gerenderte Visuals statt Barber-Fotos, Branchen-Umschalter, klickbare Demo (buchen, Stempel, Aufstieg), Rangleiter, Pakete, FAQ.

## Nicht im Repository

`.data/` (lokale BRNWSH-Daten, Filmquellen), `.env`, `node_modules`, `dist`. Diese liegen nur auf Vurals Rechner unter `Documents\Claude\rangvio` (Sicherung: `Documents\Claude\rangvio-sicherung-2026-12-09`, Original: `Documents\ChatGPT\Wallet Digital\rangvio`).

## Umgesetzt (9. Dezember 2026, Cloud-Sitzung)

- **Karte** (`card.jsx`, `card.css`): sechs Materialien, Glanz folgt Zeiger und Gerätelage, Stempel-Animation.
- **Kundenkarte**: Begrüßung, Karte im Rangmaterial, QR mit Vollbild-Scanmodus (Bildschirm bleibt an), „Noch X Punkte bis Gold, etwa 2× Haarschnitt“, Rangleiter, Vorteile jetzt und im nächsten Rang, Besuchsverlauf. Neue Stempel und Aufstiege werden beim Öffnen gefeiert (lokal gemerkter Stand). Aktualisiert sich alle 15 Sekunden.
- **Registrierung**: Name wird live auf die Karte geprägt.
- **Team „Am Tresen“**: Sucher-Animation, Gast-Moment (wievielter Besuch, zuletzt wann), Leistungskacheln, Vorschau „Steigt heute auf“, Bestätigung mit Stempel.
- **Inhaber**: Kennzahlen (Mitglieder, Besuche, Stammgäste, Aufstiege), Besuche der letzten 14 Tage, Rangverteilung, zuletzt gestempelt, neuer QR-Aufsteller. Plattformadmin wählt beim Anlegen eine Branchenvorlage.
- **Server**: `viewCard` liefert `rankIndex`, `ladder`; Kundenkarte und Scan liefern `activity`; `GET /api/shops/:id/insights`; Branchenvorlagen in `rules.mjs` (`industry` beim Anlegen). Texte neutral.
- **Verkaufsseite**: komplett code-gerendert, keine GPT-Bilder oder -Filme mehr. Hero mit wechselndem Kartenmaterial, Branchen-Umschalter, drei Momente, klickbare Demo im Handy, Materialfächer, Inhaber-Funktionen, Pakete ohne Preise, FAQ.
- Alte Bilder, Filme und die Barlow-Schrift sind entfernt. Der Video-Range-Test nutzt jetzt eine kleine Testdatei (`test/fixtures/probe.mp4`).
