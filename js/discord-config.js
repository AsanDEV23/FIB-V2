// Orga-Portal · Anmeldung mit Discord (optional)
//
// Solange clientId leer ist, gibt es nur die Anmeldung mit Zugangskennung + Passwort.
//
// Einrichten (Anleitung ausführlich in SETUP.md, Abschnitt „Discord-Login“):
//  1. https://discord.com/developers/applications → „New Application“
//  2. OAuth2 → Redirects: die Adresse der Seite eintragen, genau so wie im Browser,
//     z. B. https://asandev23.github.io/FIB-V2/
//  3. OAuth2 → „Client ID“ kopieren und unten bei clientId eintragen.
//  4. Nur im Online-Modus (Firebase): den Login-Dienst worker/discord-login.js bei
//     Cloudflare Workers einrichten und dessen Adresse bei loginUrl eintragen.
//     Ohne loginUrl ist der Discord-Knopf im Online-Modus ausgeblendet.
//
// Client-ID und Worker-Adresse sind keine Geheimnisse und dürfen öffentlich sein.
const DISCORD_CONFIG={
  clientId:null,   // z. B. '123456789012345678'
  loginUrl:null    // z. B. 'https://orga-portal-discord.<name>.workers.dev'
};
