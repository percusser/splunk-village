// The engine layer over the office scene: people, interaction and conversation staging, joined by one event bus.
// main.js calls update(dt) each frame before it poses the player, and applyCamera() after it places the camera.
// A scenario supplies data only (the pack: people, readables, progress); a UI layer subscribes to engine.bus.
import { createBus } from './bus.js';
import { createPeople } from './people.js';
import { createInteract } from './interact.js';
import { createConversation } from './conversation.js';
import { createMarkers } from './marker.js';
import { createReading } from './reading.js';
import { createReaderUI } from './ui/reader.js';
import { createProgress } from './progress.js';
import { createRooms } from './rooms.js';

export async function createEngine({ scene, camera, dom, player, cam, playerModel, cast, pack, map }) {
  const bus = createBus();
  const people = await createPeople(scene, { data: pack, map, cast, player, playerModel });
  const conversation = createConversation({ bus, people, player, cam });
  const reading = createReading({ bus, player, cam, camera, data: pack.readables ?? { areas: {}, items: [] }, storeKey: `exploration-notebook:${pack.id}` });
  const progress = createProgress({ bus, pack });
  const rooms = createRooms({ bus, map, player });
  reading.blocked = () => conversation.locked || engine.held;
  // a map object the pack gives no words to is scenery: no highlight, no prompt, no click
  scene.traverse((o) => { const t = o.userData.interact; if (t && !t.person && !reading.has(t.id)) delete o.userData.interact; });
  const interact = createInteract({ scene, camera, dom, bus, player, isLocked: () => engine.locked });
  interact.onActivate = (t) => {
    if (t.person) conversation.start(t.person);
    else if (reading.has(t.id)) reading.open(t.id, t);
  };

  // a team talk: whoever has the line talks, the others in the talk listen (seated people their listen clip)
  bus.on('talk-speaker', ({ id, talk }) => {
    const lead = people.get(talk); if (!lead) return;
    for (const q of [lead, ...(lead.spec?.talk?.with ?? []).map((x) => people.get(x)).filter(Boolean)]) {
      if (!q.convo) continue;
      const seated = q.post.type === 'seat';
      q.play(q.id === id ? (seated ? q.sitTalk : people.PEOPLE.clips.talk) : (seated ? (q.sitListen ?? q.base) : people.PEOPLE.clips.idle));
    }
  });

  const markers = createMarkers({ scene, bus, people, progress, pack, player });
  interact.markerPick = (ray) => markers.pick(ray);   // a click on a lead's bubble is a click on the lead

  const debug = new URLSearchParams(location.search).get('debug') === '1' ? debugReadout(bus) : null;

  const engine = {
    bus, people, interact, conversation, reading, progress, rooms, pack, map, markers,
    /** true while the title card, the menu or the end screen holds the controls (set by the flow) */
    held: true,
    camera, scene, dom,
    get locked() { return engine.held || conversation.locked || reading.locked; },
    startConversation: (id) => conversation.start(id),
    endConversation: () => conversation.end(),
    update(dt) {
      people.update(dt, camera);
      markers.update(camera, dt);
      interact.update(dt);
      conversation.update(dt);
      reading.update(dt);
      rooms.update();
      debug?.(engine);
    },
    applyCamera: (cameraObj, baseLook) => { conversation.applyCamera(cameraObj, baseLook); reading.applyCamera(cameraObj, baseLook); },
  };
  engine.ui = createReaderUI({ engine });
  return engine;
}

// ?debug=1 only: a plain text readout of what the engine is doing, for testing. Nothing shows by default.
function debugReadout(bus) {
  const el = document.createElement('pre');
  el.id = 'engine-debug';
  el.style.cssText = 'position:fixed;top:8px;left:8px;margin:0;padding:6px 8px;background:#fff;color:#000;font:13px/1.4 monospace;z-index:9;pointer-events:none';
  document.body.append(el);
  const log = [];
  for (const type of ['target', 'activate', 'conversation-start', 'conversation-end', 'read-open', 'read-close']) {
    bus.on(type, (e) => { log.unshift(`${type} ${e.id ?? '-'}`); log.length = Math.min(log.length, 6); });
  }
  let t = 0;
  return (engine) => {
    if ((t = (t + 1) % 10)) return;
    const c = engine.interact.current;
    el.textContent = [
      `fps ${(window.__fps ?? 0).toFixed(0)}  people ${engine.people.list.length}`,
      `target ${c ? `${c.id} (${c.kind})` : '-'}${engine.interact.hover ? '  [hover]' : ''}`,
      `talking with ${engine.conversation.active?.id ?? '-'}  locked ${engine.locked}`,
      ...log,
    ].join('\n');
  };
}
