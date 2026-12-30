// A top-down drawing of the campus, shared by the wall builder and the placement plan.
const M = window.MAP;

export function createMap(canvas, draw) {
  const g = canvas.getContext('2d'), view = { x: -80, y: -20, k: 1 };
  const toScreen = ([x, y]) => [canvas.width / 2 + (x - view.x) * view.k, canvas.height / 2 - (y - view.y) * view.k];
  const toMap = (sx, sy) => [view.x + (sx - canvas.width / 2) / view.k, view.y - (sy - canvas.height / 2) / view.k];
  const path = (pts, close) => { pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...toScreen(p))); if (close) g.closePath(); };

  function paint() {
    g.fillStyle = '#34472f'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = '#6f6c64'; for (const polys of Object.values(M.surf)) for (const rings of polys) { g.beginPath(); rings.forEach(r => path(r, true)); g.fill(); }
    for (const r of M.roads) { g.beginPath(); path(r.p); g.strokeStyle = r.s === 'asphalt' ? '#b9b9b9' : '#8d887f'; g.lineWidth = r.w * view.k; g.stroke(); }
    for (const b of M.buildings) { g.beginPath(); b.r.forEach(r => path(r, true)); g.fillStyle = '#a5846a'; g.fill('evenodd'); }
    for (const w of M.water) { g.beginPath(); path(w, true); g.fillStyle = '#3b86b8'; g.fill(); }
    g.strokeStyle = '#1c1c1c'; g.lineWidth = 1; for (const w of M.walls) { g.beginPath(); path(w.p); g.stroke(); }
    if (view.k > 0.8) {
      g.fillStyle = '#fff9'; g.font = '11px system-ui'; g.textAlign = 'center';
      for (const b of M.buildings) if (b.n) { const r = b.r[0]; g.fillText(b.n, ...toScreen([r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length])); }
    }
    draw(g, toScreen, view);
  }
  function resize() { canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; paint(); }
  function zoom(sx, sy, factor) {
    const before = toMap(sx, sy); view.k = Math.max(0.3, Math.min(40, view.k * factor));
    const after = toMap(sx, sy); view.x += before[0] - after[0]; view.y += before[1] - after[1]; paint();
  }
  const pan = (dx, dy) => { view.x -= dx / view.k; view.y += dy / view.k; paint(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  addEventListener('resize', resize);
  view.k = Math.min(canvas.clientWidth / 900, canvas.clientHeight / 800);
  return { view, toScreen, toMap, paint, resize, pan };
}
