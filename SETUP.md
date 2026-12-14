# Lokaler Demo-Modus

Die App benötigt für Anmeldung und Datenspeicherung kein Firebase. Konten, Profile und
bearbeitete App-Daten werden im `localStorage` des jeweiligen Browsers abgelegt.

## Ersten Admin einrichten

1. Öffne die Seite über HTTPS oder `localhost`.
2. Beim ersten Start erscheint **Ersteinrichtung**.
3. Lege eine Zugangskennung und ein Passwort mit mindestens 8 Zeichen fest.
4. Die erste Kennung erhält automatisch die Admin-Rolle.

Weitere lokale Konten lassen sich danach in der Benutzerverwaltung erstellen. Sie gelten
nur in genau diesem Browserprofil.

## Backup

Admins finden unter **Einstellungen → Daten** die Knöpfe **Backup herunterladen** und
**Backup wiederherstellen**. Das Backup ist eine JSON-Datei mit allen Konten (inklusive
Passwort-Hashes), Profilen und App-Daten dieses Browsers. Beim Wiederherstellen wird der
komplette lokale Stand ersetzt. Die Datei bitte sicher aufbewahren.

## Grenzen des Demo-Modus

- Nutzerkonten und Daten werden nicht zwischen Geräten oder Browsern geteilt.
- Vorhandene Daten in Firebase werden durch diese Umstellung weder übernommen noch gelöscht.
- Alte Firebase-Zugangsdaten funktionieren im lokalen Demo-Modus nicht; richte hier einen neuen Admin ein.
- Browserdaten löschen entfernt auch die lokalen Konten und App-Daten (vorher ein Backup herunterladen).
- Rollen und Passwortprüfung laufen im Frontend. Personen mit Zugriff auf das Gerät oder
die Entwicklerwerkzeuge können die lokale Speicherung umgehen oder auslesen.
- Verwende diese Variante nicht mit echten Personal-, Ermittlungs- oder Abteilungsdaten.
- Das Mitarbeiterverzeichnis wird weiterhin aus dem Google Sheet geladen und braucht eine
Internetverbindung.

