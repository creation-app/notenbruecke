// Angaben zum Anbieter für Impressum, Datenschutz, Widerruf und AGB. Bitte ausfüllen, dann neu bauen (node build.mjs).
// Leer gelassene Felder erscheinen auf den Seiten als rote Platzhalter, und der Bau meldet sie.
export const ANBIETER = {
  name: '',            // vollständiger Name (bei Einzelunternehmen: Vor- und Nachname)
  strasse: '',         // Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach)
  ort: '',             // PLZ und Ort
  email: '',           // E-Mail-Adresse für Kontakt, Widerruf und Kündigung
  telefon: '',         // freiwillig
  ust: '',             // z. B. „Umsatzsteuer-Identifikationsnummer: DE…“ oder „Kleinunternehmer gemäß § 19 UStG, keine Umsatzsteuer ausgewiesen“
  schlichtung: 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.', // oder anpassen
};
// Auf true setzen, sobald eine Fachperson die Texte geprüft hat; erst dann verschwindet der Entwurfs-Hinweis auf den Seiten.
export const GEPRUEFT = false;
