import { html } from 'lit-html';
import type { LogLine, Words } from './en.ts';

export const de: Words = {
  langName: 'Deutsch',

  filter: 'Filtern, z. B. deutschland',
  loading: 'Lädt…',
  nothingMatches: 'Nichts gefunden.',
  noMaps: 'Noch keine Karten.',
  listFailed: 'Die Liste ließ sich nicht laden.',
  allFiles: 'Alle Dateien',
  credits: html`Kartendaten © OpenStreetMap-Mitwirkende, ODbL 1.0. Höhen: Copernicus DEM GLO-90. Gebaut mit
    <a href="https://github.com/kabel2/osm2teasi">osm2teasi</a>, damit lassen sich die Karten auch selbst
    bauen. Kein Angebot des Herstellers des Teasi.`,
  continents: {
    africa: 'Afrika',
    asia: 'Asien',
    'australia-oceania': 'Australien und Ozeanien',
    'central-america': 'Mittelamerika',
    europe: 'Europa',
    'north-america': 'Nordamerika',
    russia: 'Russland',
    'south-america': 'Südamerika',
  },

  downloadTitle: 'Teasi-Karten',
  downloadHeading: 'Teasi-Karten aus OpenStreetMap',
  downloadIntro: `Karten für das Fahrrad-Navi Teasi PRO, ein Zip pro Land oder Region: Straßenkarte,
    Adresssuche, POIs, Routing und Höhen.`,
  howTo: 'Installieren',
  useInstaller: html`<b>Am einfachsten:</b> Der <a href="/install/">Installer</a> spielt eine Karte direkt aus
    Chrome oder Edge auf das Teasi: Teasi-Laufwerk wählen, Karte aussuchen, fertig. Er löscht die alte Karte
    des Landes und trägt die neuen Dateien in <code>BikeNav/packages.xml</code> ein, die das Teasi und das
    TAHUNA Tool prüfen.`,
  byHand: 'Von Hand, ohne Installer:',
  byHandSteps: [
    'Das Teasi per USB anschließen und die Verbindung auf seinem Display bestätigen.',
    html`Die alte Karte desselben Landes aus <code>BikeNav/Map/Countries/</code> löschen, dann den Download
      entpacken und alle <code>*.v2026…</code>-Dateien dorthin kopieren.`,
    html`<code>BikeNav/packages.xml</code> kennt die neuen Dateien dann nicht. Das Teasi nutzt sie trotzdem,
      warnt aber bei Dänemark, Deutschland, Norwegen und Schweden beim Start „Karten nicht korrekt
      installiert“, und das TAHUNA Tool hält die Dateien für unbekannt und bietet an, <i>alle</i> Karten zu
      löschen: dort nicht OK sagen. Der Installer kann Dateien, die schon auf dem Gerät liegen, in
      <code>packages.xml</code> eintragen.`,
  ],
  batches: (list: string) => html`Die Karten laufen auf Geräten aus den 19 Produktionsserien (2013–2019), die
    den eingebauten Schlüssel teilen, also deren Seriennummer mit einer dieser Zahlen beginnt:
    <code>${list}</code>, und nur für Länder, für die das Gerät freigeschaltet ist. In jedem Zip liegt eine
    README mit Details und Prüfsummen. Alle Downloads teilen sich eine begrenzte Bandbreite, ein großes Land
    dauert also eine Weile.`,
  maps: 'Karten',
  download: 'Herunterladen',

  installTitle: 'Teasi-Karteninstaller',
  installHeading: 'Teasi-Karteninstaller',
  installIntro: html`Spielt eine Karte aus OpenStreetMap direkt aus dem Browser auf ein Teasi PRO: Er löscht
    die alte Karte des Landes, schreibt die neuen Dateien schon während des Downloads und korrigiert die
    Einträge in <code>BikeNav/packages.xml</code>, damit das Gerät beim Start nicht meckert.`,
  noSupport: `Dieser Browser kann nicht auf ein Laufwerk schreiben. Bitte Chrome, Edge oder einen anderen
    Chromium-Browser auf einem Computer nehmen (nicht auf dem Handy).`,
  step1: '1. Teasi anschließen',
  step1Text: html`Per USB anschließen, die Verbindung auf dem Display bestätigen, dann das Teasi-Laufwerk (oder
    seinen Ordner <code>BikeNav</code>) wählen und Bearbeiten erlauben.`,
  pick: 'Teasi wählen…',
  step2: '2. Karte wählen',
  ownZip: 'Oder ein schon heruntergeladenes Zip installieren:',
  step3: '3. Installieren',
  nothingRunning: 'Gerade läuft nichts.',
  installFooter: html`Ein großes Land dauert eine Weile, alle Downloads teilen sich eine begrenzte Bandbreite.
    Diesen Tab offen und im Vordergrund lassen, bis „Fertig“ dasteht (dann geht der Computer nicht in den
    Ruhezustand, Zuklappen schickt ihn aber trotzdem hinein). Bricht die Verbindung ab oder schläft der
    Computer, geht es von selbst weiter, sobald er wieder da ist; wurde der Tab geschlossen, dieselbe Karte
    noch einmal wählen, dann geht es mit der nächsten Datei weiter. Danach das Laufwerk auswerfen, bevor das
    Teasi abgesteckt wird.`,
  downloadPage: 'Download-Seite',

  serial: (s: string) => `Seriennummer ${s}`,
  supported: 'unterstützt',
  unsupported: 'Serie nicht in der Liste, die Karten lassen sich darauf nicht öffnen',
  oldSoftware: html`Auf diesem Teasi läuft eine ältere Gerätesoftware. Die Karten hier sind für die
    Software von 2021 gemacht und lassen sich darauf nicht öffnen (das Teasi meldet dann, die Karten seien
    nicht korrekt installiert). Bitte bei <a href="mailto:marius1692@web.de">marius1692@web.de</a> melden.`,
  noMapsOnDevice: 'Keine Karten auf dem Gerät.',
  remove: 'Entfernen',
  install: 'Installieren',
  unlistedHeading: 'Dateien, die packages.xml nicht kennt.',
  unlistedText: `Das Teasi ignoriert sie, aber das TAHUNA Tool hält sie für unbekannt und bietet an, alle
    Karten zu löschen: dort nicht OK sagen.`,
  notMapFiles: 'keine Kartendateien',
  unfinished: (broken: number, all: number) =>
    `Installation nicht fertig geworden (${broken} von ${all} Dateien leer), zum Weitermachen noch einmal installieren`,
  complete: (n: number) => (n === 1 ? '1 Datei, vollständig' : `${n} Dateien, vollständig`),
  addToPackages: 'In packages.xml eintragen',
  noBikeNav: 'Hier ist kein Ordner BikeNav: bitte das Teasi-Laufwerk oder seinen Ordner BikeNav wählen.',
  noCountries: 'BikeNav/Map/Countries fehlt.',

  confirmRemove: (what: string) => `Die Karte ${what} vom Teasi entfernen?`,
  confirmDrop: (what: string) => `${what} vom Teasi entfernen?`,
  confirmRegister: (what: string) => `${what} in BikeNav/packages.xml eintragen?`,
  removed: (what: string) => `${what} entfernt.`,
  added: (what: string) => `${what} eingetragen.`,

  chooseTeasiFirst: 'Bitte zuerst das Teasi wählen (Schritt 1).',
  noMapFiles: (label: string) => `${label} enthält keine Teasi-Kartendateien`,
  noRange: 'der Server hat die Range-Anfrage nicht beantwortet',
  changed: 'die Karte auf dem Server hat sich inzwischen geändert',
  http: (status: number) => `der Server antwortete mit HTTP ${status}`,
  confirmInstall: (what: string, size: string) => `${what} (${size}) auf das Teasi installieren?`,
  confirmContinue: (what: string, kept: number, all: number, left: string) =>
    `${what} weiter installieren: ${kept} von ${all} Dateien sind schon auf dem Teasi, noch ${left}.`,
  confirmDeletes: (files: string) => `Dabei wird die Karte gelöscht, die jetzt drauf ist:\n${files}`,
  confirmPackages:
    'Die Einträge in packages.xml werden angepasst; beim ersten Mal bleibt das Original als BikeNav/packages.orig.xml erhalten.',
  installing: (what: string) => html`<b>${what}</b> wird installiert…`,
  progress: (got: string, need: string) => `${got} von ${need}`,
  rate: (mbit: string, left: string) => ` · ${mbit} Mbit/s · noch ${left}`,
  lost: (why: string, s: number) => `Verbindung weg (${why}), neuer Versuch in ${s} s…`,
  noConnection: (why: string) => `seit einer Stunde keine Verbindung (${why})`,
  awake: 'Der Computer bleibt wach, solange dieser Tab im Vordergrund ist.',
  cannotStayAwake:
    'Dieser Browser kann den Computer nicht wach halten: den Ruhezustand bitte selbst verhindern.',
  stillWriting: 'Die Karte wird noch geschrieben.',
  done: (time: string) => `Fertig nach ${time}. Laufwerk auswerfen, Teasi abstecken und starten.`,
  failed: (why: string) => `Fehlgeschlagen: ${why}.`,
  startOver: 'Die Karte noch einmal wählen, um von vorn anzufangen.',
  goOn: `Dieselbe Karte noch einmal wählen, dann geht es dort weiter, wo es aufgehört hat; ist das Laufwerk
    voll, vorher oben eine andere Karte entfernen.`,
  log: (e: LogLine): string => {
    switch (e.what) {
      case 'kept':
        return 'Original als BikeNav/packages.orig.xml gesichert';
      case 'deleted':
        return `gelöscht: ${e.name}`;
      case 'already':
        return `schon da: ${e.name}`;
      case 'wrote':
        return `geschrieben: ${e.name}`;
      case 'packages':
        return `packages.xml: ${e.changed} Einträge angepasst, ${e.added} hinzugefügt, ${e.removed} entfernt`;
      case 'failed':
        return `fehlgeschlagen: ${e.why}`;
    }
  },
  minutes: (n: number) => `${n} min`,
  seconds: (n: number) => `${n} s`,
};
