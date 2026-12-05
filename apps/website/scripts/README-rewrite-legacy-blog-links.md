# Rewrite legacy blog destination links

Idempotent rewriter for `blog_posts_i18n.content` (Part B of HAZ-78).

## Dry-run (default — safe)

```bash
DATABASE_URL=... pnpm --filter @repo/website rewrite:legacy-blog-links
```

Prints per-post diffs (`old href → new href`, locale, slug). Does **not** write.

## Apply (owner only, after reviewing the dry-run)

```bash
DATABASE_URL=... pnpm --filter @repo/website rewrite:legacy-blog-links:apply
```

Do **not** run `--apply` against production until Hazem has reviewed the exact dry-run output.
