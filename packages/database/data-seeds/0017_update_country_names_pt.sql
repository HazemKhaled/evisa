-- D1 catch-up for three Portuguese country names.
--
-- 0002_insert_countries_i18n.sql is a plain INSERT seed, so it reaches a
-- fresh database but not rows production already has. Same shape as
-- 0016_update_i18n_existing_rows.sql: `name` and `name_long` only, keyed
-- on the ISO-2 codes the schema uses. Running it twice changes nothing.

UPDATE countries_i18n SET name = 'Botsuana', name_long = 'Botsuana' WHERE country_code = 'BW' AND locale = 'pt';
UPDATE countries_i18n SET name = 'Malaui', name_long = 'Malaui' WHERE country_code = 'MW' AND locale = 'pt';
UPDATE countries_i18n SET name = 'Quiribati', name_long = 'Quiribati' WHERE country_code = 'KI' AND locale = 'pt';
