// Angaben zum Anbieter für Impressum, Datenschutz, Widerruf und AGB. Bitte ausfüllen, dann neu bauen (node build.mjs).
// Leer gelassene Felder erscheinen auf den Seiten als rote Platzhalter, und der Bau meldet sie.
export const ANBIETER = {
  name: 'Dr. Michael Wegler',            // vollständiger Name (bei Einzelunternehmen: Vor- und Nachname)
  strasse: 'Sonnenrainweg 19',         // Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach)
  ort: '71088 Holzgerlingen',             // PLZ und Ort
  email: 'info.appcreation@gmail.com',           // E-Mail-Adresse für Kontakt, Widerruf und Kündigung
  telefon: '',         // freiwillig
  ustId: '',           // nur falls vorhanden: Umsatzsteuer-Identifikationsnummer (DE…). Als Kleinunternehmer ohne USt-IdNr. leer lassen, dann steht im Impressum nichts dazu.
  schlichtung: 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.', // steht in den AGB; im Impressum nicht nötig (§ 36 VSBG gilt erst ab mehr als 10 Beschäftigten)
};
// Auf true setzen, sobald eine Fachperson die Texte geprüft hat; erst dann verschwindet der Entwurfs-Hinweis auf den Seiten.
export const GEPRUEFT = true;
