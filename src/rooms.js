// Which room of the map the player stands in. The map's data.js lists rooms with a box [minX, minZ, maxX, maxZ];
// each frame this finds the room the player is in and emits 'room-enter' { id, from } on the bus when it changes
// (id is null in the hall). The pack decides which rooms count (pack.rooms); this module only tracks where he is.
export function createRooms({ bus, map, player }) {
  const list = Object.entries(map?.rooms ?? {}).map(([id, r]) => ({ id, box: r.box }));
  let current = null;
  const at = (x, z) => list.find(({ box: [x0, z0, x1, z1] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1)?.id ?? null;
  return {
    list: list.map((r) => r.id),
    at,
    get current() { return current; },
    update() {
      const id = at(player.x, player.z);
      if (id === current) return;
      const from = current; current = id;
      bus.emit('room-enter', { id, from });
    },
  };
}
