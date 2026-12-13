# Rangvio

Rangvio ist die digitale Treuekarte mit Rängen für jedes Geschäft mit Stammkunden. Barbershops sind die ersten Kunden. Gäste registrieren sich über den QR-Aufsteller des Shops. Das Team scannt die Karte, wählt die erbrachten Leistungen und bucht Punkte. Je nach Rang gelten die im Shop hinterlegten Rabatte.

## Lokal in VS Code starten

Voraussetzung ist Node.js 22.12 oder neuer. Für GitHub und Hosting ist Node.js 24 vorgesehen.

```powershell
npm ci
npm run build
npm run demo
```

Öffne `http://127.0.0.1:4173`. In VS Code kannst du alternativ nach `npm ci` den Start „Rangvio: lokaler Pilottest“ wählen. Der Start baut die Oberfläche und öffnet den Server im integrierten Terminal.

| Zugang | E-Mail |
| --- | --- |
| Plattformadmin | `admin@rangvio.test` |
| Inhaber von Barbershop A | `inhaber-a@rangvio.test` |
| Barber von Barbershop A | `barber-a@rangvio.test` |
| Inhaber von Barbershop B | `inhaber-b@rangvio.test` |
| Barber von Barbershop B | `barber-b@rangvio.test` |

Das Passwort für die lokalen Testkonten lautet `Rangvio-Lokal!2026`. Diese Konten existieren nur in der ausdrücklich gestarteten Beispieldatenbank. Verwende zum lokalen Testen fiktive Angaben.

Öffne unter `/app` die **Lokalen Testzugänge** und wähle unter **Als Kunde** einen aktiven Shop. Die Vorführkarte von Mika Weber öffnet sich ohne Passwort. Für den ersten Beispielshop führt auch `/demo/kunde/barbershop-a` direkt dorthin. Im angemeldeten Shop-Arbeitsbereich öffnet **Kundenansicht öffnen** dieselbe Karte in einem zweiten Tab. So kannst du einen Besuch buchen und beim Wechsel zur Karte den neuen Punktestand zeigen.

Registriere einen Kunden über `/s/barbershop-a`, öffne die Karte und buche im Barberbereich einen Besuch. Für die direkte Kameraprobe auf einem zweiten Handy muss die Anwendung über eine für das Handy erreichbare HTTPS-Adresse laufen. Am lokalen Rechner kannst du die Kamera über `localhost` oder `127.0.0.1` testen. Alle Buchungen und Karten der lokalen Umgebung bleiben in `.data/` erhalten.

## Fachliche Regeln

- Standardshops starten mit einer festen Vorlage. Bei Premium kann der Plattformadmin das Programm je Shop pflegen und die Bearbeitung für den Inhaber dieses Shops freigeben.
- Beim Wechsel von Premium zu Standard bleiben die vorhandenen Regeln bestehen. Sie können erst nach einem erneuten Wechsel zu Premium geändert werden.
- Rabattregeln gelten für Rang und Dienstleistung. Das Kassenpersonal sieht den zutreffenden Rabatt und berücksichtigt ihn bei der Abrechnung.
- Im Bonusprogramm kannst du einzelne Rabatte, Dienstleistungen und Ränge löschen. Beim Entfernen einer Dienstleistung entfallen ihre Rabatte in allen Rängen. Für einen gespeicherten Rang wählst du einen Ersatzrang. Mit „Programm speichern“ wechseln die betroffenen Karten in diesen Rang und starten dort mit null Punkten und einer neuen Rangfrist. Frühere Buchungen bleiben erhalten. Pro Shop bleiben mindestens ein Rang und eine Dienstleistung bestehen.
- Ein Aufstieg setzt den Fortschritt im neuen Rang auf null. Aktuelle Umsetzung: Überschüssige Punkte werden verworfen. Die Verfallsfrist beginnt mit dem Eintritt in den Rang. Bei Ablauf fällt der Kunde eine Stufe zurück und der Fortschritt beginnt erneut bei null. Diese Punkte sind für den Piloten fachlich zu bestätigen.
- Kartentausch nach Ausweisabgleich vor Ort: Das Shopteam bestätigt, dass Name und Straße übereinstimmen. Rang und Punkte bleiben erhalten, der bisherige QR-Code und Kartenlink werden ungültig. Rangvio erfasst keine Ausweiskopie.

## Hosting und Freigabe zum Pilotbetrieb

Ein Node-Dienst stellt Oberfläche, API und Wallet-Synchronisierung bereit. Die lokale Entwicklung nutzt PGlite. Der Betrieb verwendet PostgreSQL über `DATABASE_URL`. Die Render-Vorlage sieht beide Dienste in Frankfurt und keine öffentlich erreichbare Datenbank vor. Automatische Live-Deployments sind ausgeschaltet.

Das Formular „Pilotgespräch anfragen“ auf der Verkaufsseite öffnet das E-Mail-Programm des Besuchers mit einer vorausgefüllten Anfrage an `PILOT_CONTACT_EMAIL`. Ist keine Adresse gesetzt, öffnet es stattdessen `PILOT_CONTACT_URL` (öffentliche HTTPS-Kontakt-, Buchungs- oder WhatsApp-Seite). Für die GitHub-Pages-Vorschau gelten dieselben Namen als Actions-Variablen, ergänzt um `IMPRINT_URL` und `PRIVACY_URL` für die Links im Fuß der Seite. Die Produktdemo auf der Startseite funktioniert direkt mit Beispieldaten.

Die [öffentliche Projektvorschau](https://artgju.github.io/rangvio/) läuft auf GitHub Pages. Sie enthält die Verkaufsseite und eine klickbare Demo mit Beispieldaten. GitHub Actions erstellt diese Vorschau mit `npm run build:preview` und veröffentlicht sie aus `dist-preview/`. Für einen Upload auf einer eigenen Adresse oder bei Cloudflare Pages kann derselbe Ordner mit dem Standard-Basispfad `/` gebaut werden.

Sobald der öffentliche Anwendungsserver läuft, setze `RANGVIO_APP_URL` in GitHub unter **Settings → Secrets and variables → Actions → Variables** auf seine HTTPS-Basisadresse und starte den Pages-Workflow erneut. Der Shop-Login auf der Verkaufsseite führt dann zu `/app` auf dieser Adresse. Ohne konfigurierte Adresse zeigt er den Status und den Link zur Produktdemo.

1. Den zu veröffentlichenden Stand im GitHub-Repository prüfen. GitHub Actions prüft Build, Tests und Abhängigkeiten bei Änderungen.
2. Render-Konto und Kosten bestätigen. Blueprint aus dem Repository importieren und eine stabile HTTPS-Adresse einrichten. Endgültige Adresse vor der Ausgabe echter Karten und gedruckter QR-Codes setzen. Beim Testlauf prüfen, dass auf Render verschiedene Geräte getrennt gezählt werden, wenn die Anmeldung und Registrierung pro Verbindung begrenzt werden.
3. Betreiberangaben und Datenschutzhinweise hinterlegen. Das Betriebs- und Wiederherstellungsverfahren mit dem Pilotshop abstimmen. Automatische Backups und eine Wiederherstellung prüfen, bevor echte Kundendaten aufgenommen werden.
4. Zugangsdaten ausschließlich im Secret-Bereich des Hostings setzen. `RANGVIO_ADMIN_EMAIL` und `RANGVIO_ADMIN_PASSWORD` dienen der Erstanlage des Plattformadmins. Die Variablen nach erfolgreicher Anlage aus dem laufenden Betrieb entfernen. Die Produktionsinstanz benötigt eine Datenbank und `PUBLIC_BASE_URL` mit HTTPS.
5. [Apple und Google Wallet einrichten](server/wallet/README.md). Anschließend mit einem echten iPhone und Android-Gerät Karten speichern, scannen, Punkte aktualisieren und einen Kartentausch prüfen. Vor der allgemeinen Ausgabe muss insbesondere Google den Aussteller freigeben und das Apple-Aussteller- und Markenmodell geklärt sein.
6. Mit dem Pilotshop den Starttermin freigeben. Shop anlegen, Vorlage prüfen, Inhaber und Team einrichten und den Registrierungs-QR-Code ausgeben.

`npm run build` und danach `npm test` prüfen die Anwendung. `npm audit --audit-level=high` prüft die bekannten Risiken der installierten Abhängigkeiten. Die Auslieferung verwendet die in `package-lock.json` festgehaltenen Pakete.

Für geprüfte Datenschutzanfragen gibt es ein Betreiberwerkzeug in `server/core/privacy.mjs`. Es gleicht Shop, Name und Straße exakt ab und zeigt standardmäßig eine Vorschau. Der Export enthält keine Kartenschlüssel. Bei ausdrücklich bestätigter Ausführung werden die Identitätsdaten pseudonymisiert und die Karten gesperrt. Verwende dafür ausschließlich einen autorisierten Betreiberzugang, übergib Kundendaten privat über die Standardeingabe und berücksichtige Aufbewahrungsfristen und Sicherungskopien.
