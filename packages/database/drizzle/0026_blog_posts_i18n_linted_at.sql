-- Track when a locale last passed the content lint, so the gate can tell a
-- locale that was edited from one that was not.
--
-- The lint blocks a publish only for locales whose text changed since they last
-- passed; every other locale is reported and counted, not blocked. Without this
-- column the gate would refuse a one-line correction to an old article until
-- the whole article was cleaned, which is how a gate gets bypassed.
ALTER TABLE blog_posts_i18n ADD COLUMN linted_at INTEGER;

-- The corpus as it stands has already been published, so it starts as linted:
-- its violations are the backlog the publish path reports, not a wall.
UPDATE blog_posts_i18n SET linted_at = updated_at;
