-- Einmalig (6.12.2026): Alle bis jetzt angemeldeten Konten bekommen 30 Tage Vollversion geschenkt.
-- Wer schon Zugang hat, bekommt die 30 Tage obendrauf. Die Markierung in kv sorgt dafür, dass es nur einmal passiert,
-- auch wenn der Workflow später nochmal läuft. Gilt nur für Konten, die vor dem 6.12.2026 12:00 Uhr (MEZ) angelegt wurden.
INSERT INTO access (user_id, until, source)
SELECT u.id, MAX(COALESCE(a.until, 0), CAST(strftime('%s', 'now') AS INTEGER) * 1000) + 30 * 86400000, 'geschenk-30-tage'
FROM users u LEFT JOIN access a ON a.user_id = u.id
WHERE u.created < 1796554800000 AND NOT EXISTS (SELECT 1 FROM kv WHERE k = 'einmal_2026-12-06-30-tage')
ON CONFLICT(user_id) DO UPDATE SET until = excluded.until, source = excluded.source;
INSERT OR IGNORE INTO kv (k, v) VALUES ('einmal_2026-12-06-30-tage', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
