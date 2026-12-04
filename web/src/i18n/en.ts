import { html } from 'lit-html';
import type { Event } from '../lib/device.ts';

// a line of the log under an install or a removal
export type LogLine = Event | { what: 'failed'; why: string };

// The words of both pages.  de.ts has to have every one of them, with the
// same parameters; the type of this object makes sure it does.
export const en = {
  langName: 'English',

  // both pages
  filter: 'Filter, e.g. germany',
  loading: 'Loading…',
  nothingMatches: 'Nothing matches.',
  noMaps: 'No maps yet.',
  listFailed: 'Could not load the list.',
  allFiles: 'All files',
  credits: html`Map data © OpenStreetMap contributors, ODbL 1.0. Elevation: Copernicus DEM GLO-90. Built
    with <a href="https://github.com/kabel2/osm2teasi">osm2teasi</a>, which also builds maps yourself. Not
    affiliated with the maker of the Teasi.`,
  continents: {
    africa: 'Africa',
    asia: 'Asia',
    'australia-oceania': 'Australia and Oceania',
    'central-america': 'Central America',
    europe: 'Europe',
    'north-america': 'North America',
    russia: 'Russia',
    'south-america': 'South America',
  } as Record<string, string>,

  // the download page
  downloadTitle: 'Teasi Maps',
  downloadHeading: 'Teasi maps from OpenStreetMap',
  downloadIntro: `Maps for the Teasi PRO bike navigator, one zip per country or region: street map,
    address search, POIs, routing and elevation.`,
  howTo: 'How to install',
  useInstaller: html`<b>The easy way:</b> the <a href="/install/">installer</a> puts a map onto the Teasi
    straight from Chrome or Edge: choose the Teasi drive, pick a map, done. It deletes the old map of that
    country and fixes <code>BikeNav/packages.xml</code>, which the Teasi and the TAHUNA Tool check.`,
  byHand: 'By hand, without the installer:',
  byHandSteps: [
    'Connect the Teasi by USB and confirm the connection on its display.',
    html`Delete the old map of the same country from <code>BikeNav/Map/Countries/</code>, then unzip the
      download and copy every <code>*.v2026…</code> file there.`,
    html`<code>BikeNav/packages.xml</code> does not list the new files. The Teasi uses them anyway, but for
      Denmark, Germany, Norway and Sweden it warns “Karten nicht korrekt installiert” at startup, and the
      TAHUNA Tool calls the files unknown and offers to delete <i>all</i> maps: do not say OK there. The
      installer can add files that are already on the device to <code>packages.xml</code>.`,
  ],
  batches: (list: string) => html`The maps run on devices from the 19 production batches (2013–2019) that
    share the built-in key, i.e. whose serial number starts with one of <code>${list}</code>, and only for
    countries the device is licensed for. Each zip has a README with details and checksums. All downloads
    share a capped bandwidth, so a big country takes a while.`,
  maps: 'Maps',
  download: 'Download',

  // the installer
  installTitle: 'Teasi Map Installer',
  installHeading: 'Teasi map installer',
  installIntro: html`Puts a map from OpenStreetMap onto a Teasi PRO straight from the browser: it deletes the
    old map of that country, writes the new files while they download, and fixes the entries in
    <code>BikeNav/packages.xml</code> so the device does not complain at startup.`,
  noSupport: `This browser cannot write to a drive. Use Chrome, Edge or another Chromium-based browser on a
    computer (not on a phone).`,
  step1: '1. Connect the Teasi',
  step1Text: html`Connect it by USB, confirm the connection on its display, then choose the Teasi drive (or
    its <code>BikeNav</code> folder) and allow editing.`,
  pick: 'Choose the Teasi…',
  step2: '2. Choose a map',
  ownZip: 'Or install a zip you downloaded already:',
  step3: '3. Install',
  nothingRunning: 'Nothing running.',
  installFooter: html`A big country takes a while, all downloads share a capped bandwidth. Keep this tab open
    and in front until it says done (then the computer does not go to sleep, but closing the lid still sends
    it). If the connection breaks or the computer sleeps, it goes on by itself once it is back; if the tab was
    closed, choose the same map again and it goes on with the next file. Then eject the drive before you
    unplug the Teasi.`,
  downloadPage: 'Download page',

  // the device
  serial: (s: string) => `serial ${s}`,
  supported: 'supported',
  unsupported: 'serial batch not in the list, the maps will not open on it',
  oldSoftware: html`This Teasi runs older device software. The maps here are made for the 2021 software
    and will not open on it (the Teasi then says the maps are not installed correctly). Please get in touch
    at <a href="mailto:marius1692@web.de">marius1692@web.de</a>.`,
  noMapsOnDevice: 'No maps on the device.',
  remove: 'Remove',
  install: 'Install',
  unlistedHeading: 'Files that packages.xml does not list.',
  unlistedText: `The Teasi ignores them, but the TAHUNA Tool calls them unknown and offers to delete all maps:
    do not say OK there.`,
  notMapFiles: 'not map files',
  unfinished: (broken: number, all: number) =>
    `install did not finish (${broken} of ${all} files empty), install it again to go on`,
  complete: (n: number) => (n === 1 ? '1 file, complete' : `${n} files, complete`),
  addToPackages: 'Add to packages.xml',
  noBikeNav: 'No BikeNav folder here: choose the Teasi drive or its BikeNav folder.',
  noCountries: 'BikeNav/Map/Countries is missing.',

  // removing and adding
  confirmRemove: (what: string) => `Remove the map ${what} from the Teasi?`,
  confirmDrop: (what: string) => `Remove ${what} from the Teasi?`,
  confirmRegister: (what: string) => `Add ${what} to BikeNav/packages.xml?`,
  removed: (what: string) => `Removed ${what}.`,
  added: (what: string) => `Added ${what}.`,

  // installing
  chooseTeasiFirst: 'Choose the Teasi first (step 1).',
  noMapFiles: (label: string) => `${label} has no Teasi map files`,
  noRange: 'the server did not answer the range request',
  changed: 'the map on the server changed meanwhile',
  http: (status: number) => `the server answered HTTP ${status}`,
  confirmInstall: (what: string, size: string) => `Install ${what} (${size}) on the Teasi?`,
  confirmContinue: (what: string, kept: number, all: number, left: string) =>
    `Continue installing ${what}: ${kept} of ${all} files are on the Teasi already, ${left} to go.`,
  confirmDeletes: (files: string) => `This deletes the map that is there now:\n${files}`,
  confirmPackages:
    'The entries in packages.xml are updated; the first time, the original is kept as BikeNav/packages.orig.xml.',
  installing: (what: string) => html`Installing <b>${what}</b>…`,
  progress: (got: string, need: string) => `${got} of ${need}`,
  rate: (mbit: string, left: string) => ` · ${mbit} Mbit/s · ${left} left`,
  lost: (why: string, s: number) => `Connection lost (${why}), trying again in ${s} s…`,
  noConnection: (why: string) => `no connection for an hour (${why})`,
  awake: 'This computer is kept awake while this tab is in front.',
  cannotStayAwake: 'This browser cannot keep the computer awake: stop it from sleeping yourself.',
  stillWriting: 'The map is still being written.',
  done: (time: string) => `Done in ${time}. Eject the drive, unplug the Teasi and start it.`,
  failed: (why: string) => `Failed: ${why}.`,
  startOver: 'Choose the map again to start over.',
  goOn: `Choose the same map again and it goes on where it stopped; if the drive is full, remove another map
    above first.`,
  log: (e: LogLine): string => {
    switch (e.what) {
      case 'kept':
        return 'kept the original as BikeNav/packages.orig.xml';
      case 'deleted':
        return `deleted ${e.name}`;
      case 'already':
        return `already there: ${e.name}`;
      case 'wrote':
        return `wrote ${e.name}`;
      case 'packages':
        return `packages.xml: ${e.changed} entries updated, ${e.added} added, ${e.removed} removed`;
      case 'failed':
        return `failed: ${e.why}`;
    }
  },
  minutes: (n: number) => `${n} min`,
  seconds: (n: number) => `${n} s`,
};

export type Words = typeof en;
