// The download page: how to install, and the maps on the server.
import { html } from 'lit-html';
import { t } from '../i18n/index.ts';
import { BATCHES } from '../lib/countries.ts';
import { loadMaps, mapList } from '../ui/maplist.ts';
import { langSwitch, mount } from '../ui/page.ts';

const view = () => html`
  <header>
    <h1>${t.downloadHeading}</h1>
    ${langSwitch()}
  </header>
  <p class="mute">${t.downloadIntro}</p>

  <h2>${t.howTo}</h2>
  <p>${t.useInstaller}</p>
  <p>${t.byHand}</p>
  <ol>
    ${t.byHandSteps.map((s) => html`<li>${s}</li>`)}
  </ol>
  <p class="mute">${t.batches(BATCHES.join(' '))}</p>

  <h2>${t.maps}</h2>
  ${mapList((r) => html`<a class="button" href=${r.url} download>${t.download}</a>`)}

  <footer>${t.credits} <a href="/maps/">${t.allFiles}</a></footer>
`;

mount(view, () => t.downloadTitle);
loadMaps();
