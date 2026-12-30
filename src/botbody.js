// The bots' own body: armour over a dark frame with lit seams. It is shaped to the joints of the walking model, so
// that model's animations drive it. Model units: 0.845 tall, facing +z, arms straight out to the sides.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Every piece, as [joint it moves with, 'armor' | 'frame' | 'glow', geometry]. */
function pieces() {
  const out = [];
  const add = (joint, skin, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)));
    out.push([joint, skin, g]);
  };
  const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
  const tube = (top, bottom, h, sides = 16) => new THREE.CylinderGeometry(top, bottom, h, sides), hoop = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 28, arc);

  // legs: dark thigh, armoured shin that flares into the foot, a lit sole line
  for (const [joint, s] of [['leg-left', 1], ['leg-right', -1]]) {
    const x = s * 0.084;
    add(joint, 'frame', ball(0.042), x, 0.17, -0.02);
    add(joint, 'frame', tube(0.032, 0.028, 0.08), x, 0.125, -0.02);
    add(joint, 'armor', tube(0.044, 0.062, 0.085, 6), x, 0.072, -0.018, 0, Math.PI / 6);
    add(joint, 'glow', box(0.03, 0.008, 0.008), x, 0.09, 0.037);
    add(joint, 'armor', box(0.092, 0.032, 0.15), x, 0.024, 0.002);
    add(joint, 'frame', box(0.1, 0.012, 0.162), x, 0.006, 0.002);
    add(joint, 'glow', box(0.102, 0.006, 0.01), x, 0.013, 0.082);
  }
  // body: narrow lit waist, a chest wedge wider at the shoulders, a flat breastplate, a power pack
  add('torso', 'frame', tube(0.062, 0.07, 0.07), 0, 0.195, -0.02);
  add('torso', 'glow', hoop(0.064, 0.006), 0, 0.212, -0.02, Math.PI / 2);
  add('torso', 'armor', tube(0.14, 0.085, 0.145, 6), 0, 0.29, -0.018, 0, 0, 0, 1, 1, 0.78);
  add('torso', 'frame', box(0.15, 0.125, 0.02), 0, 0.292, 0.09);
  add('torso', 'armor', hoop(0.057, 0.009), 0, 0.292, 0.101); // the bezel the mark sits in
  for (const s of [-1, 1]) add('torso', 'glow', box(0.008, 0.085, 0.006), s * 0.069, 0.292, 0.102, 0, 0, s * 0.28);
  add('torso', 'frame', box(0.15, 0.13, 0.06), 0, 0.29, -0.135);
  for (const s of [-1, 1]) add('torso', 'glow', tube(0.018, 0.018, 0.085, 10), s * 0.04, 0.29, -0.17);
  add('torso', 'frame', tube(0.035, 0.045, 0.035), 0, 0.368, -0.008); // neck
  // arms: round pauldron, thin upper arm, heavy forearm with a lit band, two claws
  for (const [joint, s] of [['arm-left', 1], ['arm-right', -1]]) {
    const flat = Math.PI / 2;
    add(joint, 'armor', ball(0.062), s * 0.145, 0.296, -0.017, 0, 0, 0, 1.05, 0.92, 1);
    add(joint, 'glow', hoop(0.043, 0.005), s * 0.198, 0.296, -0.017, 0, flat);
    add(joint, 'frame', tube(0.026, 0.026, 0.07), s * 0.21, 0.288, -0.015, 0, 0, flat);
    add(joint, 'armor', tube(s > 0 ? 0.052 : 0.038, s > 0 ? 0.038 : 0.052, 0.095, 8), s * 0.287, 0.284, -0.015, 0, 0, flat);
    add(joint, 'glow', hoop(0.049, 0.005), s * 0.305, 0.284, -0.015, 0, flat);
    for (const up of [-1, 1]) add(joint, 'frame', box(0.058, 0.016, 0.03), s * 0.358, 0.284 + up * 0.026, -0.015, 0, 0, -s * up * 0.2);
  }
  // head: a smooth helmet, a dark face with one long lit visor, swept blades at the sides
  add('head', 'armor', ball(0.19, 28, 20), 0, 0.545, -0.01, 0, 0, 0, 1.08, 0.92, 0.95);
  add('head', 'frame', new THREE.SphereGeometry(0.195, 28, 12, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.33, Math.PI * 0.36), 0, 0.545, -0.006, 0, 0, 0, 1.08, 0.92, 0.95);
  add('head', 'glow', new THREE.TorusGeometry(0.2, 0.017, 8, 32, Math.PI * 0.62), 0, 0.553, -0.004, Math.PI / 2, 0, Math.PI * 0.19, 1.08, 0.95, 1);
  add('head', 'frame', box(0.11, 0.035, 0.09), 0, 0.392, 0.085); // jaw
  for (let k = -1; k <= 1; k++) add('head', 'glow', box(0.014, 0.008, 0.004), k * 0.028, 0.392, 0.132);
  for (const s of [-1, 1]) {
    add('head', 'frame', tube(0.058, 0.058, 0.05, 20), s * 0.2, 0.545, -0.01, 0, 0, Math.PI / 2);
    add('head', 'glow', hoop(0.034, 0.007), s * 0.228, 0.545, -0.01, 0, Math.PI / 2);
    add('head', 'armor', box(0.018, 0.16, 0.055), s * 0.222, 0.655, -0.06, -0.55);
    add('head', 'glow', box(0.008, 0.11, 0.008), s * 0.234, 0.66, -0.035, -0.55);
  }
  add('head', 'armor', box(0.024, 0.04, 0.22), 0, 0.72, -0.02); // crest
  add('head', 'glow', box(0.01, 0.008, 0.16), 0, 0.742, -0.02);
  // the blue bots' rail carbine, on its own, pointing +z: twin rails round a lit core, three coils, a power cell
  add('gun', 'frame', box(0.05, 0.075, 0.2), 0, 0, -0.01);
  add('gun', 'armor', box(0.064, 0.028, 0.17), 0, 0.048, 0);
  add('gun', 'armor', box(0.064, 0.05, 0.07), 0, 0.005, 0.045);
  for (const s of [-1, 1]) { add('gun', 'armor', box(0.03, 0.012, 0.17), 0, s * 0.03, 0.17); add('gun', 'frame', box(0.012, 0.014, 0.15), 0, s * 0.043, 0.165); add('gun', 'glow', box(0.004, 0.012, 0.11), s * 0.034, 0.008, -0.01); }
  add('gun', 'glow', tube(0.009, 0.009, 0.17, 8), 0, 0, 0.17, Math.PI / 2);
  for (const z of [0.12, 0.165, 0.21]) add('gun', 'glow', hoop(0.024, 0.004), 0, 0, z);
  add('gun', 'frame', hoop(0.03, 0.008), 0, 0, 0.255);
  add('gun', 'frame', box(0.032, 0.07, 0.04), 0, -0.065, -0.035, 0.3); // grip
  add('gun', 'frame', box(0.038, 0.03, 0.09), 0, 0.01, -0.15); add('gun', 'armor', box(0.044, 0.09, 0.025), 0, -0.008, -0.2); // stock
  add('gun', 'glow', tube(0.018, 0.018, 0.06, 10), 0, -0.052, 0.04, Math.PI / 2); // cell
  return out;
}

let made = null;
const all = () => (made ||= pieces());
const SKINS = ['armor', 'frame', 'glow'];
/** The materials of one bot, in the order its geometry uses them. `tint` is its armour's colour. */
export function botSkins(tint) {
  const armor = new THREE.Color(tint), hsl = armor.getHSL({});
  // each kind looks out with its own colour: cyan in the blue, gold in the red, red-orange in the yellow
  const visor = hsl.h > 0.45 && hsl.h < 0.75 ? '#53e0ff' : hsl.h < 0.06 || hsl.h > 0.9 ? '#ffe066' : '#ff5a36';
  return [
    new THREE.MeshStandardMaterial({ color: armor, roughness: 0.28, metalness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: '#1b212c', roughness: 0.4, metalness: 0.75 }),
    new THREE.MeshBasicMaterial({ color: visor, toneMapped: false }),
  ];
}

/** One geometry with a group per material, out of the pieces `pick` accepts; `tag(joint)` may add skin weights. */
function weld(pick, change) {
  const chosen = SKINS.map(skin => all().filter(([joint, s]) => s === skin && pick(joint)));
  const parts = chosen.map(list => list.length ? mergeGeometries(list.map(([joint, , g]) => change(joint, g.clone()))) : null);
  const g = mergeGeometries(parts.filter(Boolean), true);
  // mergeGeometries numbers the groups from nought: keep them matching the materials even if one is missing
  const present = parts.map((p, i) => p ? i : -1).filter(i => i >= 0);
  g.groups.forEach((group, i) => group.materialIndex = present[i]);
  return g;
}

/** The body for a skeleton: every piece follows its own joint. */
export function skinnedBot(skeleton) {
  const bone = name => Math.max(0, skeleton.bones.findIndex(b => b.name === name));
  return weld(joint => joint !== 'gun', (joint, g) => {
    const n = g.attributes.position.count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { index[i * 4] = bone(joint); weight[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    return g;
  });
}

/** Stood still with its arms down, for the belt and the store. `joints` limits it to those parts. */
export function standingBot(joints) {
  return weld(joint => joints ? joints.includes(joint) : joint !== 'gun', (joint, g) => {
    if (joint === 'gun') return g.translate(-0.223, 0.08, 0.06); // where the lowered right hand is
    const s = joint === 'arm-left' ? 1 : joint === 'arm-right' ? -1 : 0;
    if (s) g.translate(-s * 0.13, -0.29, 0).rotateZ(-s * 1.2).translate(s * 0.14, 0.29, 0);
    return g;
  });
}

/** The carbine by itself, to be put in a hand. */
export const gunGeometry = () => weld(joint => joint === 'gun', (joint, g) => g);
