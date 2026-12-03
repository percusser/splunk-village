// The takeaway PDF (packs with `takeaway` and room summaries): each room's summary as the notebook shows it, and a
// fillable line under each room for every label in its `contact` list. Made in the browser with pdf-lib and fontkit
// (vendor/pdf-lib) and Inter (vendor/fonts/inter/*.ttf, the 18pt text cut, OFL, fetched from the page's own folder like every asset, so the web
// packager can map it), loaded only when the learner asks for the PDF, so play
// never waits on them and nothing comes from the network.
const PAGE = [612, 792];             // US Letter, in points
const M = 54;                        // margin
// ligatures off: pdf-lib draws fontkit's fi/fl/ff ligatures with a gap after them
const NOLIG = { liga: false, clig: false, dlig: false, rlig: false, calt: false };
const INK = [0.07, 0.07, 0.08], SOFT = [0.33, 0.33, 0.36], RULE = [0.78, 0.78, 0.8];

let libs = null;
async function load() {
  if (libs) return libs;
  const [pdf, fk, regular, bold] = await Promise.all([
    import('../vendor/pdf-lib/pdf-lib.esm.min.js'),
    import('../vendor/pdf-lib/fontkit.umd.min.js'),
    fetch('vendor/fonts/inter/inter-18pt-regular.ttf').then((r) => r.arrayBuffer()),
    fetch('vendor/fonts/inter/inter-18pt-bold.ttf').then((r) => r.arrayBuffer()),
  ]);
  libs = { pdf, fontkit: fk.default ?? self.fontkit, regular, bold };
  return libs;
}

/** The rooms that go in the PDF, in the pack's order: every room with a summary. */
export function takeawayRooms(pack) {
  return Object.entries(pack.rooms ?? {}).filter(([, r]) => r.summary).map(([id, r]) => ({ id, ...r }));
}

/** Build the PDF and return its bytes. */
export async function buildTakeaway(pack) {
  const { pdf, fontkit, regular, bold } = await load();
  const { PDFDocument, rgb } = pdf;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const t = pack.takeaway ?? {};
  doc.setTitle(t.title ?? pack.title ?? 'Notebook');
  // the field font is embedded whole, so what a learner types never comes out blank
  const R = await doc.embedFont(regular, { subset: false, features: NOLIG });
  const B = await doc.embedFont(bold, { subset: false, features: NOLIG });
  const form = doc.getForm();
  const col = (c) => rgb(...c);

  let page = null, y = 0;
  const W = PAGE[0] - 2 * M;
  const newPage = () => { page = doc.addPage(PAGE); y = PAGE[1] - M; };
  const wrap = (text, font, size, width) => {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && font.widthOfTextAtSize(next, size) > width) { out.push(line); line = word; } else line = next;
      }
      out.push(line);
    }
    return out;
  };
  // a run of text: [{ text, font, size, color, indent, gap }] measured first so a room never splits from its heading
  const measure = (runs) => runs.reduce((h, r) => h + (r.gap ?? 0) + wrap(r.text, r.font, r.size, W - (r.indent ?? 0)).length * r.size * 1.45, 0);
  const draw = (runs) => {
    for (const r of runs) {
      y -= r.gap ?? 0;
      wrap(r.text, r.font, r.size, W - (r.indent ?? 0)).forEach((line, i) => {
        y -= r.size * 1.45;
        // a bullet hangs to the left of its text, so wrapped lines line up under the words
        if (r.bullet && i === 0) page.drawText('•', { x: M + (r.indent ?? 0) - 10, y: y + r.size * 0.3, size: r.size, font: r.font, color: col(r.color ?? INK) });
        page.drawText(line, { x: M + (r.indent ?? 0), y: y + r.size * 0.3, size: r.size, font: r.font, color: col(r.color ?? INK) });
      });
    }
  };

  newPage();
  draw([{ text: t.title ?? pack.title ?? 'Notebook', font: B, size: 22 }]);
  if (t.intro) draw([{ text: t.intro, font: R, size: 11, color: SOFT, gap: 4 }]);
  y -= 10;

  for (const room of takeawayRooms(pack)) {
    const s = room.summary;
    const runs = [{ text: room.name ?? room.id, font: B, size: 15, gap: 18 }];
    if (s.headline) runs.push({ text: s.headline, font: R, size: 11, color: SOFT, gap: 1 });
    const section = (head, lines) => {
      if (!lines?.length) return;
      runs.push({ text: head, font: B, size: 10.5, gap: 8 });
      for (const l of lines) runs.push({ text: l, font: R, size: 10.5, indent: 16, bullet: true, gap: 2 });
    };
    section('What', s.what);
    section('Roles', (s.roles ?? []).map((r) => (r.text ? `${r.name}: ${r.text}` : r.name)));
    section('When to call', s.when);
    const contacts = room.contact ?? [];
    const fieldsH = contacts.length * 34;
    if (y - measure(runs) - fieldsH < M) newPage();
    draw(runs);
    contacts.forEach((label, i) => {
      y -= 10;
      const lw = B.widthOfTextAtSize(label, 10.5) + 10;
      y -= 22;
      page.drawText(label, { x: M, y: y + 7, size: 10.5, font: B, color: col(INK) });
      const f = form.createTextField(`${room.id}.contact.${i + 1}`);
      f.addToPage(page, { x: M + lw, y, width: W - lw, height: 22, font: R, textColor: col(INK), backgroundColor: rgb(1, 1, 1), borderColor: col(RULE), borderWidth: 1 });
      f.setFontSize(11);
    });
  }
  form.updateFieldAppearances(R);
  return doc.save();
}

/** Build the PDF and hand it to the browser as a download. Returns false when it could not be made. */
export async function saveTakeaway(pack) {
  try {
    const bytes = await buildTakeaway(pack);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${(pack.takeaway?.fileName ?? pack.title ?? 'Notebook').replace(/[\\/:*?"<>|]/g, '')}.pdf` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch (e) {
    console.warn('takeaway: the PDF could not be made', e);
    return false;
  }
}
