-- Backfill blog_posts.updated_at after the 1 January 2027 bulk write.
--
-- 79 published rows were rewritten in one sweep between 18:44 and 18:45 UTC on
-- 2027-01-01, so every article rendered "Updated: 1 January 2027" whether or not
-- its text had changed. The public page shows that stamp whenever updated_at
-- differs from published_at, so a sweep like this one publishes a false claim on
-- 79 pages at once.
--
-- Reset the swept rows to their publish date: an article nobody edited shows
-- only the date it was published.
UPDATE blog_posts
SET updated_at = published_at
WHERE updated_at >= 1798829040
  AND updated_at <= 1798829160;

-- The articles whose text actually changed on 2 January 2027: leaked pipeline
-- labels removed, ";." fixed, the Schengen 27/29 count corrected, the German
-- heading rewritten. Their stamp should say so.
UPDATE blog_posts
SET updated_at = 1798905300 -- 2027-01-02T15:55:00Z
WHERE id IN (19, 76, 88, 101, 102, 103, 104, 107, 110);
