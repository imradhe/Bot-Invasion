// Where the bot factory stands. Apart from factory.js so that the campus can clear the plot without importing it.

// map coordinates: the footprint, and the spot outside the gate (on its west side) where new bots appear
export const SITE = { x: -260, y: -24, w: 18, h: 28 };
export const GATE = { x: -271.2, y: -24 };
export const siteRing = (pad = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [SITE.x + i * (SITE.w / 2 + pad), SITE.y + j * (SITE.h / 2 + pad)]);
