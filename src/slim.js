// Runs once, after the campus is built: the same campus in far less memory. Oversized textures are redrawn smaller, and the
// merged geometry gives up its copy in main memory as soon as the graphics card has its own.

const MAPS = ['map', 'normalMap'];

/** Textures of more than `limit` x `limit` pixels are halved, and halved again, until they fit. By area, so long thin signs stay sharp. */
function shrink(scene, limit) {
  const textures = new Set(), small = new Map();
  scene.traverse(o => {
    for (const m of [].concat(o.material || [])) for (const k of MAPS) if (m[k]?.image instanceof HTMLCanvasElement) textures.add(m[k]);
  });
  for (const t of textures) {
    const big = t.image, over = big.width * big.height / (limit * limit);
    if (over <= 1) continue;
    let copy = small.get(big);
    if (!copy) {
      const k = 2 ** -Math.ceil(Math.log2(over) / 2);
      copy = document.createElement('canvas');
      copy.width = Math.max(1, Math.round(big.width * k)); copy.height = Math.max(1, Math.round(big.height * k));
      const g = copy.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, copy.width, copy.height);
      small.set(big, copy);
    }
    t.dispose(); t.image = copy; t.needsUpdate = true;
  }
  for (const big of small.keys()) big.width = big.height = 0; // hand its memory back now, not whenever it is collected
}

function forget() { this.array = null; }

/** Only for geometry that never changes again: the merged tiles. */
function release(objects) {
  const done = new Set();
  for (const { geometry: g } of objects) {
    if (done.has(g)) continue;
    done.add(g);
    for (const a of [...Object.values(g.attributes), g.index]) a?.onUpload(forget);
  }
}

export function slim(scene, lod, limit) {
  shrink(scene, limit);
  release([...lod.tiles.children, ...lod.inner.filter(q => !q.furn).map(q => q.o), ...lod.see.map(q => q.o)]);
}
