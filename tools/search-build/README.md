# 全站搜尋索引

`search/index.json` is built from the published reader data (法規、指引、健檢指引、AMA、LaDou、Fitness for Work).
Rebuild after any of those change:

    python3 tools/search-build/build.py

Only headings, table/figure labels and captions, and the first 140 characters of each law article are indexed.
