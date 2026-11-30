# Fitness for Work importer

This reader is an independent section under the study dropdown (`#fitness`). It
does not alter the AMA or LaDou corpus. Preferences and annotations use the
`scholar-fitness-*` namespace.

The supplied sixth-edition PDF has 883 pages, 36 chapters, front matter and an
index. The Chapter 32 bookmark incorrectly points to PDF page 51; the actual
chapter begins at PDF page 745. The manifest records this correction.

## Rebuild

Run `python tools/fitness-build/import_book.py <absolute-source-pdf-path>`.
The importer checks the exact source SHA-256 before processing. The source PDF
is not copied into the published site.

All pages, including the cover and intentional blank pages, are rendered at 2×
resolution as lossless WebP. Every decoded page is compared pixel for pixel with
the source rendering. Original-page mode retains the full artwork, captions,
table alignment, page furniture and footnotes without cropping. Quick views
display and zoom the complete original page, positioned at the selected object;
continued tables remain one object with multiple original pages.

Readable-text mode keeps every retained source line. PDF running headers,
out-of-page/sub-4pt artifacts and the publisher's symbol-font logo are excluded
only from text extraction; they remain in original-page images. A wrap hyphen
is removed only when the joined spelling appears elsewhere in the same book
and the hyphenated spelling does not. Real compounds keep their hyphen.
All text repairs and page-image hashes are recorded privately in
`.local/fitness/import-audit.json`.

`--text-only` rebuilds metadata/text against previously verified page hashes.
It fails if an image differs from its recorded digest. The default build always
rechecks source pixels.

## Validate

- `node tools/run-tests.cjs`: corpus coverage, navigation and existing site tests.
- `python tools/fitness-build/browser_check.py`: all chapters, pages and quick
  views in Chromium at desktop and mobile widths.
- `python tools/fitness-build/browser_check.py --engines firefox,webkit --sample-objects`:
  all chapters/pages in Firefox and WebKit, sampling each object type per chapter.

The browser checks use the real page loader and study dropdown, test chapter
search, PDF page jumps across chapter boundaries, image decoding, popup bounds,
zoom, text copying and independence from LaDou. Screenshots/audits remain private.

Stage public assets before running `tools/build-public.py`, which publishes only
tracked/staged files. Keep `.local` and the source PDF out of Git.
