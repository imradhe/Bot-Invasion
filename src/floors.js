// The floor plans bots.html can place bots on: one for every floor of every building with an inside.
// Each is { in, f, name, h (height of the floor above the ground), rings (where there is floor), walls, doors, stairs, rooms }.
const ORDINAL = ['First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor'];

/** campus = { floors: data/floors.json, world: data/world.json }, buildings = access.js's list, already filtered to open ones. */
export function floorPlans({ floors, world }, buildings) {
  const plans = [];
  const add = (b, f, count, data) => plans.push({ in: b.key, f, name: count > 1 ? `${b.name} · ${ORDINAL[f]}` : b.name, h: 0, rings: [], walls: [], doors: [], stairs: [], rooms: [], ...data });
  for (const b of buildings.filter(b => b.interior)) {
    const data = floors[b.key], xf = world.xf[b.key];
    if (data) { // the academic blocks, drawn in their own coordinates
      const wp = ([u, v]) => [xf.o[0] + u * xf.r[0] + v * xf.d[0], xf.o[1] + u * xf.r[1] + v * xf.d[1]];
      data.floors.forEach((floor, f) => add(b, f, data.floors.length, {
        h: data.base + f * data.H,
        rings: floor.slab.map(part => part.map(ring => ring.map(wp))),
        walls: floor.walls.map(part => part.map(ring => ring.map(wp))),
        doors: [
          ...floor.doors.map(([u, v, w, , way]) => [wp(way === 'v' ? [u, v - w / 2] : [u - w / 2, v]), wp(way === 'v' ? [u, v + w / 2] : [u + w / 2, v])])
            .filter((_, i) => !(floor.open || []).includes(i)),
          ...(floor.extra || []).map(([u, v, w, th]) => [-1, 1].map(e => wp([u + Math.cos(th) * e * w / 2, v + Math.sin(th) * e * w / 2]))),
        ],
        stairs: (floor.up || []).map(([u0, v0, u1, v1]) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(wp)),
        rooms: floor.rooms.filter(r => r[0]).map(r => ({ name: r[0], at: wp([r[2], r[3]]) })),
      }));
    } else if (/^Palash/.test(b.name)) {
      for (let f = 0; f < 4; f++) {
        const rooms = (world.palash[f] || []).filter(r => r.p);
        add(b, f, 4, {
          h: f * 3.3 + 0.06, rings: b.parts,
          walls: rooms.map(r => [r.p]),
          rooms: rooms.filter(r => r.r).map(r => ({ name: r.r, at: [r.p.reduce((s, p) => s + p[0], 0) / r.p.length, r.p.reduce((s, p) => s + p[1], 0) / r.p.length] })),
        });
      }
    } else add(b, 0, 1, { rings: b.parts }); // one hall: its outline
  }
  return plans;
}
