// Where the bot factory stands. Apart from factory.js so that the campus can clear the plot without importing it.

// map coordinates: the footprint, and the spot outside the gate (on its west side) where new bots appear
export const SITE = { x: -260, y: -24, w: 18, h: 28 };
export const GATE = { x: -271.2, y: -24 };
export const siteRing = (pad = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [SITE.x + i * (SITE.w / 2 + pad), SITE.y + j * (SITE.h / 2 + pad)]);
// the warehouse east of it, where finished bots wait until they are called for
export const STORE = { x: -235, y: -24, w: 18, h: 24, door: -19 };
export const storeRing = (pad = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [STORE.x + i * (STORE.w / 2 + pad), STORE.y + j * (STORE.h / 2 + pad)]);
// what is made and stored: its colour, how tall it stands in there, how many there is room for and how many to begin with
export const MODELS = {
  yellow: { tint: '#ffd21f', size: 1.5, cap: 20, start: 14 },
  blue: { tint: '#2f7bff', size: 1.5, cap: 12, start: 8 },
  red: { tint: '#ff2a1a', size: 2.1, cap: 4, start: 2 },
};
