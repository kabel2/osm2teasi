// The installer: choose the Teasi, pick a map, write it onto the device.
import { html, nothing, type TemplateResult } from 'lit-html';
import type { LogLine } from '../i18n/en.ts';
import { lang, t } from '../i18n/index.ts';
import { CHART, localName } from '../lib/countries.ts';
import {
  type Device,
  DeviceError,
  type DirHandle,
  FORMAT,
  type InstalledMap,
  installedMaps,
  type Log,
  oldFiles,
  openDevice,
  register,
  removeFiles,
  removeMap,
  type Unlisted,
  unlisted,
} from '../lib/device.ts';
import { finished, install } from '../lib/install.ts';
import type { Written } from '../lib/packages.ts';
import { centralDirectory, FetchError, type Open, type ZipEntry } from '../lib/zip.ts';
import { loadMaps, type MapRow, mapList } from '../ui/maplist.ts';
import { duration, langSwitch, mount, size, update } from '../ui/page.ts';

declare global {
  interface Window {
    showDirectoryPicker(options: { id?: string; mode: 'readwrite' }): Promise<DirHandle>;
  }
}

const supported = 'showDirectoryPicker' in window;

// ---- state ----

let dev: Device | null = null;
let maps: Record<string, InstalledMap> = {};
let odd: Record<string, Unlisted> = {};
let deviceError = '';
let busy = false;

// device software too old for the maps here (it wants an older map format)
const oldSoftware = () => dev?.format != null && dev.format < FORMAT;

// what the job area shows: a message, or an install running or finished
interface Job {
  title: TemplateResult | string;
  need?: number;
  got?: number;
  stat?: string;
  result?: { ok: boolean; text: string };
  waiting?: string;
  awake?: string;
  lines: LogLine[];
}
let job: Job | null = null;

const message = (title: TemplateResult | string, lines: LogLine[] = []) => {
  job = { title, lines };
  update();
};

// ---- the device ----

async function readDevice() {
  if (!dev) return;
  maps = await installedMaps(dev);
  odd = await unlisted(dev);
  update();
}

async function pick() {
  try {
    dev = await openDevice(await window.showDirectoryPicker({ id: 'teasi', mode: 'readwrite' }));
    deviceError = '';
    await readDevice();
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    deviceError = e instanceof DeviceError ? t[e.reason] : (e as Error).message;
    update();
  }
}

// Run a change to the device, show what it did and read the device again.
async function change(done: string, work: (log: Log) => Promise<void>) {
  busy = true;
  const lines: LogLine[] = [];
  try {
    await work((e) => lines.push(e));
  } catch (e) {
    lines.push({ what: 'failed', why: (e as Error).message });
  }
  busy = false;
  message(done, lines);
  await readDevice();
}

function remove(prefix: string) {
  const what = localName(prefix, lang);
  if (!dev || busy || !confirm(t.confirmRemove(what))) return;
  const d = dev;
  change(t.removed(what), (log) => removeMap(d, prefix, log));
}

// Unlisted files: put a complete map into packages.xml, or remove what an
// unfinished install left (the whole map) or what is no map at all.
function fix(prefix: string, add: boolean) {
  const what = prefix ? localName(prefix, lang) : odd[''].files.join(', ');
  if (!dev || busy || !confirm(add ? t.confirmRegister(what) : t.confirmDrop(what))) return;
  const d = dev;
  const files = odd['']?.files ?? [];
  change(add ? t.added(what) : t.removed(what), (log) =>
    add ? register(d, prefix, log) : prefix ? removeMap(d, prefix, log) : removeFiles(d, files, log),
  );
}

const deviceView = () => {
  if (deviceError) return html`<div class="box bad">${deviceError}</div>`;
  if (!dev) return nothing;
  const names = Object.keys(maps).sort((a, b) => localName(a, lang).localeCompare(localName(b, lang), lang));
  const keys = Object.keys(odd).sort();
  return html`<div class="box">
      <b>${dev.model || 'Teasi'}</b>${dev.serial ? `, ${t.serial(dev.serial)}` : ''}
      ${dev.supported ? html`<span class="ok">— ${t.supported}</span>` : html`<span class="bad">— ${t.unsupported}</span>`}
      ${oldSoftware() ? html`<p class="bad">${t.oldSoftware}</p>` : nothing}
      <table style="margin-top:8px">
        ${names.map(
          (n) => html`<tr>
            <td>${localName(n, lang)}</td>
            <td class="n">${maps[n].date}</td>
            <td class="n">${size(maps[n].bytes)}</td>
            <td class="b"><button ?disabled=${busy} @click=${() => remove(n)}>${t.remove}</button></td>
          </tr>`,
        )}
      </table>
      ${names.length ? nothing : html`<p class="mute">${t.noMapsOnDevice}</p>`}
    </div>
    ${
      keys.length
        ? html`<div class="box">
            <b class="bad">${t.unlistedHeading}</b> ${t.unlistedText}
            <table style="margin-top:8px">
              ${keys.map((p) => {
                const e = odd[p];
                const broken = e.broken.length;
                return html`<tr>
                  <td>${p ? localName(p, lang) : e.files.join(', ')}</td>
                  <td class="n">
                    ${!p ? t.notMapFiles : broken ? t.unfinished(broken, e.files.length) : t.complete(e.files.length)}
                  </td>
                  <td class="b">
                    ${
                      p && !broken
                        ? html`<button ?disabled=${busy} @click=${() => fix(p, true)}>${t.addToPackages}</button>`
                        : html`<button ?disabled=${busy} @click=${() => fix(p, false)}>${t.remove}</button>`
                    }
                  </td>
                </tr>`;
              })}
            </table>
          </div>`
        : nothing
    }`;
};

// ---- installing ----

// Read the zip by range from the server.  If-Range with the ETag makes sure a
// request that continues after a break reads the same zip as the first one.
async function fromServer(r: MapRow) {
  if (busy) return;
  try {
    const head = await fetch(r.url, { headers: { Range: 'bytes=-65536' }, cache: 'no-store' });
    const range = head.headers.get('Content-Range');
    const etag = head.headers.get('ETag') || '';
    if (head.status !== 206 || !range) throw new Error(t.noRange);
    const total = +range.split('/')[1];
    const files = centralDirectory(new Uint8Array(await head.arrayBuffer()), total);
    await run(files, r.url.split('/').pop() as string, `${r.url}|${etag}|${total}`, async (pos, end) => {
      const resp = await fetch(r.url, {
        cache: 'no-store',
        headers: { Range: `bytes=${pos}-${end - 1}`, ...(etag && { 'If-Range': etag }) },
      });
      if (resp.status === 206 && resp.body) return resp.body;
      resp.body?.cancel();
      if (resp.status === 200) throw new FetchError(t.changed, false, true);
      throw new FetchError(
        t.http(resp.status),
        resp.status >= 500 || resp.status === 408 || resp.status === 429,
      );
    });
  } catch (e) {
    message(html`<span class="bad">${(e as Error).message}</span>`);
  }
}

async function fromFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (!f || busy) return;
  if (!dev) return message(html`<span class="bad">${t.chooseTeasiFirst}</span>`);
  try {
    const files = centralDirectory(new Uint8Array(await f.slice(-65536).arrayBuffer()), f.size);
    await run(files, f.name, `file|${f.name}|${f.size}|${f.lastModified}`, async (pos, end) =>
      f.slice(pos, end).stream(),
    );
  } catch (err) {
    message(html`<span class="bad">${(err as Error).message}</span>`);
  }
}

// What an interrupted install had finished, so that the next one goes on from
// there: {id, done}, for one zip at a time.
const MEMO = 'teasi-install';
function recall(id: string): Record<string, Written> {
  try {
    const m = JSON.parse(localStorage.getItem(MEMO) ?? 'null');
    return m && m.id === id ? m.done : {};
  } catch {
    return {};
  }
}
function remember(id: string, done: Record<string, Written>) {
  try {
    localStorage.setItem(MEMO, JSON.stringify({ id, done }));
  } catch {}
}
function forget() {
  try {
    localStorage.removeItem(MEMO);
  } catch {}
}

async function run(files: ZipEntry[], label: string, id: string, open: Open) {
  if (!dev) return;
  const d = dev;
  const charts = files.filter((f) => CHART.test(f.name));
  if (!charts.length) throw new Error(t.noMapFiles(label));
  const prefix = (CHART.exec(charts[0].name) as RegExpExecArray)[1];
  const what = localName(prefix, lang);
  const done = recall(id);
  const keep = await finished(d, charts, done);
  const old = (await oldFiles(d, prefix)).filter((n) => !keep[n]);
  const need = charts.reduce((n, f) => n + f.size, 0);
  const have = charts.reduce((n, f) => n + (keep[f.name] ? f.size : 0), 0);
  const kept = Object.keys(keep).length;
  const question = [
    kept
      ? t.confirmContinue(what, kept, charts.length, size(need - have))
      : t.confirmInstall(what, size(need)),
    ...(old.length ? [t.confirmDeletes(old.join('\n'))] : []),
    t.confirmPackages,
  ];
  if (!confirm(question.join('\n\n'))) return;

  busy = true;
  const j: Job = { title: t.installing(what), need, got: 0, stat: '', lines: [] };
  job = j;
  const t0 = Date.now();
  const recent: [number, number][] = [];
  let last = 0;
  let lock: WakeLockSentinel | null = null;
  const log: Log = (e) => {
    j.lines.push(e);
    update(scrollLog);
  };
  // the rate over the last half minute, so that a pause does not linger in it
  const onBytes = (n: number, skipped?: boolean) => {
    j.got = (j.got ?? 0) + n;
    if (skipped) {
      for (const r of recent) r[1] += n;
      return update();
    }
    const now = Date.now();
    if (now - last < 250) return;
    last = now;
    recent.push([now, j.got]);
    while (recent.length > 2 && now - recent[0][0] > 30000) recent.shift();
    const [t1, g1] = recent[0];
    const rate = (j.got - g1) / Math.max(1, (now - t1) / 1000);
    j.stat =
      t.progress(size(j.got), size(need)) +
      (rate > 0 && now - t1 > 2000
        ? t.rate(
            ((rate * 8) / 1e6).toLocaleString(lang, { maximumFractionDigits: 1 }),
            duration((need - j.got) / rate),
          )
        : '');
    update();
  };
  // a broken connection: try again after a pause that grows to half a minute,
  // or at once when the browser is back online; give up after about an hour
  const wait = (attempt: number, e: Error) =>
    new Promise<void>((ok, fail) => {
      if (attempt > 120) return fail(new Error(t.noConnection(e.message)));
      let left = [2, 5, 10, 20, 30][Math.min(attempt, 5) - 1];
      const show = () => {
        j.waiting = t.lost(e.message, left);
        update();
      };
      const go = () => {
        clearInterval(timer);
        removeEventListener('online', go);
        j.waiting = '';
        update();
        ok();
      };
      const timer = setInterval(() => (--left <= 0 ? go() : show()), 1000);
      addEventListener('online', go);
      show();
    });
  const leave = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = t.stillWriting;
  };
  // keeps the computer awake; the browser drops the lock whenever the tab is
  // hidden, so take it again each time the tab comes back
  const awake = async () => {
    if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
    try {
      lock = await navigator.wakeLock.request('screen');
    } catch {
      lock = null;
    }
    j.awake = lock ? t.awake : t.cannotStayAwake;
    update();
  };
  addEventListener('beforeunload', leave);
  document.addEventListener('visibilitychange', awake);
  await awake();
  update();
  try {
    await install(d, open, files, prefix, { log, onBytes, wait, done, save: (x) => remember(id, x) });
    forget();
    j.got = need;
    j.result = { ok: true, text: t.done(duration((Date.now() - t0) / 1000)) };
  } catch (e) {
    const stale = e instanceof FetchError && e.stale;
    if (stale) forget();
    j.lines.push({ what: 'failed', why: (e as Error).message });
    j.result = { ok: false, text: `${t.failed((e as Error).message)} ${stale ? t.startOver : t.goOn}` };
  } finally {
    busy = false;
    removeEventListener('beforeunload', leave);
    document.removeEventListener('visibilitychange', awake);
    (lock as WakeLockSentinel | null)?.release().catch(() => {});
    j.awake = '';
    j.waiting = '';
    await readDevice().catch(() => {});
    update();
  }
}

function scrollLog() {
  const el = document.querySelector('.log');
  if (el) el.scrollTop = el.scrollHeight;
}

const jobView = (j: Job | null) => {
  if (!j) return html`<p class="mute">${t.nothingRunning}</p>`;
  return html`<p>${j.title}</p>
    ${j.need ? html`<progress max=${j.need} .value=${j.got ?? 0}></progress>` : nothing}
    ${
      j.result
        ? html`<div class=${j.result.ok ? 'ok' : 'bad'}>${j.result.text}</div>`
        : html`<div class="mute">${j.stat}</div>`
    }
    ${j.waiting ? html`<div class="bad">${j.waiting}</div>` : nothing}
    ${j.awake ? html`<div class="mute">${j.awake}</div>` : nothing}
    ${j.lines.length ? html`<div class="log">${j.lines.map(t.log).join('\n')}</div>` : nothing}`;
};

// ---- the page ----

const view = () => html`
  <header>
    <h1>${t.installHeading}</h1>
    ${langSwitch()}
  </header>
  <p class="mute">${t.installIntro}</p>
  ${supported ? nothing : html`<div class="box bad">${t.noSupport}</div>`}

  <h2>${t.step1}</h2>
  <p>${t.step1Text}</p>
  <button class="main" ?disabled=${!supported || busy} @click=${pick}>${t.pick}</button>
  ${deviceView()}

  <h2>${t.step2}</h2>
  ${mapList(
    (r) =>
      html`<button ?disabled=${!dev || busy || oldSoftware()} @click=${() => fromServer(r)}>${t.install}</button>`,
    true,
  )}
  <p class="mute">${t.ownZip} <input type="file" accept=".zip" ?disabled=${busy || oldSoftware()} @change=${fromFile}></p>

  <h2>${t.step3}</h2>
  ${jobView(job)}

  <footer>
    ${t.installFooter} ${t.credits}
    <a href="/">${t.downloadPage}</a> · <a href="/maps/">${t.allFiles}</a>
  </footer>
`;

mount(view, () => t.installTitle);
loadMaps();
