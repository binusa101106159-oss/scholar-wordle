# Fitness for Work native reader

The study dropdown entry (`#fitness`) transplants the supplied sixth-edition book
into semantic HTML. It contains all 883 source pages, with 36 chapters, front
matter and an index. Source page anchors remain available for navigation.

There is no full-page-image reading mode, transparent text overlay, or image
fallback for paragraphs or tables. The only raster assets are 26 cropped genuine
figures, the cover artwork and two publisher marks. Figure captions and notes
are native HTML. All 131 Box objects are native text/list sections; Box 13.1 also
contains a native table. There are 96 numbered tables across 103 source-page
placements, including the uncaptained continuation of Table 26.6 on PDF p.629.
Six displayed equations use native MathML fractions/radicals rather than images.

## Rebuild

Run `python tools/fitness-build/import_book.py <absolute-source-pdf-path>`.
The exact source SHA-256 is checked before any processing. The source PDF and
QA renders stay private. `native_import.py` builds the corpus;
`source_text.py` contains shared extraction/wrap-normalization helpers.

The importer reads the complete source, preserves every retained source line
and records one native occurrence per line, including captions, notes, reference
lists, table cells and diagram-label descriptions. Six manually source-checked
MathML expressions retain their source-line mappings and are checked against
source alphanumeric character counts. The original spelling `employess` in the
p.208 inception-rate formula is retained. PDF ligatures and control artifacts
are normalized without changing the original letters or numbers.

Native table cells derive from the actual printed per-column horizontal rules.
Filled thin rectangles are included as rules. Rowspans/colspans follow source
geometry; empty cells remain empty. The four landscape table pages in Chapter
22 are rotated upright before reconstruction. The Chapter 32 bookmark is
corrected from the PDF's erroneous p.51 to actual PDF p.745. The title and notes
of each continued object remain grouped in one quick-view entry.

## Validate

- `node tools/run-tests.cjs` checks native-only rendering, all 883 pages and
  38,521 retained source lines, table/Box structure, mathematical notation,
  continuation pages, captions and existing website behavior.
- `python tools/fitness-build/browser_check.py` checks all chapters, pages and
  quick views at desktop/mobile widths in Chromium. It compares each source
  line's original table cell with the browser's expanded rowspan/colspan matrix.
- `python tools/fitness-build/browser_check.py --engines firefox,webkit --sample-objects`
  checks every chapter/page and each object type in Firefox and WebKit.

The browser checks use the actual loader and study dropdown, exercise search,
page jumps across chapter boundaries, figure zoom, copying and LaDou isolation.
Source/cell audits and screenshots are stored in `.local/fitness-native/`.
Preferences and annotations have independent `scholar-fitness-native-*` keys;
older image-reader annotations are left untouched instead of applying invalid
text offsets to the new HTML.

Stage public assets before running `tools/build-public.py`. Keep source PDFs,
private audit files and Python caches out of Git. Only genuine artwork belongs
in `fitness/assets/`; do not restore the removed `fitness/pages/` directory.
