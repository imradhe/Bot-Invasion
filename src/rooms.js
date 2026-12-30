// The rooms the story furnishes itself: the Blue Locus office and the CCTV room. Their stock furniture is taken out
// before the campus is built, and each gets a group laid out in the building's own (u, v) coordinates.
import * as THREE from 'three';

export const OFFICE = { b: 'vindhya', f: 1, u: [11.3, 23.55], v: [32.8, 41.1], at: [18, 37] };
export const CONTROL = { b: 'vindhya', f: 0, u: [-63.6, -57.7], v: [-22.65, -16.65], at: [-60.56, -19.62] };

// the Prayas Shala hall, which is the 3D printing lab
export const PRINT = { b: 'vindhya', f: 0, u: [-36.7, -26.8], v: [-3.9, 3.9], at: [-31.7, 0] };

/** Take the desks, chairs and cupboards out of those rooms. `fl` is data/floors.json, before anything is built. */
export function clearRooms(fl) {
  for (const room of [OFFICE, CONTROL, PRINT]) {
    const floor = fl[room.b].floors[room.f], inside = (u, v) => u > room.u[0] && u < room.u[1] && v > room.v[0] && v < room.v[1];
    for (const k of ['tables', 'chairs', 'shelves']) floor[k] = floor[k].filter(t => !inside(t[0], t[1]));
    floor.fit = (floor.fit || []).filter(t => !inside(t[1], t[2]));
  }
}

/** The doors placed or taken out in the map editor (bots.html), added to data/floors.json before anything is built. */
export function placeDoors(fl, xf, { doors = [], noDoors = [] }) {
  const local = (id, [x, y]) => { const { o, r, d } = xf[id]; return [(x - o[0]) * r[0] + (y - o[1]) * r[1], (x - o[0]) * d[0] + (y - o[1]) * d[1]]; };
  for (const n of noDoors) {
    const floor = fl[n.in]?.floors[n.f];
    if (!floor) continue;
    const [u, v] = local(n.in, n.at), here = d => Math.hypot(d[0] - u, d[1] - v) < 0.3;
    floor.open = [...(floor.open || []), ...floor.doors.flatMap((d, i) => here(d) ? [i] : [])];
    floor.extra = (floor.extra || []).filter(d => !here(d));
  }
  for (const d of doors) {
    const floor = fl[d.in]?.floors[d.f];
    if (!floor) continue;
    const a = local(d.in, d.a), b = local(d.in, d.b), u = (a[0] + b[0]) / 2, v = (a[1] + b[1]) / 2, w = Math.hypot(b[0] - a[0], b[1] - a[1]), th = Math.atan2(b[1] - a[1], b[0] - a[0]);
    // it swings towards whichever room is nearest the doorway
    const room = floor.rooms.filter(r => r[0] && !/corridor|lobby|passage|entrance|foyer/i.test(r[0])).sort((p, q) => Math.hypot(p[2] - u, p[3] - v) - Math.hypot(q[2] - u, q[3] - v))[0];
    const side = room && -Math.sin(th) * (room[2] - u) + Math.cos(th) * (room[3] - v) < 0 ? -1 : 1;
    (floor.extra ||= []).push([u, v, w, th, u - Math.sin(th) * side * 0.3, v + Math.cos(th) * side * 0.3]);
  }
}

/** A group standing at the room's centre, its +x along u and +z along v. Add what you like in metres from there. */
export function roomGroup(campus, room) {
  const xf = campus.w.xf[room.b], B = campus.fl[room.b];
  const wp = (u, v) => ({ x: xf.o[0] + u * xf.r[0] + v * xf.d[0], y: xf.o[1] + u * xf.r[1] + v * xf.d[1] });
  const centre = wp(...room.at), group = new THREE.Group();
  group.position.set(centre.x, 0, -centre.y); group.rotation.y = Math.atan2(xf.r[1], xf.r[0]);
  group.userData.level = B.base + room.f * B.H;
  const local = (u, v) => [u - room.at[0], v - room.at[1]];
  const solid = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...extra });
  const box = (w, h, d, material, x, y, z, ry = 0, parent = group) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof material === 'string' ? solid(material) : material);
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
  };
  /** A flat painted panel facing +z, turned by ry. */
  const panel = (w, h, draw, x, y, z, ry = 0, px = 256, parent = group) => {
    const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    draw(c.getContext('2d'), c.width, c.height, map);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }));
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return { mesh: m, canvas: c, map };
  };
  return { group, wp, local, solid, box, panel };
}

/** A swivel chair, its back towards +z. */
export function chair(room, x, z, turn = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn; room.group.add(g);
  const seat = '#232830', steel = '#8b929c';
  room.box(0.5, 0.09, 0.48, seat, 0, 0.49, 0, 0, g); room.box(0.46, 0.62, 0.08, seat, 0, 0.91, 0.25, 0, g);
  room.box(0.06, 0.4, 0.06, steel, 0, 0.25, 0, 0, g);
  for (let k = 0; k < 5; k++) room.box(0.3, 0.04, 0.05, steel, Math.cos(k * 1.2566) * 0.15, 0.06, -Math.sin(k * 1.2566) * 0.15, k * 1.2566, g);
  for (const side of [-0.29, 0.29]) room.box(0.05, 0.05, 0.32, seat, side, 0.68, 0.05, 0, g);
  return g;
}

// ---------- Blue Locus Robotics ----------
export function furnishOffice({ scene, campus, addSolid }) {
  const room = roomGroup(campus, OFFICE), { group, local, box, panel, solid } = room;
  const logo = new Image(); logo.src = 'assets/blue-locus/logo.svg';
  // the sign: the logo on a white board in a navy frame
  const sign = (w, x, y, z, ry) => {
    const h = w * 180 / 640;
    box(w + 0.1, h + 0.1, 0.04, '#0b1f3a', x, y, z, ry);
    panel(w, h, (g, W, H, map) => {
      const paint = () => { g.drawImage(logo, 0, 0, W, H); map.needsUpdate = true; };
      logo.complete ? paint() : logo.addEventListener('load', paint);
    }, x + Math.sin(ry) * 0.025, y, z + Math.cos(ry) * 0.025, ry, 220);
  };
  const [east] = local(23.5, 0), [, mid] = local(0, 37.3);
  sign(3.1, east - 0.04, 2.25, mid, -Math.PI / 2);   // inside, over the whole end wall
  // outside, over each way in: the logo, and the name plate under it
  for (const d of campus.fl[OFFICE.b].floors[OFFICE.f].extra || []) {
    const [u, v, w, th, ru, rv] = d;
    if (!(ru > OFFICE.u[0] && ru < OFFICE.u[1] && rv > OFFICE.v[0] && rv < 35)) continue; // the ways in from the cafe
    let nu = -Math.sin(th), nv = Math.cos(th);
    if (nu * (ru - u) + nv * (rv - v) > 0) { nu = -nu; nv = -nv; } // away from the room
    const [x, z] = local(u + nu * 0.12, v + nv * 0.12), ry = Math.atan2(nu, nv), wide = Math.max(1.2, Math.min(1.7, w + 0.2));
    sign(wide, x, 2.62, z, ry);
    panel(wide, 0.2, (g, W, H) => {
      g.fillStyle = '#0b1f3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${H * 0.55}px system-ui`; g.fillText('BLUE LOCUS ROBOTICS', W / 2, H / 2, W - 20);
    }, x + nu * 0.03, 2.27, z + nv * 0.03, ry, 300);
  }
  // a blue floor mat with the name
  const mat = panel(3.4, 2.2, (g, W, H) => {
    g.fillStyle = '#10294d'; g.fillRect(0, 0, W, H); g.strokeStyle = '#2f7bff'; g.lineWidth = 14; g.strokeRect(20, 20, W - 40, H - 40);
    g.fillStyle = '#53e0ff'; g.font = `800 ${H / 6}px system-ui`; g.textAlign = 'center'; g.fillText('BLUE LOCUS', W / 2, H * 0.55);
    g.fillStyle = '#9fb6d8'; g.font = `600 ${H / 12}px system-ui`; g.fillText('R O B O T I C S', W / 2, H * 0.72);
  }, 0, 0.015, 0, 0, 200);
  mat.mesh.rotation.x = -Math.PI / 2;
  const desk = (x, z, ry) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    box(1.5, 0.05, 0.7, '#c9b08a', 0, 0.74, 0, 0, g);
    for (const e of [-0.7, 0.7]) box(0.05, 0.72, 0.64, '#2b3440', e, 0.36, 0, 0, g);
    for (const e of [-0.3, 0.3]) {
      box(0.52, 0.31, 0.025, '#14181f', e, 1.05, -0.2, 0, g); box(0.04, 0.12, 0.04, '#14181f', e, 0.83, -0.2, 0, g);
      box(0.48, 0.27, 0.004, solid('#0d2440', { emissive: '#2f7bff', emissiveIntensity: 0.55 }), e, 1.05, -0.185, 0, g);
    }
    box(0.46, 0.02, 0.16, '#2b3440', 0, 0.775, 0.12, 0, g);
    chair(room, x + Math.sin(ry) * 0.72, z + Math.cos(ry) * 0.72, ry);
  };
  const [, north] = local(0, 40.45);
  for (const u of [16.1, 18.6, 21.1]) desk(local(u, 0)[0], north, Math.PI);
  // the workbench the locator sits on, with a half-built rover and a drone
  box(2.6, 0.08, 0.9, '#8a6440', 0, 0.82, 0);
  for (const x of [-1.2, 1.2]) for (const z of [-0.36, 0.36]) box(0.08, 0.8, 0.08, '#4a525c', x, 0.4, z);
  box(0.55, 0.14, 0.36, '#dfe6ef', -0.8, 0.99, 0);
  for (const x of [-1.05, -0.55]) for (const z of [-0.22, 0.22]) box(0.16, 0.16, 0.07, '#14181f', x, 0.94, z);
  box(0.2, 0.08, 0.2, '#2f7bff', -0.8, 1.1, 0);
  box(0.2, 0.09, 0.2, '#14181f', 0.85, 0.96, 0.02);
  for (const a of [0.785, -0.785]) box(0.72, 0.025, 0.05, '#4a525c', 0.85, 0.97, 0.02, a);
  for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) box(0.24, 0.008, 0.035, '#53e0ff', 0.85 + x, 1.0, 0.02 + z);
  // whiteboard with the plan of the system they built
  const [bx, bz] = local(17.6, 33.22); // clear of the doorway
  box(2.5, 1.45, 0.05, '#8b929c', bx, 1.65, bz);
  panel(2.4, 1.35, (g, W, H) => {
    g.fillStyle = '#f6f8fc'; g.fillRect(0, 0, W, H); g.fillStyle = '#10294d'; g.font = `800 ${H / 11}px system-ui`; g.fillText('SWARM v2: who does what', 30, H / 8);
    g.strokeStyle = '#1d4fa0'; g.lineWidth = 5; g.font = `600 ${H / 14}px system-ui`;
    [['LTRC · the mind', 0.3], ['CVIT · the eyes', 0.53], ['RRC · the legs', 0.76]].forEach(([t, y]) => { g.strokeRect(30, H * y - H * 0.08, W * 0.42, H * 0.15); g.fillText(t, 50, H * y + H * 0.015); g.beginPath(); g.moveTo(30 + W * 0.42, H * y); g.lineTo(W * 0.66, H * 0.53); g.stroke(); });
    g.strokeStyle = '#c0261c'; g.beginPath(); g.arc(W * 0.8, H * 0.53, H * 0.2, 0, 7); g.stroke(); g.fillStyle = '#c0261c'; g.fillText('LOCUS', W * 0.73, H * 0.55);
  }, bx, 1.65, bz + 0.035, 0, 200);
  // shelves of parts
  const [, south] = local(0, 33.6);
  for (const x of [2.2]) {
    for (const y of [0.3, 0.9, 1.5]) { box(1.2, 0.04, 0.4, '#8b929c', x, y, south); for (let k = 0; k < 3; k++) box(0.28, 0.22, 0.28, ['#2f7bff', '#e8a23a', '#4a525c'][(k + Math.round(y * 3)) % 3], x - 0.36 + k * 0.36, y + 0.14, south); }
    for (const e of [-0.6, 0.6]) box(0.04, 1.75, 0.4, '#4a525c', x + e, 0.875, south);
  }
  scene.add(group);
  group.updateMatrixWorld();
  const block = (x, z, r) => { const p = group.localToWorld(new THREE.Vector3(x, 0, z)); addSolid(p.x, -p.z, r); };
  for (const x of [-0.9, 0, 0.9]) block(x, 0, 0.45);
  for (const u of [16.1, 18.6, 21.1]) for (const e of [-0.4, 0.4]) block(local(u, 0)[0] + e, north, 0.4);
  block(2.2, south, 0.45);
  /** Where on the campus the locator lies. */
  return { bench: { ...room.wp(...OFFICE.at), turn: group.rotation.y } };
}
