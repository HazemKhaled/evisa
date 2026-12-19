-- Hero images for three published posts that shipped without one.
--
-- blog_posts.image feeds the card image on the home page, the card on the blog
-- index and the hero on the post itself. While the column is empty the site
-- renders an <img> with no src, which shows up as a broken-image icon on both
-- listing pages.
--
-- Apply against the deployed database:
--   wrangler d1 execute DB --remote --config apps/website/wrangler.jsonc \
--     --file packages/database/data-seeds/0013_set_blog_post_images.sql
--
-- Each statement only fills an empty image, so re-running never overwrites an
-- image set later by hand. All three URLs were fetched before commit and
-- returned HTTP 200 with Content-Type image/jpeg.

-- Caracas with the Ávila in the background - Venezuela online visa processing.
UPDATE blog_posts
SET image = 'https://images.unsplash.com/photo-1724711603891-ca4557b9f40f?ixlib=rb-4.0.3&auto=format&fit=crop&w=2070&q=80',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER)
WHERE slug = 'venezuela-online-visa-processing-2026'
  AND (image IS NULL OR image = '');

-- Open passport full of entry stamps - EES biometrics vs ETIAS.
UPDATE blog_posts
SET image = 'https://images.unsplash.com/photo-1581553673739-c4906b5d0de8?ixlib=rb-4.0.3&auto=format&fit=crop&w=2070&q=80',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER)
WHERE slug = 'ees-biometrics-vs-etias'
  AND (image IS NULL OR image = '');

-- London at dusk, St Paul's and the Thames - UK skilled worker settlement rules.
UPDATE blog_posts
SET image = 'https://images.unsplash.com/photo-1506501139174-099022df5260?ixlib=rb-4.0.3&auto=format&fit=crop&w=2070&q=80',
    updated_at = CAST(strftime('%s', 'now') AS INTEGER)
WHERE slug = 'uk-skilled-worker-visa-settlement-2027'
  AND (image IS NULL OR image = '');
