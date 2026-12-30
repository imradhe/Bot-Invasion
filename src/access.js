// Which buildings and roads can be walked on: the defaults, and whatever bots.html has changed.
// Shared by the game and the marker page. Saved as window.MAP.places.access = { buildings: { key: open }, roads: [closed keys] }.
const M = window.MAP;

export function inRings([x, y], rings) {
  let inside = false;
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
  return inside;
}

export const roadKey = road => `${road.p[0]};${road.p[road.p.length - 1]}`;

// the buildings with insides to walk about in: the three academic blocks, and these
const INTERIOR = /^(Palash Nivas|Dining Hall|Bakul Mess|Sahana Athidi Nivas)/;
const TITLE = { nilgiri: 'Nilgiri', vindhya: 'Vindhya', himalaya: 'Himalaya' };

/** Every building as { key, name, interior, parts }, a part being a list of rings. floors and xf are the campus's own data. */
export function buildingList(floors, xf) {
  const wp = id => ([u, v]) => { const t = xf[id]; return [t.o[0] + u * t.r[0] + v * t.d[0], t.o[1] + u * t.r[1] + v * t.d[1]]; };
  const blocks = Object.keys(floors).map(id => ({ key: id, name: TITLE[id] || id, interior: true, parts: floors[id].floors[0].shape.map(part => part.map(ring => ring.map(wp(id)))) }));
  const covered = p => blocks.some(b => b.parts.some(rings => inRings(p, rings)));
  const others = M.buildings.filter(b => {
    const r = b.r[0], mid = [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
    return !/himalaya/i.test(b.n || '') && !covered(mid) && r.filter(covered).length < r.length * 0.3;
  }).map(b => {
    const r = b.r[0];
    return { key: `${Math.round(r.reduce((s, p) => s + p[0], 0) / r.length)},${Math.round(r.reduce((s, p) => s + p[1], 0) / r.length)}`, name: b.n || 'Building', interior: INTERIOR.test(b.n || ''), parts: [b.r] };
  });
  return [...blocks, ...others];
}

/** Shut until a cheat opens them. */
export const CHEAT_OPENS = ['nilgiri', '-322,-54'];

export const isOpen = (building, access) => access?.buildings?.[building.key] ?? building.interior;
