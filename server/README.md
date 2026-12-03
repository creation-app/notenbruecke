# Server der Notenbrücke

Cloudflare Worker mit D1-Datenbank: Konten (Benutzername oder E-Mail + Passwort), Spielstände, anonyme Nutzungszahlen, Lehrer-Übersicht.
Wird automatisch über `.github/workflows/server.yml` veröffentlicht, sobald die drei Geheimnisse im Repository eingetragen sind:
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `LEHRER_PASSWORT`.

Lokal testen: `npm i -D wrangler`, `.dev.vars` mit `LEHRER_PASSWORT="..."` anlegen, `npx wrangler d1 execute notenbruecke --local --file schema.sql`, `npx wrangler dev --local`, dann `node --test test/api.test.mjs`.

## Bezahl-Abo (Stripe) und Mails

Die Bezahlfunktion bleibt aus, bis diese Geheimnisse im Repository stehen (Settings > Secrets and variables > Actions). Der Workflow hinterlegt sie beim Veröffentlichen im Worker:

| Geheimnis | Inhalt |
|---|---|
| `STRIPE_KEY` | Geheimer Stripe-Schlüssel (`sk_live_…`, zum Testen `sk_test_…`) |
| `STRIPE_PRICE_MONTH`, `STRIPE_PRICE_YEAR` | Preis-Kennungen (`price_…`) der beiden Tarife, wiederkehrend monatlich bzw. jährlich |
| `STRIPE_WEBHOOK_SECRET` | Signatur-Geheimnis (`whsec_…`) des Webhooks auf `<Server-Adresse>/api/stripe/webhook`, Ereignisse: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` |
| `RESEND_API_KEY`, `MAIL_FROM` | Für die Kündigungsbestätigung per E-Mail (Resend, Absender-Domain muss dort bestätigt sein) |
| `SITE_URL` | Adresse des Spiels, ohne `/` am Ende; Standard `https://<Besitzer>.github.io/notenbruecke` |

Danach in `quelltext/src/config.js` `payments: true` setzen und neu bauen.
Für die Tests (`node --test test/api.test.mjs`) gehören zusätzlich in `.dev.vars`: `STRIPE_KEY="sk_test_123"`, `STRIPE_WEBHOOK_SECRET="whsec_test"`, `STRIPE_PRICE_MONTH="price_month_test"`, `STRIPE_PRICE_YEAR="price_year_test"`, `SITE_URL="https://example.test"`, `STRIPE_API="http://localhost:8799"`, `RESEND_API_KEY="re_test"`, `MAIL_FROM="Notenbrücke <test@example.test>"`, `MAIL_API="http://localhost:8799"`. Port 8799 bedient die Attrappe, die der Test selbst startet.
