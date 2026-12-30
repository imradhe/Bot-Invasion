// The CCTV room (B2-101): a wall of screens showing the campus live, and a desk to watch any camera from.
// The cameras are the `cctv` items in map.js; each feed is the game's own scene drawn from there into a texture.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { floorAt, lineBlocked, addSolid } from './world.js';

const ROOM = 5;        // the item in map.js where you stand to use the desk
const WALL = 2.82;     // metres from there to the wall the screens hang on
const DWELL = 7;       // seconds a screen on the wall stays on one camera

export function createCCTV({ scene, M, renderer, campus, TH, player, you, combat }) {
  const $ = id => document.getElementById(id);
  const spot = M.places.items.find(i => i.id === ROOM);

  // ---------- cameras ----------
  const cameras = M.places.items.filter(i => i.kind === 'cctv').map(i => {
    const [x, y] = i.at, h = i.h || 0, up = i.in ? 2.6 : 5;
    // look down whichever way is open the furthest
    const reach = a => { let d = 2; while (d < 30 && !lineBlocked({ x, y }, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }, h + 1.6)) d += 2; return d; };
    const sweep = Array.from({ length: 24 }, (_, k) => reach(k * Math.PI / 12));
    const open = k => sweep[(k + 23) % 24] + sweep[k] * 2 + sweep[(k + 1) % 24];
    const best = sweep.reduce((b, _, k) => open(k) > open(b) ? k : b, 0) * Math.PI / 12;
    const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.2, 700);
    const base = TH(x, -y) + floorAt(x, y, h, i.in ? 0.5 : 0.8);
    cam.position.set(x, base + up, -y);
    cam.lookAt(x + Math.cos(best) * 8, base + (i.in ? 0.9 : 1.2), -y - Math.sin(best) * 8);
    cam.updateMatrixWorld();
    return { name: i.label.replace(/^CCTV:\s*/, ''), x, y, cam, block: i.in && campus.plan.find(b => b.id === i.in) || null };
  });

  const target = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  let screens = null;

  // draw what one camera sees into a texture
  function capture(c, into) {
    const p = c.cam.position, floor = p.y - TH(p.x, p.z), mine = you.visible;
    campus.updateLod(campus.L, campus.plan, p, floor, c.block);
    campus.palIn.visible = Math.hypot(p.x + 320, p.z - 55) < 145;
    campus.forest.update(p, c.cam, floor);
    campus.sky.dome.position.copy(p); campus.sky.dome.updateMatrixWorld();
    you.visible = true; if (screens) screens.visible = false; // a screen cannot show itself
    renderer.setRenderTarget(into); renderer.render(scene, c.cam); renderer.setRenderTarget(null);
    you.visible = mine; if (screens) screens.visible = true;
  }

  // ---------- the room ----------
  const wall = [];
  if (spot && cameras.length) {
    const xf = campus.w.xf?.[spot.in], r = xf?.r || [1, 0];
    const [x, y] = spot.at;
    screens = new THREE.Group();
    screens.position.set(x, 0, -y); screens.rotation.y = Math.atan2(-r[0], r[1]); // local -z is towards the wall
    screens.userData.level = spot.h || 0;
    const solid = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
    const box = (w, h, d, material, bx, by, bz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(bx, by, bz); screens.add(m); return m; };
    const dark = solid('#14181f'), steel = solid('#4a525c');
    box(5.95, 3.1, 0.06, solid('#0b0e13'), 0, 1.75, -WALL - 0.02);
    // one huge screen, three down each side of it and two above
    const layout = [[0, 1.72, 2.6], [-2.1, 2.55, 1.45], [-2.1, 1.7, 1.45], [-2.1, 0.85, 1.45], [2.1, 2.55, 1.45], [2.1, 1.7, 1.45], [2.1, 0.85, 1.45], [-0.66, 2.88, 1.24], [0.66, 2.88, 1.24]];
    layout.forEach(([sx, sy, w], n) => {
      const h = w * 9 / 16, t = n ? target(384, 216) : target(768, 432);
      box(w + 0.08, h + 0.08, 0.05, dark, sx, sy, -WALL + 0.02);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t.texture }));
      face.position.set(sx, sy, -WALL + 0.055); screens.add(face);
      const tag = document.createElement('canvas'); tag.width = 512; tag.height = 56;
      const map = new THREE.CanvasTexture(tag); map.colorSpace = THREE.SRGBColorSpace;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w, 1.45), Math.min(w, 1.45) * 56 / 512), new THREE.MeshBasicMaterial({ map, transparent: true }));
      strip.position.set(sx - w / 2 + Math.min(w, 1.45) / 2, sy - h / 2 + Math.min(w, 1.45) * 28 / 512, -WALL + 0.06); screens.add(strip);
      wall.push({ t, tag, map, n: -1 });
    });
    // the desk, with its own little monitors and a keyboard
    box(2.4, 0.07, 0.7, steel, 0, 0.82, -1.25);
    for (const lx of [-1.12, 1.12]) box(0.08, 0.8, 0.62, dark, lx, 0.4, -1.25);
    for (const mx of [-0.75, 0, 0.75]) {
      box(0.62, 0.36, 0.03, dark, mx, 1.1, -1.45); box(0.05, 0.1, 0.05, dark, mx, 0.9, -1.45);
      box(0.56, 0.3, 0.005, solid('#0c2a33', { emissive: '#1f7a8c', emissiveIntensity: 0.6 }), mx, 1.1, -1.43);
    }
    box(0.6, 0.025, 0.2, dark, 0, 0.87, -1.05);
    scene.add(screens);
    screens.updateMatrixWorld();
    for (const dx of [-0.85, 0, 0.85]) { const p = screens.localToWorld(new THREE.Vector3(dx, 0, -1.25)); addSolid(p.x, -p.z, 0.3); }
  }

  function name(screen, c, n) {
    const g = screen.tag.getContext('2d');
    g.clearRect(0, 0, 512, 56); g.fillStyle = '#000c'; g.fillRect(0, 0, 512, 56);
    g.fillStyle = '#ff4a3d'; g.beginPath(); g.arc(24, 28, 9, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '600 27px system-ui'; g.textBaseline = 'middle'; g.fillText(`CAM ${n + 1} · ${c.name}`, 44, 30, 458);
    screen.map.needsUpdate = true;
  }

  const near = () => !!spot && Math.hypot(player.x - spot.at[0], player.y - spot.at[1]) < 2.8 && Math.abs(player.h - (spot.h || 0)) < 1;
  const inRoom = () => !!spot && Math.hypot(player.x - spot.at[0], player.y - spot.at[1]) < 12 && Math.abs(player.h - (spot.h || 0)) < 1.5;

  let clock = 0, frame = 0, turn = 0;
  /** Keep the wall alive while you are in or near the room: one screen is redrawn every few frames. */
  function ambient(dt) {
    if (open || !screens) return;
    const here = inRoom();
    if (here) clock += dt;
    const shown = wall.map((_, k) => (Math.floor(clock / DWELL) * wall.length + k) % cameras.length);
    combat.watch(here ? shown.map(n => cameras[n]) : []);
    if (!here || ++frame % 4) return;
    const k = turn++ % wall.length, s = wall[k];
    if (s.n !== shown[k]) name(s, cameras[s.n = shown[k]], s.n);
    capture(cameras[s.n], s.t);
  }

  // ---------- the desk: any camera, full screen ----------
  let open = false, solo = null, page = 0, health = 0, onClose = null;
  const tiles = [...document.querySelectorAll('#cctv .feed')];
  const small = tiles.map(() => target(640, 360)), big = target(1280, 720);
  const quad = new FullScreenQuad(new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false }));
  const pages = () => Math.ceil(cameras.length / tiles.length);
  const onTiles = () => solo !== null ? [solo] : tiles.map((_, k) => page * tiles.length + k).filter(n => n < cameras.length);

  const list = $('cctv-list');
  cameras.forEach((c, n) => {
    const b = document.createElement('button'); b.textContent = `${n + 1}. ${c.name}`;
    b.onclick = () => look(n); list.append(b);
  });
  tiles.forEach((el, k) => el.onclick = () => solo === null ? look(page * tiles.length + k) : look(null));
  $('cctv-leave').onclick = () => close(true);

  function look(n) {
    solo = n;
    if (n !== null) page = Math.floor(n / tiles.length);
    for (const t of [...small, big]) { renderer.setRenderTarget(t); renderer.clear(); }
    renderer.setRenderTarget(null); turn = 0;
    const shown = onTiles();
    tiles.forEach((el, k) => {
      el.hidden = k >= shown.length;
      if (!el.hidden) el.querySelector('span').textContent = `CAM ${shown[k] + 1} · ${cameras[shown[k]].name}`;
    });
    $('cctv').classList.toggle('solo', solo !== null);
    $('cctv-page').textContent = solo === null ? `Page ${page + 1} of ${pages()}` : `Camera ${solo + 1} of ${cameras.length}`;
    [...list.children].forEach((b, i) => b.classList.toggle('on', shown.includes(i)));
    list.children[shown[0]]?.scrollIntoView({ block: 'nearest' });
    combat.watch(shown.map(i => cameras[i]));
  }

  function close(back) {
    if (!open) return;
    open = false; $('cctv').hidden = true; document.body.classList.remove('watching');
    combat.watch([]);
    if (back) onClose?.();
  }

  return {
    get open() { return open; },
    near,
    ambient,
    close,
    show(after) {
      if (!cameras.length) return;
      open = true; onClose = after; health = player.hp;
      $('cctv').hidden = false; document.body.classList.add('watching');
      look(null);
    },
    key(code) {
      const by = ['ArrowRight', 'KeyD'].includes(code) ? 1 : ['ArrowLeft', 'KeyA'].includes(code) ? -1 : 0;
      if (by) look(solo === null ? null : (solo + by + cameras.length) % cameras.length, page = solo === null ? (page + by + pages()) % pages() : page);
      else if (code === 'KeyG') look(null);
      else if (/^Digit[1-4]$/.test(code) && solo === null) { const n = page * tiles.length + Number(code[5]) - 1; if (n < cameras.length) look(n); }
      else if (code === 'Escape' || code === 'KeyF') close(true);
    },
    /** Drawn in place of the game while you are at the desk. Returns false once something has hit you. */
    monitor(exposure) {
      if (player.hp < health) return false;
      health = player.hp;
      const shown = onTiles(), k = turn++ % shown.length;
      if (solo === null || turn % 2) capture(cameras[shown[k]], solo === null ? small[k] : big);
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure;
      renderer.setRenderTarget(null); renderer.clear();
      renderer.setScissorTest(true);
      shown.forEach((_, i) => {
        const box = tiles[i].getBoundingClientRect(), y = innerHeight - box.bottom;
        renderer.setViewport(box.left, y, box.width, box.height); renderer.setScissor(box.left, y, box.width, box.height);
        quad.material.map = (solo === null ? small[i] : big).texture;
        quad.render(renderer);
      });
      renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
      renderer.toneMapping = THREE.NoToneMapping;
      return true;
    },
  };
}
