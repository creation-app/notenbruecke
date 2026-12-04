-- Datenbank der Notenbrücke (Cloudflare D1 / SQLite). Kann beliebig oft ausgeführt werden.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT UNIQUE COLLATE NOCASE,
  pw TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT '{}',
  rev INTEGER NOT NULL DEFAULT 1,
  summary TEXT NOT NULL DEFAULT '{}',
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0,
  lock_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, ev TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ev));
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- Zugang zur Vollversion: pro Konto ein Enddatum (Gutschein-Code, Freischaltung durch den Lehrer, später Bezahl-Abo).
CREATE TABLE IF NOT EXISTS access (user_id INTEGER PRIMARY KEY, until INTEGER NOT NULL, source TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS codes (
  code TEXT PRIMARY KEY,
  days INTEGER NOT NULL,                       -- so viele Tage Zugang ab Einlösung
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  valid_until INTEGER NOT NULL DEFAULT 0,      -- bis wann der Code eingelöst werden darf (0 = unbegrenzt)
  note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS redemptions (code TEXT NOT NULL, user_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (code, user_id));
-- Bezahl-Abo (Stripe): ein Abo je Konto. Stripe ist die Quelle der Wahrheit, der Server spiegelt nur den Stand.
CREATE TABLE IF NOT EXISTS subs (
  user_id INTEGER PRIMARY KEY,
  customer TEXT NOT NULL DEFAULT '',
  sub TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT '',            -- month | year
  period_end INTEGER NOT NULL DEFAULT 0,    -- ms, Ende des bezahlten Zeitraums
  cancel INTEGER NOT NULL DEFAULT 0,        -- 1 = zum Ende des Zeitraums gekündigt
  canceled_at INTEGER NOT NULL DEFAULT 0,   -- ms, wann die Kündigung erklärt wurde (Nachweis)
  email TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS subs_customer ON subs(customer);
CREATE INDEX IF NOT EXISTS subs_sub ON subs(sub);
-- Feedback und Wünsche aus dem Spiel (anonym). kind: feedback | problem.
CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'feedback', stars INTEGER NOT NULL DEFAULT 0, wishes TEXT NOT NULL DEFAULT '[]', issues TEXT NOT NULL DEFAULT '[]', text TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}', done INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback(at);
-- Abstürze im Spiel, je Tag und Meldung gezählt.
CREATE TABLE IF NOT EXISTS problems (day TEXT NOT NULL, sig TEXT NOT NULL, kind TEXT NOT NULL, msg TEXT NOT NULL, ver TEXT NOT NULL DEFAULT '', info TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, sig));
