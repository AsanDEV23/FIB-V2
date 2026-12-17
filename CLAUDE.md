# Hinweise für Claude

Orga-Portal (GrandRP DE01): statische Website (HTML/CSS/JS, kein Build), veröffentlicht über
GitHub Pages aus dem Branch `main`. Sprache der Oberfläche und der Commits: Deutsch.

## Arbeitsablauf (vom Repo-Inhaber so gewünscht)

Nach jeder fertigen, getesteten Änderung automatisch – ohne nachzufragen:

1. **Versionsnummer erhöhen**: in `index.html` den Parameter `?v=…` an `css/style.css` und allen
   `js/*.js` auf einen neuen Wert setzen (Format `JJJJMMTT-N`), damit Browser die neuen Dateien laden.
2. Committen und auf den Arbeits-Branch pushen.
3. **Pull Request nach `main` anlegen** (deutscher Titel, kurze Beschreibung was neu ist und wie getestet).
4. **Pull Request selbst nach `main` mergen**, damit GitHub Pages die neue Version veröffentlicht.
5. Dem Nutzer den PR-Link nennen und darauf hinweisen, dass die Seite nach 1–2 Minuten aktuell ist.

Vor dem Merge im Browser testen (Playwright): Orga-Auswahl, Login, betroffene Seiten,
keine Fehler in der Konsole.

## Aufbau

- `js/orgs.js` – alle Organisationen (Name, Farbe, Logo, Ränge, Abteilungen, Sheet), eigene Orgas aus `portal_custom_orgs_v1`
- `js/portal.js` – Startseite/Orga-Auswahl (Discord, „Weiter als“, Kennzahlen, Hinweis, Sortieren, neue Orga, Admin-Übersicht)
- `js/tickets.js` – Meldungen & Support auf der Startseite: Knopf „Melden“ unten rechts mit Seitenleiste (für alle Orgas, in denen man angemeldet ist; Discord über einen gemeinsamen Report-Bot-Server – der Bot legt Kanäle/Webhooks/Rolle selbst an, über `worker/discord-login.js` mit `action:bot-setup` – Cloudflare stellt den Worker per `worker/wrangler.toml` automatisch aus `main` bereit; Einstellungen in `portal/reportbot` bzw. `portal_reportbot_v1`; online je Meldung ein Dokument unter `orgs/<orga>/tickets`, lokal `<orga>_tickets_v1`). In der App nur Zähler/Aufgaben, Menüpunkt führt zur Startseite.
- `js/safety.js` – Sicherheit & Daten (Ansicht `sec`): tägliche Auto-Sicherung (`orgs/<orga>/backups/<tag>` gzip bzw. `<orga>_autobackups_v1`), Papierkorb 30 Tage (umhüllt `localMutate`; `orgs/<orga>/trash` bzw. `<orga>_trash_v1`), Rechteübersicht, Sitzungen aller Accounts, „Nur mit Discord anmelden“ (`ORG.discordOnly`, Login-Art in `portal_login_via`); `TASK_SOURCES` für zusätzliche „Meine Aufgaben“
- `js/team.js` – Termine/Kalender (`events`), Prüfungen (`exams`/`examRes`), Dienststatistik, Beförderungsvorschläge (`votes`), Ausrüstung (`equip`), Notizen in der Personenkarte (`notes`)
- `js/network.js` – gemeinsames Register der Behörden (`registry/*`, Zugang über `regaccess/<kennung>`, lokal `portal_registry_v1`), Übergabe von Personalakten (`orgs/<ziel>/transfers`, lokal `portal_transfers_v1`), Admin-Gesamtstatistik auf der Startseite
- `js/comfort.js` – einfache Ansicht (`body.simple`), Einführung beim ersten Login, Meldung drucken, Benachrichtigungen; ruft nach dem Login die `…AfterLogin`-Funktionen der neuen Module auf
- `js/hub.js` – Erweiterungen der Startseite: Favoriten (`portal_favs`), Wartungsmodus je Orga (`portal/hub` → `maint`), Server-Neustart-Countdown (`restarts`), öffentliche Orga-Infos/Rekrutierung (`orgs/<orga>/meta/public` bzw. `<orga>_public_v1`), Bewerben ohne Login (`orgs/<orga>/pubapps` bzw. `<orga>_pubapps_v1`, Übernahme unter Bewerbungen), „Mein Überblick“ mit Neu-Zählern, Fahndungs-Ticker aus dem Register
- Neue Datenbereiche immer in `STORE_KEYS` (store.js) **und** in `firestore.rules` (`storeKeys`, `readRoles`/`writeRoles`) eintragen
- `js/local.js` – lokaler Browser-Speicher, Konten, Abgleich globaler Admins über alle Orgas
- `js/store.js` – App-Daten und Google-Sheet-Abgleich (Spalten je Orga einstellbar)
- `assets/logos/<orga>.png` – Orga-Logos
- Daten liegen pro Orga getrennt im `localStorage` (Präfix = Orga-ID, z. B. `fib_…`, `lspd_…`).
  Die `fib_…`-Schlüssel nicht umbenennen, sonst gehen bestehende Daten verloren.
