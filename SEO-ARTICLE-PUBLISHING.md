# Sarkari Setu: Static SEO article export

GitHub Pages serves static files. New Firestore articles therefore need a static HTML export before search engines can crawl each article at its own URL.

## Generate pages from the Owner panel

1. Open the website and sign in using the Owner account.
2. In the dark Admin ribbon, choose **SEO Export**.
3. The browser downloads `sarkari-setu-articles-export.json`. This file contains article content only; it does not contain Firebase credentials.
4. Put that JSON file in the repository root.
5. Run the generator from the repository root:

   ```bash
   node scripts/generate-static-articles.mjs sarkari-setu-articles-export.json
   ```

6. Review the generated `articles/` folders and `sitemap.xml`, then commit and push them to the website branch.

The generator keeps the six built-in article URLs stable, creates readable slugs for other articles, converts known internal article references to static URLs, and writes a sitemap containing the homepage and all exported article pages.

## Important notes

- This is a manual export-and-publish workflow, not automatic Firestore-to-GitHub publishing. GitHub Pages cannot create static files directly from browser-side Firestore data.
- Do not commit passwords, Firebase service-account keys, private tokens, or other secrets. The export is intended for public article content only.
- Review dates, eligibility, deadlines, fees, and official links before publishing. SEO metadata does not verify factual accuracy or guarantee Google indexing.
- The generator strips scriptable/embedded elements, inline event handlers, inline styles, and dangerous URL schemes from exported article markup. Still review every generated page before publishing.
- Generated HTML removes script-like elements and inline event handlers from article content. Still review exported posts before publishing.
