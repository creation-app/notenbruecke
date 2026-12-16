import { $t, EN } from './lang.js';
// Stellschrauben für Verkauf und Zählung. Die Kauf-Variante wird über window.NB_SHOP eingeschaltet (zweite Adresse, gleiches Spiel).
/** Adresse des Notenbrücke-Servers (Cloudflare Worker). Wird nach der ersten Veröffentlichung eingetragen. */
export const API_URL = 'https://notenbruecke-api.notenbruecke.workers.dev';
/** Preis für die Anzeige: „4,99 €“ (deutsch) oder „€4.99“ (englisch). Die Preise selbst bleiben in Euro. */
export const showPrice = p => (EN ? '€' + String(p).replace(/\s*€\s*/, '').replace(',', '.') : p);
export const CONFIG = {
  shop: typeof window !== 'undefined' && !!window.NB_SHOP,
  beta: typeof window !== 'undefined' && !!window.NB_BETA, // Beta-Fassung unter /beta/: gleiches Spiel und Konto, dazu Funktionen zum Ausprobieren (eigene Stücke, Vorlesen)
  root: typeof window !== 'undefined' && window.NB_ROOT != null ? window.NB_ROOT : (typeof window !== 'undefined' && window.NB_SHOP ? '../' : ''), // Weg zur Hauptadresse (für Rechtsseiten, Service Worker)
  freeCount: 5,                                       // in der Kauf-Variante frei: die ersten so vielen Level der ersten Welt (immer dieselben)
  priceMonth: '4,99 €', priceYear: '29,99 €',         // nur Abo, kein Einmalkauf
  payments: true,                                     // true erst, wenn Stripe-Zugangsdaten im Repository stehen (siehe server/README.md); false = Kaufknöpfe grau
  vatNote: $t('Endpreis, keine Umsatzsteuer (Kleinunternehmer nach § 19 UStG)'), // vor dem Start prüfen: Regelbesteuerung oder Kleinunternehmer (§ 19 UStG)?
  apiUrl: (typeof window !== 'undefined' && window.NB_API !== undefined) ? window.NB_API : API_URL,  // Server für Konten und Statistik; leer = beides aus
  pubKey: {"kty":"EC","crv":"P-256","x":"6ZA8UmaJ8MpG0x4OnGe_dMbzVTbSnzEW7kJwKpGBObI","y":"ltiwubgM3vXBnjZ6hzAn4PZDQKpiJpuhDKL-x1BAxAU"},
};
