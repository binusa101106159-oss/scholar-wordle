# LaDou Appendix A import

## Fifth chapter batch (chapters 21–25)

`import_batch05.py <folder>` imports all 119 source pages: 17 native-text tables
and five original figures. All 4,412 valid body lines match the imported text;
no source body fragments were discarded. All source pages, captions and references
were read and visually reviewed. Chapter 22 p.12 is genuinely blank and retains
its page target. Figure 24–3 and Figure 25–1 join captions and artwork across pp.2–3.
Tables 21–2 and 21–3 use semantic nested-category rows to preserve value alignment.
Table 22–1 keeps grouped headings, its NSAID footnote and attribution inside the
quick-view object. The smaller subsection headings in Chapters 24 and 25 are
recognized by their verified source fonts. No images were externally reconstructed.
`batch05-browser.py` exercises all 119 page targets and 22 objects in Chromium,
Firefox and WebKit at desktop/mobile widths, including image decoding, word/page
search and overflow. Page-number focus locks out scroll-position updates before
typing begins, including WebKit; blur restores normal position tracking.
The existing Appendix A desktop/mobile reader regression also passes. Firebase
is blocked for these public-reader tests.

## Fourth chapter batch (chapters 16–20)

`import_batch04.py <folder>` imports all 114 source pages: 28 normal-text tables,
19 numbered figures and 19 original image panels. All 3,872 valid body lines
match the rendered text after whitespace normalization. Only three sparse
superimposed glyphs on Chapter 19 p.30 are omitted; the intact line is retained.
All 114 original pages were read and visually reviewed, including references.
Table 16–1 joins pp.1–2. Test/result pairs in Table 16–3 and the paired
antigen/exposure/syndrome entries in Table 19–4 use semantic rows and shared
cells. Table 20–3 retains its two-level header and footnote without swallowing
subsequent body paragraphs. Source lists stay lists; no clinical data is inferred.
`batch04-browser.py` checks every page, all 47 objects, original image decoding,
word/page search and overflow in Chromium/Firefox/WebKit at 1440px and 390px.
Public-reader checks deliberately block Firebase; account sign-in is not tested.

## Third chapter batch (chapters 11–15)

`python tools/ladou-build/import_batch03.py <folder>` imports the five supplied
PDFs (18, 20, 39, 15 and 46 pages): 138 pages, 23 tables, 27 numbered figures
with 28 original image panels. Every source page was read and visually reviewed.
All 4,737 valid body lines match the resulting HTML after whitespace normalization.
The two sparse duplicate glyphs `p` / `yp` in Chapter 15 p.31 overlap the intact
Trichosporon / Summer-type cells; only these duplicates are omitted.
Chapter 14 p.15 is blank in the source and retains its page target and blank flag.

All table regions use the original vector borders to align normal selectable
text. This avoids false margin columns in the PDF table detector. Table 14–1
joins pp.1–3; Tables 15–3, 15–5 and 15–6 each join three pages with their category
cells intact. The borderless noise/exposure tables use one semantic row per
paired entry. Original blank cells, numeric signs, superscripts, captions and
source notes are preserved. Figure 15–8 combines both panels from pp.26–27 with
the full caption on p.25. No images are reconstructed or fetched externally.

`batch03-browser.py` exercises all 138 page targets and all 50 quick-view objects
in Chromium, Firefox and WebKit, at 1440px and 390px: image decode, complete
captions, word/page search, popup controls and overflow. Screenshots wait for
image decoding and paint, not only network completion. Public-reader tests
block Firebase deliberately and do not validate account sign-in.

## Second chapter batch (chapters 6–10)

`python tools/ladou-build/import_batch02.py <folder>` imports the five supplied
PDFs (41, 3, 35, 37 and 17 pages): 133 source pages, 20 native table objects,
32 numbered figure objects and eight original equation images. All 4,122 visible
body lines match the imported HTML after whitespace normalization. Original
chapter front matter is consolidated into each reader header. Access/download
banners and IP addresses are excluded. No external reconstruction was used.

All 133 rendered source pages were reviewed. Captions and figure panels can span
several source pages: e.g. Figure 6–10 has two panels and Figure 8–2 has four.
Figure 6–18 uses the intact 895×532 source JPEG rather than its duplicated/cropped
526px PDF tile. Empty printed pages after moving a figure retain their page
targets and links to the complete object; they are not described as missing.

Table 9–8 combines four illustrated pages into 18 content/group rows, with its
eight original images inside the corresponding cells. Tables 10–1 and 10–2 keep
their continued rows; the Fish oil row on pp.15–16 is joined column by column.
One-column diagnostic tables remain indented native text. Table 6–3 retains its
three aligned numeric lines per cell. Footnotes stay in the quick-view objects.
Chapter 9 p.30 has 18 sparse duplicate glyph fragments superimposed on the intact
"restore function..." sentence; only the duplicates are omitted. Typography-only
spacing fixes include `heightwhen` → `height when` and `I n` → `In`.

Long quick-view captions stay complete below the image in the scrollable body,
so mobile controls remain visible. `batch02-browser.py` checks all 133 page
targets and all 52 objects, image loading, long captions, word/page search and
mobile overflow in Chromium/Firefox/WebKit. Existing Appendix and first-five
chapter browser scripts cover regression paths. Public-reader browser tests
block Firebase requests deliberately and do not validate authenticated sessions.
Source PDFs, contact sheets, SHA-checked rebuild caches and audit logs remain
private in Downloads or `.local/`; only content JSON and used artwork publish.

## First chapter batch (chapters 1–5)

`python tools/ladou-build/import_chapters.py <folder>` imports the five exactly
named user files. This batch adds 41 source pages (including the blank printed
tail page 6 in Chapter 1), 82 headings, four tables and one original figure.
All 1,447 visible body lines are matched against the generated HTML. No missing
formula or spinner was found in this batch. Figure 2–1 has its source caption
on PDF p.1 and its image on p.2; the reader places the complete original image
with that caption and records both source pages. Table 2–1 is a one-column
questionnaire, so it is transcribed as indented paragraphs, not an empty grid.

The chapter selector stays compact rather than adding one sidebar card per
chapter. Page targets derive from each chapter's IDs; reading positions and
highlights are isolated by chapter. Storage still uses the existing account
store: guest state is memory-only and resets on reload. This change adds no
patient disk cache or authentication changes.

`python tools/ladou-build/batch-browser.py` verifies all five chapters in three
engines at desktop/mobile sizes, all new objects, chapter word/page search,
separate marks and reading positions, and clean guest reload. Private source
PDFs, contact sheets and audit logs remain under `.local/` or Downloads.

Scope: the user-supplied `Appendix A Biostatistics & Epidemiology.pdf`, LaDou 6e,
30 consecutive PDF pages. Original PDF is private input, never a public asset.

## Build

Run `python tools/ladou-build/import_appendix.py <source.pdf>` with PyMuPDF.
The importer produces a content-hashed chapter JSON, a catalogue and original
image assets. No dependency changes or changes to existing AMA data are needed.
The reader uses a separate `scholar-ladou-*` storage namespace and lazy-loads only
when 職專 → LaDou is selected. Future chapter entries can be added to the catalogue.

## Completeness

- 30 pages; 49 navigable headings.
- 17 native tables (numbered A–1 through A–6 plus 11 unnumbered study/example grids).
- Four original figures A–1 through A–4, each with its full source caption.
- 31 unique original figure/equation assets; no spinner images exported.
- Retain references on both PDF pages 17 and 30 and all original example numbers.
- A source-line audit matched all 1,261 visible body lines, ignoring whitespace,
  trailing caption periods and soft-hyphen encoding. Front matter is consolidated
  into one chapter header. Repeated access/download/IP banners are excluded.
- Table A–1's worked calculations are also included in its quick-view popup.
  The paired t-test table popup includes its PDF-page-13 continuation.

## Eight explicitly sourced repairs

The supplied PDF contains eight frozen loading spinners. These are not inferred
from statistical knowledge. They were compared visually with the same numbered
tables in the original LaDou 4e scan preserved by CDC/NIOSH:

https://stacks.cdc.gov/view/cdc/189249

https://stacks.cdc.gov/view/cdc/189249/cdc_189249_DS1.pdf

- PDF p.4 / Table A–1: mean expression, median expression, missing plus sign.
  Cross-reference: LaDou 4e printed p.790 / scan p.2.
- PDF p.18 / Table A–2: four mortality-rate expressions.
  Cross-reference: printed p.801 / scan p.13.
- PDF p.24 / Table A–5: Exposure Yes/No labels.
  Cross-reference: printed p.805 / scan p.17.

These additions have expandable source notes. The 6e publisher preview does not
provide these full tables anonymously; do not describe this as an exact 6e-image
recovery. Table A–2's infant mortality expression uses ×1000, but its original
example prints “100,000 live births”. Keep the original example and visibly flag
the unit conflict instead of silently changing it.

## Validation

`node tools/run-tests.cjs` runs the shared suite, including the new corpus checks.
`python tools/ladou-build/browser.py` exercises the actual app loader in Chromium,
Firefox and WebKit at 1440px and 390px: word/page search, selection highlights,
scrolling, settings, tab round-trips, clipboard, original image decode, and all
21 table/figure popups. `--url <site>` repeats against the deployment. Auth is
blocked in this isolated public-reader test; this does not validate owner login.

Stage intended public files before `python tools/build-public.py`: that publisher
copies tracked files only. Never stage `.local/`, the source PDFs or screenshots.


## Chapters 26–30 (batch 06)

`python tools/ladou-build/import_batch06.py <source-folder>` imports the five
reviewed source PDFs: 15, 16, 18, 31 and 56 pages (136 pages total). The source
PDFs and SHA-checked extraction caches stay private.

- Retain all 19 numbered tables and 12 original image assets: six numbered
  figures and six unnumbered chemical structure/reaction diagrams.
- Join the cross-page captions for Figures 26–1 and 27–2, Tables 27–3 and 28–4.
- Table 27–2 joins its p.6 occupation continuation to the correct p.5 cell.
- Table 28–2 retains all 78 entries and its p.7–8 source note and URL.
- Table 28–3 reconstructs three independent row-spanning column headings and
  the three-column sample-size heading; the PDF detector merges those headings.
- Preserve blank outcome cells and each X in Table 28–4. Table 29–8 aligns every
  welding hazard/effect pair in its own row rather than independently wrapped lists.
- Attach all table abbreviation notes and source footnotes to their quick views.
- Normalize only the broken spacing of verified Chapter 30 small-cap headings.
  Omit one geometrically duplicated, unpunctuated printer overlay on p.29, retaining
  the complete punctuated source line. No clinical wording or values are corrected.
- Source audit: all 4,998 valid body lines matched; zero unmatched lines and zero
  discarded clipped fragments. Every original body image is assigned exactly once.

`python tools/ladou-build/batch06-browser.py` checks the real app in Chromium,
Firefox and WebKit at desktop/mobile widths: all 136 page targets, all 31 object
popups, original image decoding, overflow, chapter word search and page jumps.
The short original reaction image on p.30 is checked at its actual dimensions,
without adding artificial empty space. `--url <site>` repeats on the deployment.


## Chapters 31–35 (batch 07)

`python tools/ladou-build/import_batch07.py <source-folder>` imports the reviewed
47/25/76/8/8-page PDFs (164 pages). Preserve all 31 tables and 14 original image
assets; Chapter 31 p.47 is an original blank page with a retained page target.
Original PDFs, source caches, per-cell audit and screenshots stay private.

- Build native cells from clipped source vector borders, including merged headers.
  Never flatten a category label across nonempty hazard cells.
- Join Table 31–1's Aliphatic/Hydrocarbons category and the F-113 name/CAS split;
  retain notes through p.9. Table 31–4's synonym resumes in its p.29 cell.
- Table 32–2 is a list laid out in two columns, not a table of paired attributes.
- Tables 33–1, 33–13 and 35–1 resume their correct records across pages; all other
  continuation rows, original blanks and source notes remain assigned by geometry.
- Table 33–12 explicitly spans the parasympathetic/muscarinic and CNS/brain labels.
  Table 35–1 preserves the source bullet items in semantic lists.
- Source audit matches all 7,625 valid body lines, with no discarded fragments.
  Every original body image is assigned exactly once and retains its source bytes.

Table 33–4, PDF p.8, originally has four blank oral LD50 cells and a blank inhalation
Category IV cell. Reconstruct these from 40 CFR 156.62 (2020), printed p.73:
https://www.govinfo.gov/content/pkg/CFR-2020-title40-vol26/pdf/CFR-2020-title40-vol26-sec156-62.pdf
Oral: ≤50 / >50–500 / >500–5000 / >5000 mg/kg; inhalation IV: >20 mg/L.
Correct the original inhalation LD50 label to LC50. Count five cell repairs and one
label correction. An expandable note distinguishes these additions from source
PDF text and discloses the source's mixture of CFR and the July 2014 EPA Label
Review Manual's differing inhalation, dermal and eye-effect thresholds:
https://www.epa.gov/sites/default/files/2015-03/documents/chap-07-jul-2014.pdf
Do not silently replace other nonempty historical book cells or claim exact 6e
asset recovery. No other clinical wording or numeric values are corrected.

`python tools/ladou-build/batch07-browser.py` exercises all 164 page targets and
45 quick views in Chromium/Firefox/WebKit at 1440/390px. Chromium scrolls every
table cell into view, including horizontal mobile overflow and continuation rows.
Also check source image decode, full captions, chapter search and page jump inputs.
`--url <site>` repeats against the deployment. These public reader tests block
authentication and do not validate account login or private cloud data.


## Chapters 36–40 (batch 08)

`python tools/ladou-build/import_batch08.py <source-folder>` imports the fully
reviewed 15/8/8/12/17-page source PDFs (60 pages). All 1,902 body lines match;
no clipped fragments, duplicates, clinical wording or numeric values are removed.
Original PDFs, source caches, source contact sheets and browser captures stay private.

- Preserve seven native tables, eleven numbered figures and all original image bytes.
- Join cross-page captions/artwork for Figure 39–1 and Figures 40–4, 40–7,
  40–8, 40–9 and 40–10. Retain every original page target.
- Preserve source bullets and their wrapped continuations, including the twenty
  fatigue symptoms and thirty-three Haddon matrix entries in their original cells.
- Table 38–1 retains its five complete A–E paragraphs, not individual PDF lines.
- Table 39–1 retains fourteen administrative entries, sixteen hazard-control entries,
  the two final blank administrative cells, the original a note, and the unexplained
  b marker. The user requested verbatim retention; do not invent a b explanation.
- The unnumbered three-column sampling-media table on Chapter 40 p.7 is available
  in quick view using its page label; no book table number is fabricated.

`python tools/ladou-build/batch08-browser.py` exercises all sixty page targets and
all eighteen quick views in Chromium, Firefox and WebKit at 1440/390px. Verify
image decoding, complete captions, table-cell scrolling, overflow, word search,
page jumps and typing in the page field. `--url <site>` repeats on deployment.
These public-reader checks block authentication and do not validate account login.


## Chapters 41–45 (batch 09)

`python tools/ladou-build/import_batch09.py <source-folder>` imports the completely
reviewed 14/10/23/26/18-page PDFs (91 pages). All 4,058 valid body lines match;
there are no discarded fragments or duplicate overlays and no clinical additions.
Original PDFs, source caches, contact sheets and browser captures stay private.

- Retain 23 native tables (18 numbered and five unnumbered) and eleven original
  figures, including the full-height certificate, report and welcome-home letter.
- Preserve Chapter 43 pp.22–23 as original blank source page targets; references
  end on p.21. Chapter 43 uses a different source text scale, handled explicitly.
- Join split captions and artwork for Figures 41–1/2/3 and 43–2. Figure 45–6 keeps
  its source asterisk note. Every original image retains its original bytes.
- Table 42–2 reconnects the benzene questionnaire and testing-frequency cells.
- Table 43–1 reconnects the clipped arsenic comment. Table 43–3 retains 126 rows,
  all original blank values, and footnotes a–g through p.14; reconnect the mercury
  urine unit/comment and PCB category comment. Table 43–4 reconnects its WA
  continuation and keeps its p.19 note. Its columns reflow at equal readable widths.
- Keep Table 45–1's merged disaster header, all 22 hazard rows, original x positions
  and notes a–c. Table 45–2 retains all three phases and their source bullet lists.
- Retain numbered and unnumbered chemical/biological tables, superscripts and dose
  units. Reflow vertical MILD/MODERATE/SEVERE labels as normal words; keep clinical
  findings and action statements as separate readable paragraphs.
- Preserve source diagnosis and case-example boxes as native, searchable text.

`python tools/ladou-build/batch09-browser.py` tests all 91 page targets and all 34
quick views in Chromium, Firefox and WebKit at 1440/390px, including full table-cell
scroll coverage, the bottom of every image, image decode, overflow, word search,
page jumping and preservation of page-number input while scrolling. `--url <site>`
repeats on deployment. Authentication is blocked in these public-reader checks.


## Chapters 46–50 (batch 10)

`python tools/ladou-build/import_batch10.py <source-folder>` imports the completely
read and visually reviewed 11/13/8/20/10-page PDFs (62 pages). All 2,259 valid body
lines match, with no discarded fragments, duplicate overlays or clinical additions.
Source PDFs, caches and contact sheets remain private.

- Preserve Chapter 46 p.11 as an original blank page; its references end on p.10.
- Retain all three native tables and ten original image assets, byte for byte.
- Table 48–1 joins pp.2–3, retaining all eighteen screening rows and the p.3 note.
- Figures 49–3/4/5 reconnect complete captions with next-page original artwork.
  Keep all original sources and captions, including the source's Figure 49–10
  date range and acronym; do not silently substitute editorial corrections.
- Table 49–1 retains all six exposure pathways and their corresponding columns.
- Table 50–1 retains all seven pollutant rows and its original abbreviation note.
  Separate distinct health effects into paragraphs while joining their wrapped
  continuations. Preserve printed numerical values and subscripts verbatim.
- Keep all section headings, including the unnumbered Heat stroke subsection,
  source greenhouse-gas box, and reference links.

`python tools/ladou-build/batch10-browser.py` checks every one of the 62 page
targets and thirteen quick views through the actual reader in Chromium, Firefox
and WebKit at 1440/390px. Check all table cells by scrolling, complete image
bottoms, decoded assets, overflow, word search, page jumps and page-field typing.
`--url <site>` repeats against deployment. These public-reader checks intentionally
block authentication and do not validate account login.


## Chapters 51–55 (batch 11)

`python tools/ladou-build/import_batch11.py <source-folder>` imports the completely
read and visually reviewed 16/25/14/9/18-page PDFs (82 pages). All 3,162 valid body
lines match; no source text is discarded or clinically supplemented. No source
PDFs or private source caches, contact sheets and browser captures are published.

- Retain 21 native tables, eight numbered figures, and two original inline equations.
- Retain all twenty comparison substances in Table 51–1 and all seven biological
  contaminants plus notes a–c in Table 51–2. Figures 51–1/2 join next-page artwork.
- Tables 52–1/3/4 preserve separate value/capability/chemical entries within each
  printed cell. Tables 52–5/6 retain all five/four independent items. Table 52–9
  preserves its two source bullet columns in column order. Keep all twenty ranked
  substances in Table 52–11 and all eleven treatment entries in Table 52–12.
- Table 53–1 retains the classification's indentation. Table 53–2 preserves separate
  guidelines and corresponding comments. Table 53–3 retains each contributing
  factor. Figure 53–1 retains its full next-page original diagram.
- Preserve Chapter 52's source section hierarchy and Chapter 54's smaller headings.
- Table 55–3 joins its p.4 caption, p.5 two-level header/17 endpoint rows and p.6
  legend and five footnotes, preserving signs, superscripts and merged header cells.
- Figure 55–2 is one complete original image painted across pp.9–10 in the PDF;
  publish its identical original bytes once per figure, not two duplicate panels.
- Retain both DBCP equation images, at their native width, in their pp.14/15 narrative
  positions. Preserve historical source values, nomenclature and references verbatim.

`python tools/ladou-build/batch11-browser.py` exercises all 82 source page targets,
29 quick views, every table cell via scrolling, every image bottom and both inline
equations in Chromium, Firefox and WebKit at 1440/390px. Also check image decoding,
overflow, word search, page jumping and page-number input while scrolling.
`--url <site>` repeats against deployment. Authentication is intentionally blocked
in these public-reader checks; they do not validate account login.
