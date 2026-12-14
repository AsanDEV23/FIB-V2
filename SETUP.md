# Orga-Portal (GrandRP DE01)

Eine Website für alle Organisationen: FIB, LSPD, SAHP, LI, EMS, NG und GOV.
Beim Öffnen erscheint die **Orga-Auswahl**. Jede Orga hat ihr eigenes Branding
(Name, Farbe, Symbol), eigene Ränge, eigene Abteilungen, ein eigenes Google Sheet
und **getrennte Konten und Daten**. Über `?org=lspd` (usw.) lässt sich eine Orga
direkt verlinken. Gewechselt wird über das Orga-Logo oben links, das Konto-Menü
oder auf der Anmeldeseite.

## Admins gelten in allen Orgas

Jedes Konto mit der Rolle **Admin** ist ein globaler Admin: Es wird beim Laden der Seite
automatisch in alle Orgas übernommen (gleiche Kennung, gleiches Passwort, gleiches Profil).
Wer als Admin die Orga wechselt, bleibt angemeldet. Passwortänderungen, das Entziehen der
Admin-Rolle und das Löschen eines Admins wirken in allen Orgas. Normale Konten (HR, Abteilungen,
Leaderschaft) gelten weiterhin nur in ihrer eigenen Orga.

## Logos

Die Orga-Logos liegen in `assets/logos/<orga-id>.png` und sind in `js/orgs.js` (Feld `logo`)
eingetragen. Fehlt ein Logo, erscheint ein farbiges Feld mit Kürzel.

## Orgas anpassen

Alle Orgas stehen in `js/orgs.js` (`ORG_LIST`): Name, Kürzel, Farbe, Symbol, Ränge,
Abteilungen für die Einstellung, Dashboard-Abteilungen, Sheet und Begrüßungstext.
Eine neue Orga = ein neuer Eintrag in dieser Liste.

Admins können unter **Einstellungen → Organisation** für ihre Orga einstellen:

- **Ränge** (höchster oben, einer pro Zeile – die Nummern vergibt die Seite selbst)
- **Abteilungen** als `Kürzel | Name`
- **Google Sheet**: Link, dazu die **Spalten** (Buchstaben wie im Sheet) für Pass-ID, Name,
  Rang, Dienstnummer, Division, Strike, Eintritt, letzte Beförderung und Abteilungen sowie
  optionale Ausbildungs-Häkchen (`T=Grundausbildung, U=Erste Hilfe`).
  **Verbindung testen** lädt das Sheet und zeigt die ersten erkannten Mitarbeiter.

Das Sheet muss über „Teilen → Jeder mit dem Link → Betrachter“ freigegeben sein.
Ränge ohne Nummer im Sheet („Captain“) werden anhand der Rangliste zugeordnet.
Die Einstellungen gelten im jeweiligen Browser; dauerhaft für alle trägt man sie in `js/orgs.js` ein.

Die FIB-Spezialbereiche (FIBCO, CID, TD, CIRG, LAW) gibt es nur beim FIB. Die Daten
des FIB liegen weiter unter den bisherigen `fib_…`-Schlüsseln, bestehende Konten
und Daten bleiben also erhalten.

## Lokaler Demo-Modus

Die App benötigt für Anmeldung und Datenspeicherung kein Firebase. Konten, Profile und
bearbeitete App-Daten werden im `localStorage` des jeweiligen Browsers abgelegt.

### Ersten Admin einrichten

1. Öffne die Seite über HTTPS oder `localhost`.
2. Beim ersten Start erscheint **Ersteinrichtung**.
2a. Die Ersteinrichtung gilt pro Orga – jede Orga richtet ihren eigenen Admin ein.
3. Lege eine Zugangskennung und ein Passwort mit mindestens 8 Zeichen fest.
4. Die erste Kennung erhält automatisch die Admin-Rolle.

Weitere lokale Konten lassen sich danach in der Benutzerverwaltung erstellen. Sie gelten
nur in genau diesem Browserprofil.

### Backup

Admins finden unter **Einstellungen → Daten** die Knöpfe **Backup herunterladen** und
**Backup wiederherstellen**. Das Backup ist eine JSON-Datei der jeweiligen Orga mit allen Konten (inklusive
Passwort-Hashes), Profilen und App-Daten dieses Browsers. Beim Wiederherstellen wird der
komplette lokale Stand ersetzt. Die Datei bitte sicher aufbewahren.

### Grenzen des Demo-Modus

- Nutzerkonten und Daten werden nicht zwischen Geräten oder Browsern geteilt.
- Vorhandene Daten in Firebase werden durch diese Umstellung weder übernommen noch gelöscht.
- Alte Firebase-Zugangsdaten funktionieren im lokalen Demo-Modus nicht; richte hier einen neuen Admin ein.
- Browserdaten löschen entfernt auch die lokalen Konten und App-Daten (vorher ein Backup herunterladen).
- Rollen und Passwortprüfung laufen im Frontend. Personen mit Zugriff auf das Gerät oder
die Entwicklerwerkzeuge können die lokale Speicherung umgehen oder auslesen.
- Verwende diese Variante nicht mit echten Personal-, Ermittlungs- oder Abteilungsdaten.
- Das Mitarbeiterverzeichnis wird weiterhin aus dem Google Sheet geladen und braucht eine
Internetverbindung.

