// Orga-Portal · Firebase-Konfiguration (Online-Modus)
//
// Ist hier eine Konfiguration eingetragen, laufen Anmeldung und alle Daten über
// Firebase: Jeder nutzt einfach den normalen Link der Website, auf jedem Gerät
// derselbe Stand. Bleibt der Wert null, arbeitet die Seite wie bisher nur im Browser.
//
// Werte aus der Firebase-Konsole: Projekteinstellungen → Allgemein → Meine Apps →
// Web-App → „firebaseConfig“. Diese Werte sind nicht geheim – geschützt werden die
// Daten durch die Anmeldung und die Regeln in firestore.rules (siehe SETUP.md).
const FIREBASE_CONFIG={
  apiKey:"AIzaSyAMYpEXF9Edd8z1NVrz-LYKZz7QB_28O9k",
  authDomain:"orga-portal.firebaseapp.com",
  projectId:"orga-portal",
  storageBucket:"orga-portal.firebasestorage.app",
  messagingSenderId:"360846783284",
  appId:"1:360846783284:web:0c7ad7ca05f6544bdfeb61"
};
