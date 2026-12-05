// The start, shown the moment the page opens: the Enter screen, the title and the brief, over a saved picture of the
// title shot (assets/title/<map>.jpg, made by tools/title-shot.mjs). None of it needs three.js, so it is up in a second
// or two while the office, the player and the people download behind it (src/main.js). Begin hands over to the game;
// when the office is not ready yet, Begin waits and says how far the loading has got. Nothing half-loaded ever shows.
// (Tyler, 2026-12-04: "This takes a really really long time to load everything the first time.")
//
// window.__front, for src/main.js:
//   audio          the game's audio, made here so the Enter click starts the title music (src/sound.js)
//   progress(f)    the share of the office loaded, 0..1
//   ready(go)      the game is ready; go() starts walking. Called at once if Begin was already pressed, else on Begin.
import { makeAudio } from '../sound.js';
import { loadObjectives } from 'objectives';
import { briefHtml, helpHtml } from './start-cards.js';
import { esc, inline } from './icons.js';

const audio = makeAudio();
let stage = 'enter', share = 0, go = null, begun = false;
const front = window.__front = { audio, progress, ready };

const pack = window.__ENGINE_CONTENT__ ?? (await import('../../content.js')).default;
const objectives = loadObjectives(pack);

// Everything the start shows sits in one layer over the page, so nothing the game adds while it loads shows through.
const layer = document.createElement('div');
layer.className = 'front';
const shot = new Image();
shot.className = 'front-shot'; shot.alt = ''; shot.decoding = 'async';
shot.onerror = () => shot.remove();   // a map with no saved picture: the plain dark ground
shot.src = `assets/title/${pack.map}.jpg`;
layer.append(shot);
document.body.append(layer);

// ---------------------------------------------------------------- Enter
// The loading line in index.html becomes Enter. Browsers play no sound before a click, so this click starts the title
// music and the title screen is never silent (Tyler, 2026-12-04: "we need a screen before the title screen shows up").
const boot = document.getElementById('boot');
let title = null, brief = null, help = null;
if (boot) {
  boot.dataset.ready = '1';
  boot.classList.remove('title');   // one title card on the page: the Enter screen is its own screen
  boot.querySelector('.boot-note')?.insertAdjacentHTML('afterend', '<button class="go plain" type="button" data-part="enter">Enter</button>');
  boot.querySelector('.boot-note')?.remove();
  layer.append(boot);
  boot.addEventListener('click', enter);
} else enter();

function enter() {
  if (stage !== 'enter') return;
  boot?.remove();
  showTitle();
}

// ---------------------------------------------------------------- title
function showTitle() {
  stage = 'title';
  const why = (pack.why ?? []).map((l, i) => `<p${i === 0 ? ' class="why"' : ''}>${inline(l)}</p>`).join('');
  title = document.createElement('div');
  title.className = 'ui title';
  title.innerHTML = `<div class="title-scrim"></div><div class="lockup" data-part="title"><h1 class="display">${esc(pack.title)}</h1>${why}<button class="go plain" type="button" data-part="press">Start</button></div>`
    + '<button class="sound-toggle" type="button" data-part="sound"></button>';
  layer.append(title);
  title.querySelector('.go').addEventListener('click', showBrief);
  audio.mountToggle(title.querySelector('.sound-toggle'));
}

// ---------------------------------------------------------------- brief
function showBrief() {
  if (stage !== 'title') return;
  stage = 'brief';
  title?.remove(); title = null;
  brief = document.createElement('div');
  brief.className = 'ui scrim brief-scrim';
  brief.innerHTML = briefHtml(pack, objectives);
  layer.append(brief);
  brief.querySelector('.go').addEventListener('click', begin);
  brief.querySelector('[data-part="howto-open"]').addEventListener('click', openHelp);
}
function openHelp() {
  if (stage !== 'brief' && stage !== 'wait') return;
  help = document.createElement('div');
  help.className = 'ui scrim';
  help.innerHTML = helpHtml(pack);
  brief.hidden = true;
  layer.append(help);
  help.addEventListener('click', (e) => { if (e.target === help || e.target.closest('[data-a="back"]')) closeHelp(); });
}
function closeHelp() {
  if (!help) return;
  help.remove(); help = null;
  brief.hidden = false;
}

// ---------------------------------------------------------------- Begin, and the hand-over
function begin() {
  if (stage !== 'brief') return;
  begun = true;
  if (go) { handOver(); return; }
  // still loading: Begin gives way to how far it has got, and the game starts by itself when the office is ready
  stage = 'wait';
  const btn = brief.querySelector('.go');
  btn.insertAdjacentHTML('afterend', '<p class="wait" role="status"></p>');
  btn.remove();
  showShare();
}
function showShare() {
  const el = brief?.querySelector('.wait');
  if (el) el.textContent = `Loading the office, ${Math.round(share * 100)}%`;
}
function progress(f) {
  share = Math.max(share, Math.min(0.99, f || 0));   // never goes back, and 100% only when the game is ready
  showShare();
}
function ready(fn) {
  go = fn;
  share = 1; showShare();
  if (begun) handOver();
}
function handOver() {
  stage = 'done';
  removeEventListener('keydown', key, true);
  go();
  // the layer goes once the game has drawn its first frame of walking
  requestAnimationFrame(() => requestAnimationFrame(() => { layer.remove(); front.done = true; }));
}

// Enter or Space works the button on screen; Esc or Q closes Getting around. The game hears none of these keys.
function key(e) {
  if (stage === 'done') return;
  const press = !e.repeat && (e.code === 'Enter' || e.code === 'Space');
  if (help) {
    if (e.code === 'Escape' || e.code === 'KeyQ' || press) { e.preventDefault(); e.stopImmediatePropagation(); closeHelp(); }
    return;
  }
  if (!press) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (stage === 'enter') enter();
  else if (stage === 'title') showBrief();
  else if (stage === 'brief') begin();
}
addEventListener('keydown', key, true);
