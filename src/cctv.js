// The CCTV room (B2-101): a wall of screens showing the campus live, and a desk to watch any camera from.
// The cameras are the `cctv` items in map.js; each feed is the game's own scene drawn from there into a texture.
import * as THREE from 'three';
import { drawMark } from './logo.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { floorAt, lineBlocked, addSolid } from './world.js';
import { sound } from './audio.js';
import { CONTROL, roomGroup, chair } from './rooms.js';

const ROOM = 5;        // the item in map.js where you stand to use the desk
const DWELL = 7;       // seconds a screen on the wall stays on one camera

export function createCCTV({ scene, M, renderer, campus, TH, player, you, combat, survey, off }) {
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
    cam.rotation.reorder('YXZ'); cam.updateMatrixWorld();
    // the control pad turns it from where it was mounted
    return { name: i.label.replace(/^CCTV:\s*/, ''), x, y, h, cam, rest: { yaw: cam.rotation.y, pitch: cam.rotation.x }, block: i.in && campus.plan.find(b => b.id === i.in) || null };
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

  // ---------- no signal: what every screen shows once the cameras are off ----------
  const snow = document.createElement('canvas'); snow.width = 480; snow.height = 270;
  const blank = new THREE.CanvasTexture(snow); blank.colorSpace = THREE.SRGBColorSpace;
  const grain = document.createElement('canvas'); grain.width = 160; grain.height = 90;
  let drawnAt = -1;
  function noSignal(into) {
    const now = Math.floor(performance.now() / 90);
    if (now !== drawnAt) { // the snow moves, and a bar rolls down through it
      drawnAt = now;
      const n = grain.getContext('2d'), px = n.createImageData(160, 90);
      for (let i = 0; i < px.data.length; i += 4) { const v = Math.random() * 90; px.data.set([v, v, v + 6, 255], i); }
      n.putImageData(px, 0, 0);
      const g = snow.getContext('2d');
      g.imageSmoothingEnabled = false; g.drawImage(grain, 0, 0, 480, 270);
      g.fillStyle = '#ffffff18'; g.fillRect(0, (now * 11) % 310 - 40, 480, 40);
      ['#c9c9c9', '#c9c936', '#36c9c9', '#36c936', '#c936c9', '#c93636', '#3636c9'].forEach((color, i) => { g.fillStyle = color; g.fillRect(i * 480 / 7, 214, 480 / 7 + 1, 56); });
      g.fillStyle = '#000d'; g.fillRect(100, 86, 280, 82);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.font = '800 46px system-ui'; g.fillText('NO SIGNAL', 240, 116);
      g.fillStyle = '#ff4a3d'; g.font = '700 18px system-ui'; g.fillText('CAMERA OFFLINE', 240, 150);
      blank.needsUpdate = true;
    }
    quad.material.map = blank;
    renderer.setRenderTarget(into); quad.render(renderer); renderer.setRenderTarget(null);
  }
  let cutTo = null, hiss = 0; // while the cutscene plays, how many screens have gone
  const gone = () => cutTo ?? (off() ? wall.length : 0);

  // ---------- the room ----------
  // Laid out in metres from its middle: the video wall is on the -x side, the campus map on +x, servers on -z.
  const wall = [];
  let board = null, leds = null;
  if (spot && cameras.length) {
    const room = roomGroup(campus, CONTROL), { box, panel, solid } = room;
    screens = room.group;
    const W = -2.6, E = 2.84, N = 2.94, S = -2.6, TOP = 3.3; // inside the window frames; the south-west corner is cut at 45°
    const lining = solid('#151b26'), trim = solid('#2b3444'), dark = solid('#0c0f14'), steel = solid('#5a6473', { metalness: 0.5, roughness: 0.4 });
    const glow = color => solid(color, { emissive: color, emissiveIntensity: 1.3 });
    // walls lined in dark acoustic panel, with the two doorways left clear
    const along = (axis, at, a, b, y0 = 0, y1 = TOP) => axis === 'x'
      ? box(b - a, y1 - y0, 0.05, lining, (a + b) / 2, (y0 + y1) / 2, at)
      : box(0.05, y1 - y0, b - a, lining, at, (y0 + y1) / 2, (a + b) / 2);
    along('z', W + 0.03, -1.4, N);
    along('x', S + 0.03, -1.4, E);
    box(1.68, TOP, 0.05, lining, -2.0, TOP / 2, -2.0, Math.PI / 4); // across the cut corner
    along('x', N - 0.03, W, 1.34); along('x', N - 0.03, 1.34, 2.38, 2.15); along('x', N - 0.03, 2.38, E);
    along('z', E - 0.03, S, -2.8); along('z', E - 0.03, -2.8, -1.76, 2.15); along('z', E - 0.03, -1.76, N);
    // a lit line round the top of the room, and a floor of dark raised tiles
    const strip = (w, d, x, z, ry) => box(w, 0.03, d, glow('#2f7bff'), x, TOP - 0.04, z, ry);
    strip(E + 1.4, 0.03, (E - 1.4) / 2, S + 0.08); strip(E - W - 0.2, 0.03, (W + E) / 2, N - 0.08);
    strip(0.03, N + 1.3, W + 0.08, (N - 1.4) / 2); strip(0.03, N - S - 0.2, E - 0.08, (S + N) / 2); strip(1.6, 0.03, -1.95, -1.95, Math.PI / 4);
    const floor = panel(E - W, N - S, (g, w, h) => {
      g.fillStyle = '#1b212c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2e3849'; g.lineWidth = 3;
      for (let x = 0; x <= w; x += 64 * 0.6 / 0.6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }, (W + E) / 2, 0.012, (S + N) / 2, 0, 110);
    floor.mesh.rotation.x = -Math.PI / 2;

    // a screen set into a wall, facing into the room (ry turns it to suit), with a name strip along its foot
    const screen = (x, y, z, w, ry, sharp) => {
      const h = w * 9 / 16, t = target(sharp ? 768 : 384, sharp ? 432 : 216);
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; screens.add(g);
      box(w + 0.07, h + 0.07, 0.05, dark, 0, 0, 0, 0, g);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t.texture }));
      face.position.z = 0.028; g.add(face);
      const sw = Math.min(w, 1.35);
      const tag = document.createElement('canvas'); tag.width = 512; tag.height = 56;
      const map = new THREE.CanvasTexture(tag); map.colorSpace = THREE.SRGBColorSpace;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 56 / 512), new THREE.MeshBasicMaterial({ map, transparent: true }));
      strip.position.set(-w / 2 + sw / 2, -h / 2 + sw * 28 / 512, 0.03); g.add(strip);
      wall.push({ t, tag, map, n: -1 });
      return t;
    };
    // the video wall: one huge screen, three down each side of it and two above
    const X = W + 0.09, FACE = Math.PI / 2;
    screen(X, 1.72, 0, 2.68, FACE, true);
    for (const side of [-1, 1]) for (const y of [2.6, 1.8, 1.0]) screen(-2.04, y, side * 1.84, 1.22, FACE + side * -Math.PI / 4); // the two wings
    for (const z of [-0.68, 0.68]) screen(X, 2.9, z, 1.05, FACE);
    // four more on the side wall
    for (const x of [-1.75, -0.28]) for (const y of [2.3, 1.42]) screen(x, y, N - 0.09, 1.38, Math.PI);
    // the campus map, with every bot on it
    box(0.06, 2.06, 2.96, trim, E - 0.08, 1.7, 0.6);
    board = panel(2.86, 1.96, () => {}, E - 0.115, 1.7, 0.6, -Math.PI / 2, 200);
    // server racks, their lamps blinking
    leds = [];
    for (const x of [-0.75, 0, 0.75]) {
      box(0.68, 2.15, 0.55, dark, x, 1.075, S + 0.34);
      leds.push(panel(0.56, 1.95, () => {}, x, 1.1, S + 0.621, 0, 128));
      addSolid(...(() => { const p = room.wp(CONTROL.at[0] + x, CONTROL.at[1] + S + 0.34); return [p.x, p.y]; })(), 0.4);
    }
    panel(2.0, 0.5, (g, w, h) => {
      g.fillStyle = '#0b1f3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#53e0ff'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
      drawMark(g, h * 0.5, h * 0.5, h * 0.34);
      g.fillStyle = '#fff'; g.font = `800 ${h * 0.3}px system-ui`; g.textAlign = 'center'; g.fillText('CCTV CONTROL', w / 2 + h * 0.4, h * 0.5);
      g.fillStyle = '#53e0ff'; g.font = `600 ${h * 0.2}px system-ui`; g.fillText('B2-101 · BLUE LOCUS ROBOTICS', w / 2 + h * 0.4, h * 0.79);
    }, 1.15, 2.5, S + 0.07);

    // the console: a long desk facing the video wall, with a wing turned in at each end
    const desk = (x, z, len, turn) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn; screens.add(g);
      box(0.72, 0.06, len, trim, 0, 0.76, 0, 0, g); box(0.02, 0.04, len, glow('#2f7bff'), 0.37, 0.76, 0, 0, g);
      box(0.08, 0.72, len - 0.1, dark, -0.26, 0.37, 0, 0, g);
      for (const e of [-1, 1]) box(0.62, 0.73, 0.06, dark, 0, 0.365, e * (len / 2 - 0.05), 0, g);
      return g;
    };
    const centre = desk(-1.3, 0, 2.1, 0), wings = [desk(-1.04, 1.4, 0.8, -0.65), desk(-1.04, -1.4, 0.8, 0.65)];
    // its monitors show three of the feeds, low enough to see the wall over
    [[centre, -0.62], [centre, 0.62], [wings[0], 0], [wings[1], 0]].forEach(([g, z], k) => {
      box(0.035, 0.3, 0.5, dark, -0.2, 1.0, z, 0, g); box(0.04, 0.08, 0.05, dark, -0.2, 0.82, z, 0, g);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.27), new THREE.MeshBasicMaterial({ map: wall[k + 1].t.texture }));
      face.rotation.y = Math.PI / 2; face.position.set(-0.18, 1.0, z); g.add(face);
    });
    box(0.17, 0.02, 0.5, dark, 0.12, 0.8, -0.55, 0, centre);                       // keyboard
    // the control pad: camera keys, a joystick to turn them and a wheel to zoom
    box(0.36, 0.04, 0.62, dark, 0.05, 0.81, 0.2, 0, centre);
    const keys = panel(0.6, 0.34, (g, w, h) => {
      g.fillStyle = '#20262f'; g.fillRect(0, 0, w, h); g.textAlign = 'center';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = r === 0 && c === 0 ? '#ff4a3d' : (r + c) % 3 ? '#8fa0b8' : '#53e0ff'; g.fillRect(14 + c * 30, 14 + r * 32, 24, 24); g.fillStyle = '#10151d'; g.font = '700 13px system-ui'; g.fillText(r * 4 + c + 1, 26 + c * 30, 31 + r * 32); }
      g.fillStyle = '#9fb0c8'; g.font = '700 18px system-ui'; g.fillText('PTZ CONTROL', w * 0.75, 22);
    }, 0.05, 0.832, 0.2, 0, 300, centre);
    keys.mesh.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    box(0.03, 0.14, 0.03, steel, 0.08, 0.9, 0.04, 0, centre); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), glow('#ff4a3d')); knob.position.set(0.08, 0.98, 0.04); centre.add(knob);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 24), steel); wheel.position.set(0.09, 0.845, 0.46); centre.add(wheel);
    box(0.08, 0.1, 0.08, solid('#e8892b'), 0.1, 0.84, -0.95, 0, centre);              // mug
    box(0.14, 0.05, 0.2, dark, -0.05, 0.81, 0.88, 0, centre); box(0.05, 0.05, 0.19, trim, -0.05, 0.85, 0.88, 0, centre); // desk phone
    chair(room, -0.55, 0.85, Math.PI / 2 - 0.3); chair(room, -0.5, -0.95, Math.PI / 2 + 0.25);
    scene.add(screens);
    screens.updateMatrixWorld();
    const block = (x, z, r) => { const p = screens.localToWorld(new THREE.Vector3(x, 0, z)); addSolid(p.x, -p.z, r); };
    for (const z of [-0.75, -0.25, 0.25, 0.75]) block(-1.3, z, 0.34);
    for (const z of [-1.4, 1.4]) block(-1.05, z, 0.34);
  }

  // the map board and the rack lamps, redrawn twice a second
  function tick(t) {
    if (!board) return;
    const c = board.canvas, g = c.getContext('2d');
    survey(g, c.width, c.height);
    board.map.needsUpdate = true;
    leds.forEach((l, i) => {
      const x = l.canvas.getContext('2d'), w = l.canvas.width, h = l.canvas.height;
      x.fillStyle = '#10141b'; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 13; k++) {
        x.fillStyle = '#232a35'; x.fillRect(5, 6 + k * 19, w - 10, 15);
        for (let n = 0; n < 4; n++) { const on = Math.sin(t * 7 + i * 5 + k * 3.1 + n * 1.7) > -0.2; x.fillStyle = on ? (n === 3 ? '#ffb347' : '#3ce86b') : '#1a3b25'; x.fillRect(11 + n * 9, 11 + k * 19, 5, 5); }
      }
      l.map.needsUpdate = true;
    });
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

  // until you turn them off, a camera that sees you calls the bots to where you are
  let looked = 0;
  function spot_(dt) {
    if ((looked -= dt) > 0 || player.hp <= 0 || player.unseen) return false;
    looked = 1;
    const at = { x: player.x, y: player.y, h: player.h };
    if (!cameras.some(c => Math.abs(c.h - at.h) < 2 && Math.hypot(c.x - at.x, c.y - at.y) < 14 && !lineBlocked(c, at, at.h + 1.6))) return false;
    looked = 12; // once seen, a while before it calls again
    combat.alarm(at, 35);
    return combat.bots.some(b => b.state === 'alert');
  }

  let clock = 0, frame = 0, turn = 0, drawn = -1;
  /** Keep the wall alive while you are in or near the room: one screen is redrawn every few frames. */
  function ambient(dt) {
    if (open || !screens) return;
    const here = inRoom();
    if (here) clock += dt;
    if (here && Math.floor(clock * 2) !== drawn) tick((drawn = Math.floor(clock * 2)) / 2);
    const shown = wall.map((_, k) => (Math.floor(clock / DWELL) * wall.length + k) % cameras.length);
    combat.watch(here ? shown.map(n => cameras[n]) : []);
    if (!here) return;
    const dead = gone();
    if (dead && cutTo === null && (hiss -= dt) <= 0) { hiss = 1.5 + Math.random() * 3; sound('static'); }
    // the big screen is the last to go
    for (let k = wall.length - dead; k < wall.length; k++) noSignal(wall[k].t);
    if (++frame % 3) return;
    const k = turn++ % wall.length, s = wall[k];
    if (s.n !== shown[k]) name(s, cameras[s.n = shown[k]], s.n);
    if (k < wall.length - dead) capture(cameras[s.n], s.t);
  }

  /** The cutscene's view of the video wall, drawing in as `k` goes from 0 to 1. */
  function film(camera, k) {
    const at = screens.localToWorld(new THREE.Vector3(2.3 - k * 0.9, 0, 0.35)), to = screens.localToWorld(new THREE.Vector3(-2.6, 0, 0));
    const p = screens.position, base = TH(p.x, p.z) + floorAt(p.x, -p.z, screens.userData.level, 0.5);
    camera.position.set(at.x, base + 1.95, at.z); camera.lookAt(to.x, base + 1.75, to.z);
    camera.fov = 72; camera.updateProjectionMatrix();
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

  /** Turn or zoom the camera being watched alone. */
  function steer(pan, tilt, zoom) {
    if (solo === null) return;
    const c = cameras[solo], cam = c.cam;
    cam.rotation.y = THREE.MathUtils.clamp(cam.rotation.y + pan * 0.07, c.rest.yaw - 1.4, c.rest.yaw + 1.4);
    cam.rotation.x = THREE.MathUtils.clamp(cam.rotation.x + tilt * 0.05, -1.1, 0.3);
    cam.fov = THREE.MathUtils.clamp(cam.fov * (zoom > 0 ? 0.87 : zoom < 0 ? 1.15 : 1), 20, 75);
    if (!pan && !tilt && !zoom) { cam.rotation.set(c.rest.pitch, c.rest.yaw, 0); cam.fov = 70; }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  document.querySelectorAll('#cctv-pad [data-ptz]').forEach(b => b.onclick = () => steer(...b.dataset.ptz.split(',').map(Number)));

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
    spot: spot_,
    film,
    cut(n) { cutTo = n; },
    get screens() { return wall.length; },
    close,
    show(after) {
      if (!cameras.length) return;
      open = true; onClose = after; health = player.hp;
      $('cctv').hidden = false; document.body.classList.add('watching');
      look(null);
    },
    key(code) {
      const by = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0;
      const ptz = { KeyA: [1, 0, 0], KeyD: [-1, 0, 0], KeyW: [0, 1, 0], KeyS: [0, -1, 0], KeyE: [0, 0, 1], KeyQ: [0, 0, -1], Equal: [0, 0, 1], Minus: [0, 0, -1], KeyR: [0, 0, 0] }[code];
      if (by) look(solo === null ? null : (solo + by + cameras.length) % cameras.length, page = solo === null ? (page + by + pages()) % pages() : page);
      else if (ptz) steer(...ptz);
      else if (code === 'KeyG') look(null);
      else if (/^Digit[1-4]$/.test(code) && solo === null) { const n = page * tiles.length + Number(code[5]) - 1; if (n < cameras.length) look(n); }
      else if (code === 'Escape' || code === 'KeyF') close(true);
    },
    /** Drawn in place of the game while you are at the desk. Returns false once something has hit you. */
    monitor(exposure) {
      if (player.hp < health) return false;
      health = player.hp;
      const shown = onTiles(), k = turn++ % shown.length;
      if (off()) shown.forEach((_, i) => noSignal(solo === null ? small[i] : big));
      else if (solo === null || turn % 2) capture(cameras[shown[k]], solo === null ? small[k] : big);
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
