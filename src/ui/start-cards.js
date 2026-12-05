// The words and markup of the start: the brief (the job, what to do, the objectives, how to get around) and the
// Getting around list. Built from the pack alone, with no three.js, so the start screens (src/ui/front.js) show them
// while the office is still loading; the in-play Getting around (src/ui/screens.js) uses the same rows.
import { esc, inline } from './icons.js';

export const isTouch = () => matchMedia('(hover: none) and (pointer: coarse)').matches;

// Mouse look is a saved setting (src/main.js); the start screens read it before the engine exists.
export const SETTINGS_KEY = 'exploration-settings';
export function savedMouseLook() {
  try { return !!JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')?.mouseLook; } catch { return false; }
}

export const hasNotebook = (pack) => (pack.readables?.items ?? []).length || Object.values(pack.rooms ?? {}).some((r) => r.summary);

// How the learner moves, in three rows at most: the key chips on the left, what they do on the right. Every other
// key is on the control it works (Menu, Map, Next, Leave, each choice, the Talk and Read prompt), so it is not
// listed again here (docs/copy-standard.md, section 4).
export function keyRows(pack, look = savedMouseLook()) {
  const K = (...k) => k.map((x) => `<kbd class="k">${x}</kbd>`).join('');
  const talks = (pack.people ?? []).some((p) => p.talk);
  // a touch screen with no mouse (a phone): a tap walks, and there are no walking keys to name
  const touch = isTouch();
  // The click and tap rows say what to click and what happens, in a whole sentence with no chip (Tyler, 2026-12-04:
  // "Click / Walk there. Click a person to walk up and talk." made "zero sense to a brand new person").
  const press = touch ? 'Tap' : 'Click';
  const walk = [['', `${press} a spot on the floor to walk there.`], ...(talks ? [['', `${press} a person to walk up and talk to them.`]] : [])];
  return touch ? walk : look
    ? [[K('Mouse'), 'Look around. Press Esc to release the mouse.'], [K('W', 'A', 'S', 'D'), 'Walk. A and D step sideways.'], ['', 'Click the person in the middle of the screen to talk to them.']]
    : [...walk, [K('W', 'S'), 'Walk forward or back.'], [K('A', 'D'), 'Turn.']];
}
// a row with no chip is one sentence across the whole row
export function keyList(rows) {
  return rows.map(([k, t]) => k ? `<li><span class="chips">${k}</span><span class="does">${t}</span></li>` : `<li class="say"><span class="does">${t}</span></li>`).join('');
}
/** Getting around: the walking rows, then the Notebook */
export function helpRows(pack, look) {
  const nb = !hasNotebook(pack) ? [] : isTouch()
    ? [['', 'Tap Notebook at the top left to reread what each team does and when to call them.']]
    : [['<kbd class="k">N</kbd>', 'Open the Notebook: what each team does and when to call them.']];
  return [...keyRows(pack, look), ...nb];
}
export function helpHtml(pack, look) {
  return `<section class="reader help" role="dialog" aria-label="Getting around" data-part="howto"><header><div><h1>Getting around</h1></div><button class="close" type="button" data-a="back"><kbd>Q</kbd>Close</button></header><div class="body"><ul class="keys">`
    + keyList(helpRows(pack, look)) + '</ul></div></section>';
}

// The goal: the pack's own line when it has one, else written from what really ends the run (and what the score
// counts): one short line under What to do, with no talk of scores (docs/copy-standard.md, section 3).
function goalLine(pack) {
  if (pack.goal) return inline(pack.goal);
  const rooms = Object.keys(pack.rooms ?? {}).length;
  const Q = pack.questions?.items?.length ? pack.questions : null;
  if (rooms) return `Talk to someone in each of the ${rooms} rooms${Q?.when === 'room' ? ', and answer what they ask you' : ''}.`;
  const n = (pack.people ?? []).filter((p) => p.required).length + (pack.readables?.items ?? []).filter((e) => e.required).length;
  return !n ? '' : (pack.progress?.mode ?? 'checklist') === 'checklist' ? `Finish the ${n} things on your list.` : `Find all ${n} people and things.`;
}
// The first move, on its own line beside Begin, so nobody has to dig for it (Tyler, 2026-12-03: "I dont know that I
// should go talk to the receptionist in the lobby"; 2026-12-04: "buried in useless text"). The pack's line, else the
// first required person posted in a room.
function firstStep(pack) {
  if (pack.firstStep) return inline(pack.firstStep);
  const first = (pack.people ?? []).find((p) => p.required && p.post?.room);
  return first?.name ? `Start with ${esc(first.name)}.` : '';
}

/** The brief: four parts, each under its own heading, in two columns on a wide screen (Tyler, 2026-12-04: "shoving
 * too much shit into a small square ... no headings for any sections"). The click rows only: the keys are behind All controls. */
export function briefHtml(pack, objectives) {
  const objs = (objectives?.list ?? []).filter((o) => o.move);
  const goal = goalLine(pack), first = firstStep(pack);
  const moves = keyRows(pack).filter(([k]) => !k);
  // the notebook gets its own line, so nobody forgets it is there (Tyler, 2026-12-04)
  if (hasNotebook(pack)) moves.push(['', `${isTouch() ? 'Tap' : 'Use'} the Notebook button at the top left to reread what each team does and when to call them.`]);
  const part = (h, html) => `<section class="part"><h2>${h}</h2>${html}</section>`;
  return `<section class="reader brief" role="dialog" aria-label="Before you start" data-part="brief"><header><div><h1>Before you start</h1></div></header><div class="body"><div class="cols">`
    + '<div class="col">'
    + (pack.intro ? part('The job', `<p>${inline(pack.intro)}</p>`) : '')
    + (goal ? part('What to do', `<p>${goal}</p>`) : '')
    + '</div><div class="col">'
    + (objs.length ? part('By the end, you can', `<ul class="obj-intro" data-part="objectives">${objs.map((o) => `<li>${esc(o.move)}</li>`).join('')}</ul>`) : '')
    + part('Getting around', `<ul class="moves">${moves.map(([, t]) => `<li>${t}</li>`).join('')}</ul>`)
    + '</div></div>'
    + `</div><footer class="act">${first ? `<p class="first">${first}</p>` : ''}<button class="close" type="button" data-part="howto-open">All controls</button><button class="go plain" type="button">Begin</button></footer></section>`;
}
