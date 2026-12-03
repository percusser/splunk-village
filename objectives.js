// A scenario's learning objectives, as the learner sees them: listed before play ("What you'll practice") and reviewed
// at the end, each with the calls the learner made on the decisions that test it. See README.md.
//
// No DOM work and no storage: the engine puts the HTML where it wants and keeps `ledger.snapshot()` in its own save.
const str = (v) => typeof v === 'string' && v.trim() !== '';
/**
 * The objectives for this run: the injected ones, or else `fallback` (a built-in pack or scenario that carries its
 * own `objectives` and `objectiveMap`). Objectives without a `move` are left out: they were written as game tasks,
 * not for the learner to read. No objectives is a normal result, and every function here then does nothing.
 */
export function loadObjectives(fallback) {
    const from = (typeof window !== 'undefined' && window.__ENGINE_OBJECTIVES__) || fallback || {};
    const list = (Array.isArray(from.objectives) ? from.objectives : [])
        .filter((o) => !!o && str(o.id) && str(o.move) && str(o.text))
        .map(({ id, move, text }) => ({ id, move, text }));
    const map = {};
    const raw = from.objectiveMap && typeof from.objectiveMap === 'object' ? from.objectiveMap : {};
    for (const o of list)
        map[o.id] = Array.isArray(raw[o.id]) ? raw[o.id].filter(str) : [];
    return { list, map };
}
/**
 * The objective ids a decision at `pointer` tests: every objective with a pointer to it or to something inside it (an
 * option of that decision). "/requests/3" matches "/requests/3" and "/requests/3/options/1", not "/requests/31".
 */
export function objectivesAt(o, pointer) {
    return o.list.filter((x) => o.map[x.id].some((p) => p === pointer || p.startsWith(`${pointer}/`))).map((x) => x.id);
}
const same = (a, b) => [a].flat().join('\u0000') === [b].flat().join('\u0000');
function judged(d) {
    if (d.result === 'correct')
        return 1;
    if (d.result === 'incorrect')
        return 0;
    if (d.result)
        return null;
    if (d.anyCorrect)
        return d.anyCorrect.some((c) => same(d.response, c)) ? 1 : 0;
    if (d.correct === undefined)
        return null;
    return same(d.response, d.correct) ? 1 : 0;
}
/** The learner's calls, objective by objective. The objective ids come from each decision's `objectives`. */
export function createLedger(o) {
    let entries = [];
    return {
        note(d, label) {
            if (!o.list.length || !d.objectives?.length)
                return;
            const r = judged(d);
            if (r === null || entries.some((e) => e[0] === d.id))
                return;
            entries.push([d.id, r, (label ?? d.description ?? '').slice(0, 250), [...d.objectives]]);
        },
        results() {
            return o.list.map((x) => {
                const decisions = entries
                    .filter(([, , , ids]) => ids.includes(x.id))
                    .map(([, r, description]) => ({ description, right: r === 1 }));
                const right = decisions.filter((d) => d.right).length, missed = decisions.length - right;
                return { ...x, right, missed, decisions, status: !decisions.length ? 'unseen' : missed ? 'slip' : 'good' };
            });
        },
        snapshot: () => entries.map(([id, r, description, ids]) => [id, r, description, [...ids]]),
        restore(snap) {
            entries = Array.isArray(snap)
                ? snap.filter((e) => Array.isArray(e) && typeof e[0] === 'string' && (e[1] === 0 || e[1] === 1) && Array.isArray(e[3]))
                    .map(([id, r, description, ids]) => [id, r, typeof description === 'string' ? description : '', ids.filter(str)])
                : [];
        },
        reset() { entries = []; },
    };
}
/** The same LMS, except that `record()` also counts each decision in `ledger`. */
export function trackDecisions(lms, ledger) {
    const record = lms.record.bind(lms);
    return Object.assign(Object.create(lms), {
        record(d) { ledger.note(d); record(d); },
    });
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Marks drawn in currentColor, so each engine's own colors apply. The words beside them carry the meaning. */
export const MARK = {
    good: '<svg class="obj-mark" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    slip: '<svg class="obj-mark" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    unseen: '<svg class="obj-mark" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
};
/** "2 right, 1 missed", or "Not reached". */
export function tally(r) {
    if (r.status === 'unseen')
        return 'Not reached';
    return [r.right && `${r.right} right`, r.missed && `${r.missed} missed`].filter(Boolean).join(', ');
}
/**
 * "What you'll practice": each objective's name and text. Empty when there are none, so the engine can skip the
 * section. `heading` is the tag for the title (h2 by default); `title` replaces its words, and '' leaves it out
 * (for a screen whose own header already says it).
 */
export function introHtml(o, opt = {}) {
    if (!o.list.length)
        return '';
    const h = opt.heading ?? 'h2', title = opt.title ?? "What you'll practice";
    return `<section class="obj-intro" aria-label="What you'll practice">${title ? `<${h} class="obj-title">${esc(title)}</${h}>` : ''}`
        + `<ul class="obj-list">${o.list.map((x) => `<li><p class="obj-move">${esc(x.move)}</p><p class="obj-text">${esc(x.text)}</p></li>`).join('')}</ul></section>`;
}
/**
 * "How you did on each objective": per objective a mark, its name, the count in words, and the decisions missed
 * (up to `missedShown`, 2 by default, then "and N more"). `showText` adds the objective's text under its name. `heading`
 * and `title` work as in introHtml.
 */
export function reviewHtml(results, opt = {}) {
    if (!results.length)
        return '';
    const h = opt.heading ?? 'h2', shown = opt.missedShown ?? 2, title = opt.title ?? 'How you did on each objective';
    const say = { good: 'all right', slip: 'missed at least once', unseen: 'not reached' };
    return `<section class="obj-review" aria-label="How you did on each objective">${title ? `<${h} class="obj-title">${esc(title)}</${h}>` : ''}<ul class="obj-list">${results.map((r) => {
        const missed = r.decisions.filter((d) => !d.right && d.description);
        const more = missed.length - shown;
        return `<li class="obj-${r.status}">${MARK[r.status]}<div class="obj-body"><p class="obj-head"><span class="obj-move">${esc(r.move)}<span class="obj-sr">: ${say[r.status]}</span></span> <span class="obj-count">${tally(r)}</span></p>`
            + (opt.showText ? `<p class="obj-text">${esc(r.text)}</p>` : '')
            + (missed.length ? `<ul class="obj-missed">${missed.slice(0, shown).map((d) => `<li><span class="obj-sr">Missed: </span>${esc(d.description)}</li>`).join('')}${more > 0 ? `<li class="obj-more">and ${more} more</li>` : ''}</ul>` : '')
            + '</div></li>';
    }).join('')}</ul></section>`;
}
/**
 * Layout only: the marks sized to the text, the rows spaced, the screen-reader words hidden. Font, sizes and colors
 * come from the engine. Add it once with `<style>${OBJECTIVES_CSS}</style>` or a CSS import of styles.css.
 */
export const OBJECTIVES_CSS = `
.obj-intro,.obj-review{position:relative}
.obj-list{list-style:none;margin:0;padding:0;display:grid;gap:.75em}
.obj-list p{margin:0}
.obj-intro .obj-move,.obj-review .obj-move{font-weight:700}
.obj-review .obj-list>li{display:grid;grid-template-columns:1.25em 1fr;gap:.5em;align-items:start}
.obj-mark{width:1.25em;height:1.25em;margin-top:.1em}
.obj-head{display:flex;flex-wrap:wrap;gap:.25em .75em;align-items:baseline}
.obj-missed{margin:.25em 0 0;padding-left:1.1em;line-height:1.4}
.obj-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;
