-- Fill the missing localized country rows for the destinations that carry
-- visa content but are missing translations.
--
-- AM, AZ and BH are real destinations (one visa type and 195 eligibility rows
-- each). XK is too (one visa type, 195 eligibility rows), which is why it is
-- included even though it looks like a leftover code.
--
-- What is missing today:
--   AM  name + about in all 8 locales, name_long NULL in all 8, about NULL in
--       de/es/fr/it/pt/ru
--   AZ  same as AM
--   BH  rows for de/es/fr/it/pt/ru missing entirely; name_long NULL in en
--   XK  rows for de/es/fr/it/pt/ru missing entirely; name_long NULL in en
--
-- name_long follows the table's own convention: 159 of the 162 English rows
-- use the same value as name, and only formal long names (US, GB) differ, so
-- the new rows use the country's usual name.
--
-- The about text matches the voice of the existing rows: named places, two
-- sentences, no marketing. BH and XK are translations of the copy the site
-- already publishes in en and ar; AM and AZ are new and should get a
-- native-speaker pass before they are treated as final.
--
-- Counts before: countries_i18n 1,593 rows; AM 8 (name_long 0, about 2),
--                AZ 8 (name_long 0, about 2), BH 2, XK 2.
-- Counts after:  1,605 rows (1,593 + 6 BH + 6 XK); AM 8 (name_long 8,
--                about 8), AZ 8 (8, 8), BH 8, XK 8. Every active destination
--                with visa content now has all 8 locales.
--
-- The insert is written as a guarded `INSERT ... SELECT` rather than a plain
-- `VALUES` list on purpose: the preview database is a seed holding 20 countries
-- and does not carry BH or XK, so a `VALUES` insert fails its foreign key there
-- and the migration can never be applied to preview at all. This form inserts
-- only where the country row exists, and skips itself when the row is already
-- present, so it is a no-op on a database that does not hold these countries
-- and produces exactly the same 12 rows on the one that does.
--
-- Rollback
--   UPDATE `countries_i18n` SET `name_long` = NULL
--     WHERE `country_code` IN ('AM','AZ') OR
--           (`country_code` IN ('BH','XK') AND `locale` = 'en');
--   UPDATE `countries_i18n` SET `about` = NULL
--     WHERE `country_code` IN ('AM','AZ') AND `locale` IN
--           ('de','es','fr','it','pt','ru');
--   DELETE FROM `countries_i18n`
--     WHERE `country_code` IN ('BH','XK') AND `locale` IN
--           ('de','es','fr','it','pt','ru');
UPDATE `countries_i18n` SET `name_long` = `name` WHERE `country_code` IN ('AM', 'AZ') AND `name_long` IS NULL;--> statement-breakpoint
UPDATE `countries_i18n` SET `name_long` = 'Bahrain' WHERE `country_code` = 'BH' AND `locale` = 'en' AND `name_long` IS NULL;--> statement-breakpoint
UPDATE `countries_i18n` SET `name_long` = 'Kosovo' WHERE `country_code` = 'XK' AND `locale` = 'en' AND `name_long` IS NULL;--> statement-breakpoint
UPDATE `countries_i18n` SET `about` = CASE `locale`
    WHEN 'de' THEN 'Die Klöster Geghard und Haghpat liegen in den Hügeln über der Ararat-Ebene. Von der Kaskade in Jerewan sieht man an klaren Tagen den Ararat.'
    WHEN 'es' THEN 'Los monasterios de Geghard y Haghpat se alzan en las colinas sobre la llanura del Ararat. La Cascade de Ereván mira al monte Ararat en los días claros.'
    WHEN 'fr' THEN 'Les monastères de Geghard et de Haghpat dominent la plaine de l''Ararat. Les escaliers de la Cascade, à Erevan, font face au mont Ararat par temps clair.'
    WHEN 'it' THEN 'I monasteri di Geghard e Haghpat si trovano sulle colline sopra la piana dell''Ararat. La Cascata di Erevan guarda il monte Ararat nelle giornate limpide.'
    WHEN 'pt' THEN 'Os mosteiros de Geghard e Haghpat erguem-se nas colinas acima da planície do Ararat. A Cascata de Erevan tem vista para o monte Ararat em dias claros.'
    WHEN 'ru' THEN 'Монастыри Гегард и Ахпат стоят в холмах над Араратской долиной. С Каскада в Ереване в ясные дни виден Арарат.'
    ELSE `about` END
  WHERE `country_code` = 'AM' AND `locale` IN ('de', 'es', 'fr', 'it', 'pt', 'ru') AND `about` IS NULL;--> statement-breakpoint
UPDATE `countries_i18n` SET `about` = CASE `locale`
    WHEN 'de' THEN 'Die ummauerte Altstadt von Baku birgt den Jungfrauenturm und den Palast der Schirwanschahs. Südlich davon liegen die Schlammvulkane von Gobustan neben prähistorischen Felsbildern.'
    WHEN 'es' THEN 'La ciudad vieja amurallada de Bakú alberga la Torre de la Doncella y el Palacio de los Shirvanshah. Al sur, los volcanes de lodo de Gobustán están junto a grabados rupestres prehistóricos.'
    WHEN 'fr' THEN 'La vieille ville fortifiée de Bakou abrite la Tour de la Vierge et le palais des Chirvanshahs. Au sud, les volcans de boue de Goboustan côtoient des gravures rupestres préhistoriques.'
    WHEN 'it' THEN 'La città vecchia murata di Baku custodisce la Torre della Vergine e il Palazzo degli Shirvanshah. A sud, i vulcani di fango di Gobustan sorgono accanto a incisioni rupestri preistoriche.'
    WHEN 'pt' THEN 'A cidade velha muralhada de Baku guarda a Torre da Donzela e o Palácio dos Shirvanshahs. A sul, os vulcões de lama de Gobustão ficam junto a gravuras rupestres pré-históricas.'
    WHEN 'ru' THEN 'В крепостной части Баку стоят Девичья башня и дворец Ширваншахов. Южнее, в Гобустане, грязевые вулканы соседствуют с древними наскальными рисунками.'
    ELSE `about` END
  WHERE `country_code` = 'AZ' AND `locale` IN ('de', 'es', 'fr', 'it', 'pt', 'ru') AND `about` IS NULL;--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'BH', 'de', 'Bahrain', 'Bahrain', 'Ein Damm vom Festland führt zum Fort von Bahrain und zu den alten Perlenhäusern von Muharraq. Im Landesinneren steht ein einzelner Baum in der Wüste, der Baum des Lebens.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'BH'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'BH' AND `locale` = 'de');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'BH', 'es', 'Baréin', 'Baréin', 'Una calzada desde el continente lleva al Fuerte de Baréin y a las antiguas casas de perlas de Muharraq. Tierra adentro, un solo árbol se alza en el desierto, conocido como el Árbol de la Vida.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'BH'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'BH' AND `locale` = 'es');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'BH', 'fr', 'Bahreïn', 'Bahreïn', 'Une chaussée depuis le continent mène au fort de Bahreïn et aux anciennes maisons de perliers de Muharraq. À l''intérieur, un arbre isolé se dresse dans le désert : l''Arbre de Vie.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'BH'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'BH' AND `locale` = 'fr');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'BH', 'it', 'Bahrein', 'Bahrein', 'Una strada rialzata dal continente porta al Forte di Bahrein e alle antiche case dei pescatori di perle di Muharraq. Nell''entroterra, un albero solitario si erge nel deserto, noto come Albero della Vita.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'BH'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'BH' AND `locale` = 'it');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'BH', 'pt', 'Barém', 'Barém', 'Um viaduto vindo do continente leva ao Forte do Barém e às antigas casas de pérolas de Muharraq. No interior, uma única árvore ergue-se no deserto, conhecida como Árvore da Vida.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'BH'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'BH' AND `locale` = 'pt');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'BH', 'ru', 'Бахрейн', 'Бахрейн', 'Дамба с материка ведёт к форту Бахрейн и старым домам ловцов жемчуга в Мухарраке. В глубине острова одинокое дерево стоит в пустыне — Древо жизни.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'BH'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'BH' AND `locale` = 'ru');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'XK', 'de', 'Kosovo', 'Kosovo', 'Die osmanische Altstadt von Prizren liegt unterhalb ihrer Festung. Die Rugova-Schlucht steigt über Peja auf, und die orthodoxen Klöster Dečani und Gračanica wurden im 14. Jahrhundert ausgemalt.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'XK'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'XK' AND `locale` = 'de');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'XK', 'es', 'Kosovo', 'Kosovo', 'La ciudad vieja otomana de Prizren se extiende bajo su fortaleza. El desfiladero de Rugova se alza sobre Peja, y los monasterios ortodoxos de Dečani y Gračanica fueron pintados en el siglo XIV.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'XK'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'XK' AND `locale` = 'es');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'XK', 'fr', 'Kosovo', 'Kosovo', 'La vieille ville ottomane de Prizren s''étend sous sa forteresse. Les gorges de Rugova dominent Peja, et les monastères orthodoxes de Dečani et Gračanica ont été peints au XIVe siècle.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'XK'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'XK' AND `locale` = 'fr');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'XK', 'it', 'Kosovo', 'Kosovo', 'La città vecchia ottomana di Prizren si stende sotto la sua fortezza. La gola di Rugova sale sopra Peja, e i monasteri ortodossi di Dečani e Gračanica furono dipinti nel XIV secolo.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'XK'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'XK' AND `locale` = 'it');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'XK', 'pt', 'Kosovo', 'Kosovo', 'A cidade velha otomana de Prizren estende-se sob a sua fortaleza. A garganta de Rugova ergue-se acima de Peja, e os mosteiros ortodoxos de Dečani e Gračanica foram pintados no século XIV.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'XK'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'XK' AND `locale` = 'pt');--> statement-breakpoint
INSERT INTO `countries_i18n` (`country_code`, `locale`, `name`, `name_long`, `about`, `created_at`, `updated_at`)
  SELECT 'XK', 'ru', 'Косово', 'Косово', 'Османский старый город Призрена лежит под крепостью. Ущелье Ругово поднимается над Печей, а православные монастыри Дечани и Грачаница были расписаны в XIV веке.', strftime('%s', 'now'), strftime('%s', 'now')
    FROM `countries`
   WHERE `code` = 'XK'
     AND NOT EXISTS (SELECT 1 FROM `countries_i18n` WHERE `country_code` = 'XK' AND `locale` = 'ru');
