// Angaben zum Anbieter für Impressum, Datenschutz, Widerruf und AGB. Bitte ausfüllen, dann neu bauen (node build.mjs).
// Leer gelassene Felder erscheinen auf den Seiten als rote Platzhalter, und der Bau meldet sie.
export const ANBIETER = {
  name: 'Dr. Michael Wegler',            // vollständiger Name (bei Einzelunternehmen: Vor- und Nachname)
  strasse: 'Sonnenrainweg 19',         // Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach)
  ort: '71088 Holzgerlingen',             // PLZ und Ort
  email: 'info.appcreation@gmail.com',           // E-Mail-Adresse für Kontakt, Widerruf und Kündigung
  telefon: '',         // freiwillig
  ust: 'Kleinunternehmer gemäß § 19 UStG: Es wird keine Umsatzsteuer ausgewiesen.',             // z. B. „Umsatzsteuer-Identifikationsnummer: DE…“ oder „Kleinunternehmer gemäß § 19 UStG, keine Umsatzsteuer ausgewiesen“
  schlichtung: 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.', // oder anpassen
};
// Auf true setzen, sobald eine Fachperson die Texte geprüft hat; erst dann verschwindet der Entwurfs-Hinweis auf den Seiten.
export const GEPRUEFT = true;
