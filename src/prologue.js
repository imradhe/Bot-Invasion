// The animated prologue: a ground-floor room in a block of them, laid out like the rooms in OBH (the same bed,
// desk, chair, cupboard and fan the campus model puts there), a window to break, and the jump out of it.
import * as THREE from 'three';
import { Instancer } from '../vendor/iiith3d/instancer.js';
import { makeActor } from './character.js';
import { sound } from './audio.js';
import { phoneScreen, brochureArt, printed, povHands, reach } from './handheld.js';

const W = 4.6, D = 4.4, H = 3; // the room: x west to east, z from the window wall to the door wall
const WIN = { w: 1.9, y0: 0.45, y1: 2.65 }; // tall enough to leap through without ducking into the frame
const BROCHURE = 'assets/blue-locus/brochure.svg';

/** Each shot: how long, the camera (from, to, looking at), the words, and what happens in it.
 *  The camera stays inside the room until it goes out of the window, so the room is always whole. */
const SHOTS = [
  { id: 'outside', d: 7, from: [3.6, 3.4, -9.2], to: [1.4, 2, -6.2], look: [0, 1.7, -2.2], text: 'IIIT Hyderabad. 12 noon.', chip: '12:00' },
  { id: 'wake', d: 7, from: [1.6, 2.7, -1.7], to: [0.6, 2.4, -0.8], look: [-1.8, 0.6, 1.1], text: 'It is your first day.', chip: '12:00' },
  { id: 'fresher', d: 6.5, from: [0.8, 1.8, -1.2], to: [0.4, 1.7, -0.8], look: [-1.5, 0.95, 1], text: 'Yet you already overslept.' },
  { id: 'late', d: 7, from: [1.8, 2, -1.7], to: [1.5, 1.9, -1.4], look: [-0.9, 0.9, 1], text: 'You still have to finish the formal registration.' },
  { id: 'door', d: 8, from: [-2, 2.3, -1.8], to: [-1.6, 2.1, -1.4], look: [0.7, 1, 1.9], text: 'The door is locked from outside.' },
  { id: 'signal', d: 4.5, pov: 'phone', from: [0.65, 1.5, 1.2], to: [0.65, 1.5, 1.2], look: [0.65, 1.05, 0], text: 'There is no network on your phone.' },
  { id: 'voicemail', d: 10, pov: 'phone', from: [0.3, 1.5, 0.35], to: [0.3, 1.5, 0.35], look: [0.3, 1.05, -0.9], text: 'A missed call from Karthik, your only friend here, and a voice message.' },
  { id: 'fetch', d: 7.5, from: [-0.7, 2.4, -2], to: [0.2, 2, -2.05], look: [1.3, 0.85, 0], text: 'Then it clicks. The brochure you got yesterday…' },
  { id: 'brochure', d: 10, pov: 'brochure', from: [1.1, 1.65, -0.6], to: [1.1, 1.65, -0.6], look: [2.1, 0.8, -0.6], text: '…from a startup in CIE.' },
  { id: 'freak', d: 7, from: [-1.2, 2.1, 2], to: [-0.8, 1.95, 1.7], look: [0, 1.25, -2.2], text: 'The bot invasion has already begun. You freak out.' },
  { id: 'wait', d: 10, from: [1.8, 2, -1.7], to: [1.3, 1.85, -1.3], look: [-0.9, 0.9, 1], text: 'You wait for help. An hour goes by. Nobody comes.' },
  { id: 'smash', d: 8.5, from: [2.15, 2.25, -0.5], to: [2.15, 2.05, -1.3], look: [-0.3, 0.9, -1], text: 'You grab the chair and break the window…', chip: '13:00' },
  { id: 'jump', d: 5.5, from: [-3.4, 1.8, -5.6], to: [-3.9, 1.9, -6.2], look: [0, 1.2, -2.6], text: '…and jump outside.' },
];
const TOTAL = SHOTS.reduce((s, q) => s + q.d, 0);
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => (v = clamp(v)) * v * (3 - 2 * v);
const lerp = (a, b, k) => a + (b - a) * k;
const at = id => SHOTS.findIndex(q => q.id === id);
const HIT = 6.2; // seconds into the smash when the chair meets the glass

export function createPrologue(renderer, done) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fc4e8');
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 80);
  const lib = new Instancer(null).lib;
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const solid = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more });
  const add = (mesh, x, y, z, parent = scene) => { mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const box = (w, h, d, color, x, y, z, parent) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solid(color)), x, y, z, parent);
  // walls face inwards only, so a camera can look in from just behind one
  const wall = (w, h, color, x, y, z, ry, rx = 0) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), solid(color)), x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.castShadow = false; return m; };

  const CREAM = '#e6dccb', GREY = '#8f949b';
  wall(W, D, '#c9a98a', 0, 0, 0, 0, -Math.PI / 2);
  wall(W, D, '#eeeae2', 0, H, 0, 0, Math.PI / 2);
  wall(D, H, CREAM, -W / 2, H / 2, 0, Math.PI / 2);
  wall(D, H, CREAM, W / 2, H / 2, 0, -Math.PI / 2);
  wall(W, H, CREAM, 0, H / 2, D / 2, Math.PI);
  const side = (W - WIN.w) / 2;
  for (const s of [-1, 1]) wall(side, H, CREAM, s * (WIN.w + side) / 2, H / 2, -D / 2, 0);
  wall(WIN.w, WIN.y0, CREAM, 0, WIN.y0 / 2, -D / 2, 0);
  wall(WIN.w, H - WIN.y1, CREAM, 0, (H + WIN.y1) / 2, -D / 2, 0);
  // the rest of the building around the window, seen from outside (every face here looks outwards)
  const back = -D / 2 - 0.02, FAR = 15, TALL = 10.4, WALLS = '#c4b49a';
  const face = (x0, x1, y0, y1, color, out = 0) => wall(x1 - x0, y1 - y0, color, (x0 + x1) / 2, (y0 + y1) / 2, back - out, Math.PI);
  face(-FAR, -WIN.w / 2, 0, TALL, WALLS); face(WIN.w / 2, FAR, 0, TALL, WALLS);
  face(-WIN.w / 2, WIN.w / 2, 0, WIN.y0, WALLS); face(-WIN.w / 2, WIN.w / 2, WIN.y1, TALL, WALLS);
  for (let floor = 0; floor < 3; floor++) {
    const y = floor * 3.3;
    face(-FAR, FAR, y + 3.05, y + 3.3, '#8c2f23', 0.02);
    for (let x = -13.8; x <= 13.8; x += 4.6) {
      if (!floor && Math.abs(x) < 1) continue; // that one is yours
      face(x - 1, x + 1, y + 0.75, y + 2.55, '#5c4636', 0.02); face(x - 0.9, x + 0.9, y + 0.85, y + 2.45, '#32475a', 0.04);
    }
  }
  box(FAR * 2, 0.3, 0.5, '#8c2f23', 0, TALL + 0.1, back);
  // the grey band painted round the walls, as in the OBH corridors
  for (const [w, x, z] of [[D, -W / 2 + 0.01, 0], [D, W / 2 - 0.01, 0]]) box(0.01, 0.12, w, GREY, x, 0.06, z);
  // window frame and glass
  const BROWN = '#5c4636', mid = (WIN.y0 + WIN.y1) / 2;
  for (const s of [-1, 1]) box(0.07, WIN.y1 - WIN.y0, 0.14, BROWN, s * WIN.w / 2, mid, -D / 2);
  for (const y of [WIN.y0, WIN.y1]) box(WIN.w + 0.07, 0.07, 0.14, BROWN, 0, y, -D / 2);
  const glass = new THREE.Group(); scene.add(glass);
  const pane = new THREE.MeshStandardMaterial({ color: '#bfe3f2', transparent: true, opacity: 0.28, roughness: 0.05 });
  add(new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.y1 - WIN.y0), pane), 0, mid, -D / 2, glass).castShadow = false;
  box(0.035, WIN.y1 - WIN.y0, 0.04, BROWN, 0, mid, -D / 2, glass);
  const shards = Array.from({ length: 46 }, (_, i) => {
    const r = n => (Math.sin(i * 12.9898 + n * 78.233) * 43758.5453 % 1 + 1) % 1;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.03 + r(1) * 0.07, 3), pane.clone());
    m.material.opacity = 0.6; m.material.side = THREE.DoubleSide; m.visible = false; scene.add(m);
    return { m, x: (r(2) - 0.5) * WIN.w, y: WIN.y0 + r(3) * (WIN.y1 - WIN.y0), vx: (r(4) - 0.5) * 1.6, vy: r(5) * 1.4, vz: -0.5 - r(6) * 2.6, spin: 3 + r(7) * 9 };
  });
  // door
  const door = new THREE.Group(); door.position.set(0.8, 0, D / 2 - 0.02); scene.add(door);
  box(1, 2.15, 0.05, '#6e7a86', 0, 1.07, 0, door);
  box(1.14, 0.08, 0.08, BROWN, 0, 2.19, 0, door);
  for (const s of [-0.54, 0.54]) box(0.08, 2.2, 0.08, BROWN, s, 1.1, 0, door);
  box(0.05, 0.14, 0.06, '#c9ccd1', -0.36, 1.05, -0.05, door);

  // the furniture of an OBH room
  const piece = (k, x, z, ry, y = 0) => { const m = add(new THREE.Mesh(lib[k], paint), x, y, z); m.rotation.y = ry; return m; };
  piece('bed', -1.8, D / 2 - 0.02, 0);
  piece('cupboard', W / 2, 1.4, Math.PI / 2);
  piece('desk', 1.97, -0.6, Math.PI / 2);
  const chair = piece('chair', 1.45, 0.3, -Math.PI / 2 - 0.5); // pushed aside, and soon put to use
  chair.castShadow = true; chair.rotation.order = 'YXZ';
  const fan = piece('fan', 0, 0, 0, H);
  const art = brochureArt(BROCHURE), screen = phoneScreen();
  const onDesk = add(printed(0.24, 0.34, 0.006, art, '#f6f8fc'), 1.85, 0.744, -0.6);
  onDesk.rotation.set(-Math.PI / 2, -Math.PI / 2, 0, 'YXZ');

  // outside: ground, trees, the wall behind the mess, and bots going past
  add(new THREE.Mesh(new THREE.PlaneGeometry(90, 60), solid('#5d7a45')), 0, -0.02, -D / 2 - 30).rotation.x = -Math.PI / 2;
  box(60, 1.1, 0.25, '#d8d0bd', 0, 0.55, -13);
  box(60, 0.14, 0.3, '#8c2f23', 0, 1.17, -13);
  for (let i = 0; i < 16; i++) {
    const x = -15 + i * 2 + Math.sin(i * 7) * 0.7, z = -14.5 - (i % 3) * 1.6;
    box(0.22, 2.2, 0.22, '#6b4a2f', x, 1.1, z);
    add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.15 + (i % 4) * 0.2, 1), solid(i % 2 ? '#3f6b32' : '#4f7f3a', { flatShading: true })), x, 2.7, z);
  }
  const bots = [['#ffd21f', 1.15, -7.4, 0.9, -3], ['#2f7bff', 1.45, -9, -0.7, 3], ['#ff2a1a', 2.4, -11, 0.45, -6]].map(([tint, height, z, v, x]) => {
    const a = makeActor('robot', height, tint); scene.add(a.object); a.object.position.z = z; a.object.rotation.y = v > 0 ? Math.PI / 2 : -Math.PI / 2; a.pose('walk'); return { a, v, x };
  });

  const hero = makeActor('hero', 1.6, null);
  const body = hero.object; body.rotation.order = 'YXZ'; body.scale.set(0.88, 1, 0.88); scene.add(body);
  // in the hero's hands, seen from across the room
  const phone = printed(0.2, 0.38, 0.025, screen.texture, '#14181f'), leaflet = printed(0.5, 0.71, 0.008, art, '#f6f8fc');
  phone.rotation.order = leaflet.rotation.order = 'YXZ'; scene.add(phone, leaflet);
  // and seen through your own eyes: fixed in front of the camera
  scene.add(camera);
  const povPhone = new THREE.Group(), povLeaflet = new THREE.Group();
  povPhone.add(printed(0.31, 0.64, 0.025, screen.texture, '#14181f'), povHands(0.31, [1, -1]));
  povLeaflet.add(printed(0.47, 0.666, 0.006, art, '#f6f8fc'), povHands(0.47));
  camera.add(povPhone, povLeaflet);
  scene.add(new THREE.HemisphereLight('#fff4e0', '#6a5a4a', 1.5));
  const sun = new THREE.DirectionalLight('#fff0d0', 2.2); sun.position.set(-2, 5, -6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
  scene.add(sun);
  const lamp = new THREE.PointLight('#ffe2b0', 5, 8, 1.6); lamp.position.set(0, 2.6, 0.4); scene.add(lamp);
  const autoShadows = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = true;

  const ui = document.getElementById('cinema'), words = ui.querySelector('p'), chip = ui.querySelector('.chip'), fade = ui.querySelector('.fade');
  ui.hidden = false;

  // ---------- what happens ----------
  let t = 0, shot = -1, heard = new Set(), over = false;
  const once = (name, when) => { if (when && !heard.has(name)) { heard.add(name); sound(name.split(':')[0]); } };
  const eye = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  // the parts of you that are posed by hand: what the animation last wrote is put back before it runs again
  const bones = Object.fromEntries(['torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right'].map(n => [n, body.getObjectByName(n)]));
  const clean = Object.values(bones).map(b => [b, b.quaternion.clone()]);
  const turn = (name, x = 0, y = 0, z = 0) => bones[name].rotation.set(x, y, z);
  let posed = null; // what to do to the bones this frame, once the animation has had its turn
  const HIP = 0.42; // how high your legs and back hinge when you stand
  // your hips at a place, facing a way; lean is how far your back is from upright, legs how far forward they are
  function limbs(x, y, z, face, lean, legs, raise = 0, look = 0, nod = 0) {
    stand(x + Math.sin(face) * 0.06, z + Math.cos(face) * 0.06, face, 'static', {}, y - HIP);
    posed = () => {
      turn('torso', -lean); turn('leg-left', -legs); turn('leg-right', -legs); turn('head', nod, look);
      turn('arm-left', 0, 0, raise); turn('arm-right', 0, 0, -raise);
    };
  }
  const span = (v, a, b) => smooth((v - a) / (b - a));
  // lying, sitting up, stretching, swinging round to sit on the edge, and the jolt that gets you up
  function waking(v) {
    const up = span(v, 2.5, 4.6), round = span(v, 7, 9.4), down = span(v, 9.2, 10.4), rise = span(v, 15, 16.4);
    const stretch = span(v, 4.8, 5.6) - span(v, 6.4, 7.2), jolt = span(v, 13.6, 13.85) - span(v, 14.4, 15);
    const lean = (1 - up) * Math.PI / 2 - stretch * 0.18 + span(v, 10, 11) * (1 - jolt) * (1 - rise) * -0.12 + Math.sin(rise * Math.PI) * -0.4;
    const legs = lerp(lerp(Math.PI / 2, 0.5, down), 0, rise);
    const look = (span(v, 11, 11.6) - 2 * span(v, 12, 12.8) + span(v, 13.1, 13.6)) * 0.7;
    const x = lerp(lerp(-1.8, -1.36, round), -1.1, rise), z = lerp(0.85, 1, round);
    const y = lerp(lerp(0.66, 0.62, down), HIP, rise) + (up < 1 ? Math.sin(v * 2) * 0.008 : 0);
    limbs(x, y, z, lerp(Math.PI, Math.PI / 2, round), lean, legs, (rise - 1) * 0.95 + stretch * 2.3 + jolt * 1.7, look, -jolt * 0.35 - stretch * 0.25);
  }
  // put the hero somewhere, facing a way (0 is towards the door), doing something
  function stand(x, z, face, pose, opts, y = 0, tip = 0) { body.position.set(x, y, z); body.rotation.set(tip, face, 0); hero.pose(pose, opts); }
  // walk from a to b as k goes 0 to 1
  function walk(a, b, k, y = 0) {
    stand(lerp(a[0], b[0], smooth(k)), lerp(a[1], b[1], smooth(k)), Math.atan2(b[0] - a[0], b[1] - a[1]), k > 0 && k < 1 ? 'walk' : 'idle', { speed: 0.8 }, y);
  }
  const GRAB = [0.75, 0.3], BESIDE = [-0.9, 0.9], SHELF = [1.2, 1.1], DOOR = [0.65, 1.5], MIDDLE = [0.3, 0.5], DESK = [1.3, -0.6], LOOK = [-0.1, -1.1], WINDOW = [0, -1.3];
  const ACT = {
    outside: () => waking(0),
    wake: u => waking(u),
    fresher: u => waking(7 + u),
    late: u => u < 2.9 ? waking(13.5 + u) : walk([-1.1, 1], BESIDE, (u - 2.9) / 1.3),
    door: u => {
      if (u < 2.8) return walk(BESIDE, DOOR, u / 2.6);
      if (u < 6.4) { once('hit:door1', u > 3.3); once('hit:door2', u > 4.3); once('hit:door3', u > 5.3); return stand(...DOOR, 0.1, 'interact-right', { speed: 1.4 }); }
      stand(...DOOR, Math.PI, 'holding-right', {});
    },
    signal: () => stand(...DOOR, Math.PI, 'holding-right', {}),
    voicemail: u => { once('alert', u > 0.6); stand(...MIDDLE, Math.PI, 'holding-right', {}); },
    fetch: u => { // cast about for it, try the cupboard, then there it is on the desk
      const face = Math.PI / 2;
      if (u < 1.5) {
        const look = Math.sin(u * 4.2) * span(u, 0, 0.3) * (1 - span(u, 1.2, 1.5));
        stand(...MIDDLE, Math.PI + look * 0.6 + span(u, 1.1, 1.5) * -2.2, 'static', {});
        posed = () => turn('head', 0.1, look * 0.8);
        return;
      }
      if (u < 2.7) return walk(MIDDLE, SHELF, (u - 1.5) / 1.1);
      if (u < 3.6) {
        const k = Math.sin(span(u, 2.7, 3.6) * Math.PI);
        stand(...SHELF, face, 'static', {});
        posed = () => { turn('torso', k * 0.3); turn('head', k * 0.2, Math.sin(u * 8) * k * 0.4); turn('arm-left', 0, -k * 1.2, 0); turn('arm-right', 0, k * 1.2, 0); };
        return;
      }
      if (u < 4.6) return walk(SHELF, DESK, (u - 3.6) / 0.9);
      const bend = span(u, 4.7, 5.3) * (1 - span(u, 5.45, 6.3));
      stand(...DESK, lerp(Math.atan2(DESK[0] - SHELF[0], DESK[1] - SHELF[1]), face, span(u, 4.6, 5)), 'static', {});
      posed = () => { turn('torso', bend * 0.32); turn('head', bend * 0.25 + span(u, 5.8, 6.4) * 0.15); };
    },
    brochure: () => stand(...DESK, Math.PI / 2, 'static', {}),
    freak: u => {
      once('alert', u > 0.3);
      if (u < 1.8) return walk(DESK, LOOK, u / 1.7); // to the window, to look
      if (u < 4.6) return stand(...LOOK, Math.PI, 'emote-no', { speed: 1.4 });
      walk(LOOK, [0.3, -0.1], (u - 4.6) / 1.6);
    },
    wait: u => { // on the edge of the bed, while the clock runs on
      const EDGE = [0.3, -0.1];
      if (u < 1.8) return walk(EDGE, BESIDE, u / 1.7);
      if (u > 8.2) return walk(BESIDE, EDGE, (u - 8.2) / 1.6);
      limbs(-1.36, 0.62, 1, Math.PI / 2, 0.22 + Math.sin(u * 1.3) * 0.03, 0.5, -0.95, Math.sin(u * 0.9) * 0.5, 0.2);
    },
    smash: u => {
      if (u < 1.7) return walk([0.3, -0.1], GRAB, u / 1.5); // over to the chair
      if (u < 2.6) return stand(...GRAB, Math.PI / 2, u < 2.2 ? 'pick-up' : 'holding-both', {});
      if (u < 4.4) { // carry it to the window
        const k = clamp((u - 2.6) / 1.7);
        walk(GRAB, WINDOW, k); hero.pose(k < 1 ? 'walk' : 'holding-both', { speed: 0.8, armPose: k < 1 ? 'holding-both' : null });
        return;
      }
      // wind up to one side, then swing it round into the glass
      const wind = smooth((u - 4.6) / 1), swing = smooth((u - (HIT - 0.3)) / 0.3);
      stand(...WINDOW, Math.PI + 1.3 * wind * (1 - swing), u < HIT + 0.9 ? 'holding-both' : 'idle', {});
      once('swing', u > HIT - 0.25); once('destroy', u > HIT); once('hit:glass', u > HIT + 0.1);
    },
    jump: u => {
      if (u < 1.3) return walk(WINDOW, [0, -0.55], u / 1.1); // a step back, then a running leap
      const k = clamp((u - 1.8) / 1.5), z = lerp(-0.55, -3.85, k), arc = Math.sin(k * Math.PI);
      // tucked and level, so the head stays well under the top of the frame
      stand(0, z, Math.PI, k >= 1 ? 'idle' : k > 0 ? 'crouch' : 'sprint', {}, arc * 0.8, arc * 0.2);
      once('swing', u > 1.85); once('step:land', u > 3.3);
    },
  };

  const spot = new THREE.Vector3(), held = new THREE.Vector3(), rest = new THREE.Vector3(1.45, 0.45, 0.3), fell = new THREE.Vector3(1.15, 0.24, -3.3);
  const local = (x, y, z) => body.localToWorld(spot.set(x, y, z));
  // the chair turns about its middle, not about its feet
  function placeChair(middle, yaw, tip, roll = 0) {
    chair.rotation.set(tip, yaw, roll);
    chair.position.set(0, -0.45, 0).applyEuler(chair.rotation).add(middle);
  }
  const grip = new THREE.Vector3(), turned = new THREE.Quaternion(), tilted = new THREE.Euler();
  function hands(s, u, i) {
    const smash = at('smash'), inSmash = i === smash;
    // the phone: in your right hand from when you take it out
    phone.visible = !s.pov && (s.id === 'door' && u > 6.5);
    if (phone.visible) {
      reach(hero, 'right', local(-0.22, 0.6, 0.6), span(u, 6.5, 7.2));
      phone.position.copy(local(-0.2, 0.74, 0.66)); phone.rotation.set(-0.45, body.rotation.y + Math.PI, 0);
    }
    // the brochure: off the desk, into both hands
    const fetching = s.id === 'fetch', lift = fetching ? span(u, 5.3, 6.4) : 0, grab = fetching ? span(u, 4.7, 5.3) : 0;
    onDesk.visible = i < at('fetch') || (fetching && u < 5.3);
    leaflet.visible = fetching && u >= 5.3;
    if (leaflet.visible) {
      leaflet.position.copy(local(0, 0.72, 0.72)).lerpVectors(onDesk.position, spot, lift);
      leaflet.quaternion.slerpQuaternions(onDesk.quaternion, turned.setFromEuler(tilted.set(-0.45, body.rotation.y + Math.PI, 0, 'YXZ')), lift);
    }
    if (grab > 0) for (const [hand, sign] of [['left', 1], ['right', -1]]) {
      const paper = leaflet.visible ? leaflet : onDesk;
      grip.set(-sign * lerp(0.1, 0.27, lift), -0.1 * lift, 0).applyQuaternion(paper.quaternion).add(paper.position);
      reach(hero, hand, grip, grab);
    }
    // the chair: standing, then in your hands, then through the window
    if (i < smash || (inSmash && u < 2.2)) return placeChair(rest, -Math.PI / 2 - 0.5, 0);
    const holding = inSmash && u < HIT;
    if (holding) {
      const lift = smooth((u - 2.2) / 0.5), up = smooth((u - 4.6) / 1) * (1 - smooth((u - (HIT - 0.3)) / 0.3));
      held.copy(local(0, 0.66 + up * 0.55, 0.74));
      held.lerpVectors(rest, held, lift);
      placeChair(held, body.rotation.y + Math.PI, -0.5 * lift);
      reach(hero, 'left', local(0.34, 0.62 + up * 0.5, 0.62)); reach(hero, 'right', local(-0.34, 0.62 + up * 0.5, 0.62));
      return;
    }
    const k = inSmash ? clamp((u - HIT) / 0.9) : 1;
    held.lerpVectors(spot.set(0, 1.25, -2.1), fell, k); held.y += Math.sin(k * Math.PI) * 0.5;
    placeChair(held, k * 2.2, -k * Math.PI / 2, k * 0.3);
  }

  function update(dt) {
    if (over) return;
    t += dt;
    if (t >= TOTAL) return finish();
    let u = t, i = 0;
    while (u >= SHOTS[i].d) u -= SHOTS[i++].d;
    const s = SHOTS[i];
    if (i !== shot) {
      shot = i; words.textContent = s.text; chip.textContent = s.chip || ''; chip.hidden = !s.chip;
      words.style.animation = 'none'; void words.offsetWidth; words.style.animation = ''; // fade each line in
    }
    if (s.id === 'wait') { // five past twelve to five to one
      const minute = Math.round(lerp(5, 55, clamp((u - 1.8) / 6.4)));
      chip.textContent = `12:${String(minute).padStart(2, '0')}`; chip.hidden = false;
    }
    for (const [bone, q] of clean) bone.quaternion.copy(q);
    posed = null;
    ACT[s.id](u);
    hero.update(dt);
    for (const [bone, q] of clean) q.copy(bone.quaternion);
    posed?.();
    body.updateMatrixWorld(true);
    hands(s, u, i);
    // through your own eyes: you are not in the picture, only your hands and what they hold
    body.visible = !s.pov;
    povPhone.visible = s.pov === 'phone'; povLeaflet.visible = s.pov === 'brochure';
    if (povPhone.visible) {
      screen.draw(s.id === 'signal' ? 'locked' : 'voicemail', Math.max(0, u - 1));
      povPhone.position.set(0, 0.035 - 0.5 * (1 - smooth(u / 0.8)), -0.75);
    } else if (s.id === 'door') screen.draw('locked');
    if (povLeaflet.visible) { // lifted into view, then drawn a little closer to read
      const rise = 1 - (1 - clamp(u / 1.8)) ** 3; // quick off the desk, then settling
      povLeaflet.position.set(0, 0.052 - 0.55 * (1 - rise) + Math.sin(u * 1.6) * 0.004, -0.78 + 0.04 * smooth((u - 3) / 4));
      povLeaflet.rotation.set(-0.08 - 0.8 * (1 - rise), 0, Math.sin(u * 1.1) * 0.006);
    }
    // the door rattles while you try it
    door.position.x = 0.8 + (s.id === 'door' && u > 3.2 && u < 5.2 ? Math.sin(u * 40) * 0.01 : 0);
    // the glass goes
    const smash = at('smash'), since = i > smash ? u + SHOTS[smash].d - HIT : i === smash ? u - HIT : -1;
    glass.visible = since < 0;
    for (const q of shards) {
      q.m.visible = since >= 0;
      if (since < 0) continue;
      const y = q.y + q.vy * since - 4.9 * since * since, down = y <= 0.01;
      const at = down ? (q.vy + Math.sqrt(q.vy * q.vy + 19.6 * q.y)) / 9.8 : since; // where it came to rest
      q.m.position.set(q.x + q.vx * at, down ? 0.01 : y, -D / 2 + q.vz * at);
      q.m.rotation.set(down ? -Math.PI / 2 : q.spin * since, down ? 0 : q.spin * since * 0.7, 0);
    }
    fan.rotation.y += dt * 7;
    for (const b of bots) { // pacing about outside, more of them once you have noticed
      b.a.object.visible = i >= at('fetch');
      b.a.object.position.x = ((b.x + b.v * t) % 8 + 12) % 8 - 4;
      b.a.update(dt);
    }
    const k = smooth(u / s.d);
    camera.position.copy(from.fromArray(s.from)).lerp(to.fromArray(s.to), k);
    camera.lookAt(eye.fromArray(s.look));
    fade.style.opacity = Math.max(1 - t / 1.2, (t - (TOTAL - 0.6)) / 0.6, 0);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  function finish() {
    if (over) return;
    over = true; ui.hidden = true; renderer.shadowMap.autoUpdate = autoShadows;
    scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) o.geometry.dispose(); });
    done();
  }
  ui.querySelector('button').onclick = finish;
  return {
    update, skip: finish,
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
    seek(to) { heard = new Set(); t = Math.max(0, to); },
    total: TOTAL,
  };
}
