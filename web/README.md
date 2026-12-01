# Download page and browser installer

What serves the zips of `tools/build_world.sh`: nginx in a container, with https and one
bandwidth cap shared by all downloads.

```
src/pages/download.ts     the list of maps, read from maps/report.tsv
src/pages/install.ts      the installer: copies a map onto the device from the browser
src/lib/                  zip, checksums, packages.xml, the device, installing; no DOM
src/ui/, src/i18n/        what both pages share, and their words in German and English
src/data/countries.json   the firmware's country table, from rust/src/chart.rs
test/                     the installer against a Teasi in memory (Vitest)
nginx.conf                https, /maps/ from the build output
shape.sh                  caps what the container sends (cake, RATE=10mbit)
reload.sh                 reloads nginx daily, for the renewed certificate
```

TypeScript, built with [Rsbuild](https://rsbuild.rs) into `dist/`; the pages are drawn with
lit-html, no framework. Node 24:

```bash
npm ci
npm run dev        # http://localhost:3000, the maps come from the real server
npm test           # Vitest
npm run check      # tsc and Biome
npm run build      # dist/
npm run countries  # src/data/countries.json again after COUNTRIES in chart.rs changed
```

The pages follow the browser's language, German or English, and the reader can switch;
country names come from `Intl.DisplayNames` by the ISO code in the table. Put the output of
`build_world.sh` (report.tsv and the continent folders) into `./maps`, your domain into
`nginx.conf` and the certificate's directory into `compose.yaml`, then
`docker compose up -d --build`: the image builds the pages itself. A server that already
serves a folder can take the contents of `dist/` instead.

The installer needs Chrome or Edge (File System Access API) and https. It reads the zip's
directory with one range request, then each map file by its offset: written straight onto
the device and checked against its CRC. It deletes the older files of the same country and
puts the new files into `BikeNav/packages.xml` where an original map was listed, also when
Remove had taken its entries out before: the country's `<content>` stays, and the entries go
back into it. A country the device never had gets a `<content>` of its own (id from 9000000)
in the first Map package, which Remove takes out again: the TAHUNA Tool calls every file in
`Map/Countries` that `packages.xml` does not list unknown and wants to delete all maps.
A `packages.xml` without a Map package (a Teasi PRO set up from a Teasi One2 card has only
Software and Basemap) gets one behind the last package, named and numbered after the Basemap
package (`Teasi One2 Basemap Update` 13 → `Teasi One2 Map Update` 14, as 6 → 7 on a PRO);
its release id 9000000 marks it as ours, and Remove takes it out with its last `<content>`.
Remove takes out only the entries of an original country; the first change, by either, keeps
the old file as `packages.orig.xml`. Files in `Map/Countries` that `packages.xml` does not
list (left by an install that did not finish, or written by an older installer) are shown
when the device is chosen: a complete map can be added to `packages.xml`, the rest removed.
Files under the prefix older zips had (`CzechRepublic` instead of `Czech_Republic`, see
`COUNTRIES` in `rust/src/chart.rs`) count as the same country, so installing the map again
replaces them. Without a server it works too: a zip
downloaded beforehand can be picked from the disk.

Big countries take a while behind the shaper, so it holds a wake lock while the tab is in front,
and when the connection breaks — or the computer went to sleep anyway — it goes on from the
last byte with another range request (`If-Range` with the ETag, so a zip replaced meanwhile
is noticed). The files that are complete are remembered in `localStorage`; choosing the same
map again after the tab was closed goes on with the next file. `npm test` runs all of this
against an in-memory device, a zip it makes itself and a connection that keeps breaking.

`packages.xml` is read into a tree that keeps every byte (`src/lib/xml.ts`): what the
installer does not touch is written back as it was, line endings included, so the device
and the TAHUNA Tool see no more change than the entries of the map at hand.
