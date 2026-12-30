// Cheat codes, each scrawled on a chit and left somewhere nobody would think to look. Nothing points to them.
import { nearestFree, barred } from './nav.js';
import { CODES } from './cheats.js';

/** Where they are is set in the map editor (bots.html, Chits). Outdoors, one left beside a dustbin sits on its lid. */
export function hideChits(campus, placed = window.MAP.places.chits || []) {
  return placed.filter(c => CODES[c.code]).map(({ code, at: [x, y], in: inside, h = 0 }) => {
    const bin = !inside && campus.bins.find(b => Math.hypot(b.x - x, b.y - y) < 1.5);
    if (bin) return { code, x: bin.x, y: bin.y, h: 0, lift: 0.93 };
    if (barred(x, y, 0.4, h)) ({ x, y } = nearestFree(x, y, 0.5, h) || { x, y });
    return { code, x, y, h, lift: 0.03 };
  });
}
