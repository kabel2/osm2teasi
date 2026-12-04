# Maps for the 2016 software

Some Teasi PRO devices still run the 2016 software (bikenav.exe svn 14885,
software version 3484). The maps in this repository are written for the 2021
software (svn 26268). This file lists everything that differs for the old one.

## How this was found

Both bikenav.exe were decompiled completely with Ghidra. Every function that
reads map data was then paired with its counterpart and compared line by
line: chart loader, tile head, the record readers A/B/C/D, routing, address
search, POIs and terrain. Tables that matter were read directly out of both
binaries.

## What differs (and what `teasi oldsw` does about it)

| what | 2016 software | 2021 software | in the file |
|---|---|---|---|
| format version (magic, bytes 0–3) | must be **0x1B61** (`FUN_0038bbac`) | must be 0x1B62 (`FUN_003f282c`) | `--magic` sets 0x1B61. Neither the MAC nor the packages.xml MD5 covers it, so the installer can patch it in place |
| routing graph: node position | read **only** from node word `[0]` bits 20–22 (x) and 23–25 (y), 1/8 of the 8×8 cell (`FUN_00368ec8`, `FUN_003683f8`, `FUN_0036a9a0`, `FUN_0036e790`) | read only from node word `[1]`; bits 20–25 of `[0]` are masked away everywhere | `teasi osm` writes both since 2026-12-04 (`layers::b_node_old_pos`); `oldsw` adds them to older files. Without them the old router sees every node at its cell's corner and never finishes a route |
| POI types | 71 (0x00–0x46), same names and order | 75 (adds 0x47 conti_services, 0x48 landmark, 0x49 museum, 0x4a zoo) | `oldsw` remaps 0x48 → 0x46 (also `poitype_landmark`), 0x49/0x4a → 0x09 (important tourist attraction), drops 0x47 (`layers::poi_type_old`). Unmapped they are just invisible on the old device |
| country codes | < 0x9e | < 0x153 | nothing to convert; countries with a higher code cannot be shown |
| memory | all map buffers come out of one fixed 89 MB area (`FUN_001bb6e4`, 0x5500000), sized from the header maxima of all loaded files (`FUN_00387600`, `FUN_00386310`): routing cache 7 × max(header 0x64, 4.2 MB), D/C/A caches 4 × their maxima, 9.6 MB for the route search | one shared allocator sized by the free memory | `--magic` caps header 0x64 at 0x401640 (4.2 MB, `chart::OLD_B_CACHE`). The routing cache is an LRU cache that evicts and compacts (`FUN_0021efd4`), so larger cells still load. Germany has cells up to 7.9 MB (Berlin, Munich, Hamburg, the Ruhr): uncapped, the cache alone takes 55 MB and the route search no longer fits |

The new node bits are harmless for the 2021 software, so the street layer is
the same file for both, except the magic. The POI remap is only for the old
software: on the new one 0x48–0x4a have their own icons and filters.

## What is the same (no change needed)

- Header layout, MAC and device binding (the old check also rebinds generic
  files), tile directory, tile head, PC1 and LZMA.
- Record containers A, C, C-osmpoint and D: same heads, element sizes,
  transposition, string areas and the 512-unit line margin.
- Routing graph container, edge words (length, class, flags, cost-factor index
  with the same 16-value table, ascent, target), left-turn list, extra entries.
  Engine differences only change route choice: left turn 200,000 instead of
  90,000, no class-change and steps penalty, heuristic weight 170 instead of
  90 and no latitude correction, a weight escalation above 150,000 open nodes.
- Address search (ta): index header, nodes, hits, house numbers. The old
  software ignores the file name (the new one needs `_ta.v`) and has no
  0xFFFFFFFF long node header for nodes with 256 or more children, which our
  indexes never contain. Its street-list buffers are about 20 % smaller, so
  very large cities can end up with a truncated street list.
  Multilingual names: the old one does not skip a space after the language
  tag and falls back to the first variant (the new one to ENG); `teasi osm`
  writes no spaces and the local name first.
- Terrain: identical cell tables, JPEG and JPEG2000 decoders (the same library
  builds) and the same height formula (`/6` constant 0x2AAAAAAB in both). The
  new software also has a DEM lookup in the coarser levels, the old one only
  reads the 8×8 table, which is the only one the files fill.
- POI records: same a5 layout, same search rings and caps. The old software
  has no per-type minimum zoom, and landmark (0x46) is off by default in its
  category settings.

## Installing on an old device

The web installer reads the format out of `BikeNav/Program/bikenav.exe`
(`web/src/lib/device.ts`, `formatOf`: the highest `mov rd, #0x1b00` /
`orr rX, rd, #0x5a..0x6f` pair; 0x1B61 in the 2016 software, 0x1B62 in the
2021 one). For an older software it installs nothing and asks the user to get
in touch instead. By hand:

1. `teasi oldsw <file> <out> --magic` for the street layer (node bits for
   files built before 2026-12-04, routing cache size) and the POI layer
   (types); every other layer needs only the magic.
2. Put the new MD5 (1 KB from 0x44 plus the last KB, `chart::package_md5`)
   and size into `packages.xml`.

The map then runs only on the old software. After a software update to the
2021 version it has to be installed again.
