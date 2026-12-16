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

## Online-Modus (Firebase) – ein Link für alle, auf jedem Gerät derselbe Stand

Ist in `js/firebase-config.js` eine Firebase-Konfiguration eingetragen, laufen Anmeldung und
alle Daten über Firebase. Jeder nutzt einfach den normalen Link der Website (GitHub Pages) und
meldet sich mit Kennung + Passwort an. Rechte (Orga, Rollen, Einzelrechte) prüft die Datenbank
selbst über `firestore.rules` – nicht nur die Oberfläche. Ohne Konfiguration (`null`) bleibt
alles im lokalen Browser-Modus.

### Einrichtung (einmalig, kostenlos)

1. <https://console.firebase.google.com> → **Projekt hinzufügen** (Google Analytics nicht nötig).
2. **Build → Authentication → Jetzt starten → Anbietermethode „E-Mail/Passwort“ aktivieren.**
3. **Build → Firestore Database → Datenbank erstellen** (Standort z. B. `europe-west3`, Produktionsmodus).
4. Firestore → **Regeln**: Inhalt von `firestore.rules` einfügen → **Veröffentlichen**.
5. **Projekteinstellungen → Allgemein → Meine Apps → Web-App (`</>`)** hinzufügen und den Block
   `firebaseConfig = { … }` in `js/firebase-config.js` eintragen (statt `null`).
6. Authentication → Einstellungen → **Autorisierte Domains**: `asandev23.github.io` hinzufügen.
7. Seite öffnen → **Ersteinrichtung**: Der erste Admin gilt für alle Orgas. Das bitte direkt nach
   dem Veröffentlichen machen – wer zuerst einrichtet, wird Admin.

### Konten und Rechte

- **Admins** gelten in allen Orgas (`admins/…`).
- Normale Accounts sind **Mitglied einer oder mehrerer Orgas** mit eigenen Rollen je Orga. Legt ein
  Admin einer anderen Orga eine schon vorhandene Kennung an, wird der Account nur hinzugefügt –
  die Person meldet sich mit ihrem bisherigen Passwort an.
- „Neues Passwort vergeben“ macht den alten Login sofort ungültig.
- Konten aus dem lokalen Modus lassen sich nicht übertragen (Passwörter liegen nur verschlüsselt im
  Browser) und werden online neu angelegt. App-Daten (Klassifizierung, Berichte, Vorlagen …) lädt
  ein Admin unter **Einstellungen → Datenbank → Lokale Daten hochladen** hoch.

## Discord-Login (zusätzlich zu Kennung + Passwort)

Auf der Anmeldeseite erscheint „Mit Discord anmelden“, sobald eine Discord-App eingetragen ist.
Ein Discord-Account muss vorher mit einem Portal-Account **verknüpft** werden:

- selbst: einmal normal anmelden → „Mein Profil“ → **Discord verknüpfen**, oder
- durch einen Admin: Benutzerverwaltung → Account öffnen → **Discord** → Discord-ID eintragen
  (in Discord: Einstellungen → Erweitert → Entwicklermodus, dann Rechtsklick auf die Person → „Benutzer-ID kopieren“).

Wer ein temporäres Passwort hat, muss sich zuerst einmal mit Kennung und Passwort anmelden und es ändern.
Wenn ein Admin ein neues Passwort vergibt, endet auch eine laufende Discord-Sitzung.

### 1. Discord-App anlegen (für beide Modi)

1. <https://discord.com/developers/applications> → **New Application** (Name z. B. „Orga-Portal“).
2. **OAuth2 → Redirects**: `https://asandev23.github.io/FIB-V2/` eintragen (genau die Adresse der Seite, mit `/` am Ende) und speichern.
3. **OAuth2 → Client ID** kopieren und in `js/discord-config.js` bei `clientId` eintragen.

Im **lokalen Demo-Modus** reicht das. Die Verknüpfungen liegen dann wie alles andere nur im Browser.

### 2. Login-Dienst (nur im Online-Modus mit Firebase)

Firebase kennt Discord nicht von sich aus. Ein kleiner, kostenloser Cloudflare Worker prüft deshalb das
Discord-Token und meldet die Person bei Firebase an. Ohne ihn könnte jeder eine fremde Discord-ID vortäuschen.

1. Firebase-Konsole → Projekteinstellungen → **Dienstkonten** → „Neuen privaten Schlüssel generieren“ (JSON-Datei; geheim halten, **nicht** ins Repository legen).
2. Worker anlegen – **nicht** über „Hochladen“/„Upload your static files“ (das ist nur für Webseiten-Dateien):
   1. <https://dash.cloudflare.com> → **Workers & Pages** → **Erstellen** (Create).
   2. **„Mit Hello World! beginnen“** (Start with Hello World!) wählen → Name z. B. `orga-portal-discord` → **Bereitstellen** (Deploy).
   3. Danach **„Code bearbeiten“** (Edit code) → im Editor den ganzen Beispielcode löschen → den kompletten Inhalt von
      [`worker/discord-login.js`](worker/discord-login.js) einfügen (auf GitHub: Datei öffnen → „Raw“ → alles kopieren) → **Bereitstellen** (Deploy).
3. Worker → Settings → Variables and Secrets:
   - `FIREBASE_PROJECT_ID` = `orga-portal`
   - `SA_CLIENT_EMAIL` = `client_email` aus der JSON-Datei
   - `SA_PRIVATE_KEY` = `private_key` aus der JSON-Datei (der ganze Text von `-----BEGIN PRIVATE KEY-----` bis `-----END PRIVATE KEY-----\n`, ohne Anführungszeichen), **als Secret** (Typ „Secret“)
   - `ALLOWED_ORIGIN` = `https://asandev23.github.io`
4. Die Adresse des Workers (z. B. `https://orga-portal-discord.<name>.workers.dev`) in `js/discord-config.js` bei `loginUrl` eintragen.
5. Die aktuellen `firestore.rules` in der Firebase-Konsole veröffentlichen (enthalten die Sammlung `discord`).

## Report-Bot (Meldungen & Support in Discord)

Meldungen gibt man auf der Startseite über den Knopf **„Melden“ unten rechts** ab. Alle Meldungen aller Orgas
landen auf einem gemeinsamen Discord-Server (Report-Server). Der Bot richtet dort alles selbst ein –
Webhooks muss niemand mehr von Hand anlegen.

Einmalig (gleiche Discord-App wie beim Login):

1. <https://discord.com/developers/applications> → deine App → **Bot** → „Reset Token“ → Token kopieren
   (geheim halten, **nicht** ins Repository oder in einen Chat).
2. **OAuth2** → **Client Secret** → „Reset Secret“ → kopieren. Unter **OAuth2 → Redirects** muss
   `https://asandev23.github.io/FIB-V2/` stehen (ist vom Login schon da).
3. **Worker mit GitHub verbinden** (danach nie wieder Code einfügen – geht auch am Tablet):
   Cloudflare → **Workers & Pages** → Worker `orga-porta-discordl` → **Einstellungen** (Settings) → **Build** →
   **Verbinden** (Connect) bei „Git-Repository“ → GitHub → Zugriff auf `AsanDEV23/FIB-V2` erlauben und das Repository wählen:
   - Branch: `main`
   - Build-Befehl: leer lassen
   - Bereitstellungsbefehl (Deploy command): `npx wrangler deploy`
   - **Stammverzeichnis / Pfad** (Root directory): `worker`
   → **Speichern / Verbinden**. Cloudflare stellt den Worker jetzt bei jeder Änderung an `main` selbst bereit
   (Einstellungen stehen in `worker/wrangler.toml`; vorhandene Variablen und Secrets bleiben erhalten).
4. Worker → Einstellungen → **Variables and Secrets**, beide **als Secret**:
   - `DISCORD_CLIENT_SECRET` = Client Secret aus Schritt 2
   - `DISCORD_BOT_TOKEN` = Bot-Token aus Schritt 1
5. Die aktuellen `firestore.rules` veröffentlichen (enthalten `portal/reportbot`).

Danach auf der Startseite als Admin: Admin-Leiste → **Report-Bot** → **„Bot zu Discord-Server hinzufügen“** →
Server auswählen → „Autorisieren“. Der Bot legt die Kategorie **Meldungen**, für jede Orga einen Kanal
(`meldungen-fib`, `meldungen-lspd`, …), den Kanal `meldungen-allgemein` und die Rolle **Meldungen-Team** an.
Wer diese Rolle hat, wird bei neuen Meldungen angepingt. Kommen neue Orgas dazu: einfach erneut
„Neu verbinden / Kanäle ergänzen“ – vorhandene Kanäle werden wiederverwendet.

## Weitere Funktionen

- **Alle Organisationen** (Admins): Übersicht über alle Orgas mit Mitarbeiterzahl, Accounts,
  letzter Aktivität und den neuesten Ereignissen. Ein Klick öffnet die Orga.
- **Spezialbereiche**: LSPD, SAHP und NG haben *Einsatzberichte*, EMS *Behandlungsprotokolle*,
  GOV *Gesetze & Lizenzen*, LI *Anzeigen & Artikel* (Felder in `js/orgs.js`, `ORG_REPORTS`).
  Zugriff über die Rolle mit dem Namen des Bereichs.
- **Audit-Log** (Admins, Leaderschaft, Rolle „Audit-Log“): protokolliert Anmeldungen,
  Account-Änderungen, kopierte/gesendete HR-Nachrichten (Beförderung, Sanktion, Kündigung …),
  Datenänderungen und Einstellungen. Durchsuchbar, filterbar, CSV-Export.
- **Discord-Webhook**: Unter *Einstellungen → Organisation* eine Webhook-URL eintragen. Dann
  gibt es bei den HR-Modulen und Berichten **An Discord senden**. Recht: „HR: An Discord senden“.
- **Erinnerungen** auf dem Dashboard: Ende der Probezeit (Eintritt + Probezeit-Tage),
  auslaufende Sanktionen (beim Kopieren/Senden einer Sanktion automatisch angelegt),
  ablaufende Lizenzen (GOV) und eigene Erinnerungen.
- **Feinere Rechte**: Statt „HR (alles)“ lassen sich Einzelrechte vergeben, z. B. nur
  *Ranganpassung* und *Sanktion*, aber keine *Kündigung*.
- **Als App installieren**: Im Browser „Zum Startbildschirm hinzufügen“ bzw. „App installieren“ –
  mit dem Logo der jeweiligen Orga.
- **Icons und Schrift lokal**: liegen in `assets/vendor` (geholt vom Workflow
  *Icons & Schrift lokal ablegen*); fehlen sie, wird automatisch das CDN genutzt.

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

- Nutzerkonten und Daten werden nicht zwischen Geräten oder Browsern geteilt (dafür: Online-Modus, siehe oben).
- Vorhandene Daten in Firebase werden durch diese Umstellung weder übernommen noch gelöscht.
- Alte Firebase-Zugangsdaten funktionieren im lokalen Demo-Modus nicht; richte hier einen neuen Admin ein.
- Browserdaten löschen entfernt auch die lokalen Konten und App-Daten (vorher ein Backup herunterladen).
- Rollen und Passwortprüfung laufen im Frontend. Personen mit Zugriff auf das Gerät oder
die Entwicklerwerkzeuge können die lokale Speicherung umgehen oder auslesen.
- Verwende diese Variante nicht mit echten Personal-, Ermittlungs- oder Abteilungsdaten.
- Das Mitarbeiterverzeichnis wird weiterhin aus dem Google Sheet geladen und braucht eine
Internetverbindung.

