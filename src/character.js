// Animated people and robots from Kenney's Mini Characters, with weapons in their right hand.
import * as THREE from 'three';
import { inlayMaterial } from './logo.js';
import { botSkins, skinnedBot, gunGeometry } from './botbody.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { itemModel } from './items.js';

const dir = 'assets/characters/';
const loader = new GLTFLoader();
const [hero, robot, blaster, baton] = await Promise.all(
  ['character-male-a', 'character-robot', 'weapon-shooter', 'weapon-sword'].map(n => loader.loadAsync(`${dir}${n}.glb`)));
// the scatter gun is the blaster model, bigger and in a hot colour
const scatter = blaster.scene.clone(true);
scatter.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set('#ff9a3c'); } });
// a cricket bat, lying the same way in the hand as the baton model does
const bat = new THREE.Group();
{
  const size = new THREE.Box3().setFromObject(baton.scene).getSize(new THREE.Vector3());
  const axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
  const model = itemModel('bat');
  model.scale.setScalar(0.56); model.position[axis] = -0.04;
  if (axis === 'y') model.rotation.z = Math.PI / 2;
  if (axis === 'z') model.rotation.y = -Math.PI / 2;
  bat.add(model);
}
const breaker = scatter.clone(true);
breaker.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set('#c0392b'); } });
const grenade = new THREE.Group();
grenade.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshStandardMaterial({ color: '#2b2f45', emissive: '#8f7bff', emissiveIntensity: 0.6 })));
// ---------- drill: the robots do not use the model's bouncy walk, they march ----------
/** Steps a second. Every bot shares it, so those near each other come down on the same beat. */
export const CADENCE = { march: 2.4, charge: 3.6 };
const DRILL = { idle: 'attention', walk: 'march', sprint: 'charge' };
const AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);
/** Keys are [fraction of the cycle, degrees]; a limb swings about x (minus is forwards) after being let down by `down`. */
function limb(bone, keys, duration, down = 0, shift = 0) {
  const at = t => { // the keys, started `shift` of a cycle later
    const u = (t - shift + 1) % 1, i = keys.findIndex(k => k[0] >= u), [t1, v1] = keys[i], [t0, v0] = keys[Math.max(0, i - 1)];
    return t1 === t0 ? v1 : v0 + (v1 - v0) * (u - t0) / (t1 - t0);
  };
  const times = [], values = [], q = new THREE.Quaternion(), z = new THREE.Quaternion().setFromAxisAngle(AXIS_Z, down * Math.PI / 180);
  for (let i = 0; i <= 40; i++) {
    times.push(i / 40 * duration);
    q.setFromAxisAngle(AXIS_X, at(i / 40 % 1) * Math.PI / 180).multiply(z).toArray(values, values.length);
  }
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
}
function drill(name, { leg, arm, lean, dip }) {
  const duration = name === 'attention' ? 1 : 2 / CADENCE[name], root = [];
  for (let i = 0; i <= 40; i++) root.push(0, -dip * Math.max(0, Math.cos(i / 40 * Math.PI * 4)) ** 8, 0); // the jolt of each footfall
  const still = [[0, lean], [1, lean]];
  return new THREE.AnimationClip(name, duration, [
    limb('leg-left', leg, duration), limb('leg-right', leg, duration, 0, 0.5),
    limb('arm-left', arm, duration, -66, 0.5), limb('arm-right', arm, duration, 66),
    limb('torso', still, duration), limb('head', [[0, -lean], [1, -lean]], duration),
    new THREE.VectorKeyframeTrack('root.position', Array.from({ length: 41 }, (_, i) => i / 40 * duration), root),
  ]);
}
const DRILLS = [
  drill('attention', { leg: [[0, 0], [1, 0]], arm: [[0, 0], [1, 0]], lean: 0, dip: 0 }),
  // planted, driven straight back, then thrown out stiff and stamped down
  drill('march', { leg: [[0, -38], [0.5, 26], [0.6, 18], [0.78, -30], [0.9, -52], [1, -38]],
    arm: [[0, -40], [0.1, -40], [0.4, 26], [0.6, 26], [0.9, -40], [1, -40]], lean: 2, dip: 0.014 }),
  drill('charge', { leg: [[0, -46], [0.5, 40], [0.62, 26], [0.82, -40], [0.92, -58], [1, -46]],
    arm: [[0, -55], [0.12, -55], [0.42, 40], [0.62, 40], [0.92, -55], [1, -55]], lean: 11, dip: 0.022 }),
];

const TYRE = new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.8 });
const SPOKE = new THREE.MeshBasicMaterial({ color: '#53e0ff' });
let shell = null; // the bots' body, made once: every skeleton has its joints in the same order
const rail = new THREE.Group(); rail.add(new THREE.Mesh(gunGeometry(), botSkins('#2f7bff')));
const WEAPONS = { blaster: blaster.scene, scatter, rail, baton: baton.scene, bat };

/** kind: 'hero' | 'robot'. Legs and body follow play(), the weapon arm can follow arm(). */
export function makeActor(kind, height, tint, silhouette = false) {
  const source = kind === 'hero' ? hero : robot;
  const model = clone(source.scene);
  const size = new THREE.Box3().setFromObject(source.scene).getSize(new THREE.Vector3());
  model.scale.setScalar(height / size.y);
  const materials = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = o.material.clone();
    if (tint) o.material.color.set(tint);
    materials.push(o.material);
  });
  if (silhouette) {
    // drawn only where something is in front, after the scenery and before the character itself
    const ghost = new THREE.MeshBasicMaterial({ color: '#7fd4ff', depthFunc: THREE.GreaterDepth, depthWrite: false });
    const meshes = []; model.traverse(o => o.isMesh && meshes.push(o));
    for (const m of meshes) {
      const copy = new THREE.SkinnedMesh(m.geometry, ghost);
      copy.position.copy(m.position); copy.quaternion.copy(m.quaternion); copy.scale.copy(m.scale);
      m.parent.add(copy); copy.bind(m.skeleton, m.bindMatrix);
      copy.renderOrder = 1; copy.frustumCulled = false; m.renderOrder = 2;
    }
  }
  const object = new THREE.Group(); object.add(model);
  if (kind === 'robot') { // our own armour on the borrowed skeleton
    const old = [], skinned = []; model.traverse(o => { if (o.isSkinnedMesh) { old.push(o); skinned.push(o); } });
    const body = model.getObjectByName('body-mesh');
    shell ||= skinnedBot(body.skeleton);
    const skins = botSkins(tint || '#8b96a5'), mesh = new THREE.SkinnedMesh(shell, skins);
    mesh.castShadow = true; mesh.frustumCulled = false; body.parent.add(mesh); mesh.bind(body.skeleton, body.bindMatrix);
    old.forEach(o => o.removeFromParent());
    materials.length = 0; materials.push(skins[0], skins[1]);
    // the mark, set into the bezel on its breastplate
    const torso = model.getObjectByName('torso'), mark = new THREE.Mesh(new THREE.CircleGeometry(0.052, 32), inlayMaterial());
    mark.position.set(0, 0.292, 0.103); model.add(mark); materials.push(mark.material);
    if (torso) { object.updateMatrixWorld(true); torso.attach(mark); }
  }
  // wheels on the outside of each foot: the bots' for the run from the factory, yours by cheat code
  const wheels = [], radius = height * 0.12;
  if (kind === 'robot' || kind === 'hero') {
    object.updateMatrixWorld(true);
    for (const [name, side] of [['leg-left', 1], ['leg-right', -1]]) {
      const leg = model.getObjectByName(name);
      if (!leg) continue;
      const at = leg.getWorldPosition(new THREE.Vector3()), hub = new THREE.Group(), spin = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height * 0.09, 18).rotateZ(Math.PI / 2), TYRE);
      spin.add(tyre);
      for (const turn of [0, Math.PI / 2]) { // spokes, so you can see it turn
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(height * 0.1, radius * 1.5, radius * 0.24), SPOKE);
        spoke.rotation.x = turn; spin.add(spoke);
      }
      hub.add(spin); hub.position.set((Math.sign(at.x) || side) * (Math.abs(at.x) + height * 0.11), radius, 0);
      hub.visible = false; object.add(hub); object.updateMatrixWorld(true); leg.attach(hub);
      wheels.push({ hub, spin });
    }
  }

  const mixer = new THREE.AnimationMixer(model);
  const cache = new Map();
  // part: 'all', 'body' (everything but the weapon arm) or 'arm'
  function action(name, part) {
    const key = `${name}/${part}`;
    if (!cache.has(key)) {
      const clip = DRILLS.find(c => c.name === name) || source.animations.find(c => c.name === name);
      const tracks = clip.tracks.filter(t => part === 'all' || t.name.startsWith('arm-right') === (part === 'arm'));
      cache.set(key, mixer.clipAction(new THREE.AnimationClip(key, clip.duration, tracks)));
    }
    return cache.get(key);
  }
  const current = { main: null, arm: null };
  function set(slot, next, once, speed) {
    if (current[slot] === next) { if (next) next.timeScale = speed; return; }
    const was = current[slot], moving = a => a && /^(walk|sprint|march|charge)\//.test(a.getClip().name);
    const fade = slot === 'main' ? 0.22 : 0.12;
    was?.fadeOut(fade);
    current[slot] = next;
    if (!next) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    next.fadeIn(fade).play();
    // walking into a run carries on from the same point of the stride
    if (moving(was) && moving(next)) next.time = was.time / was.getClip().duration * next.getClip().duration;
  }

  const hand = model.getObjectByName('arm-right');
  let held = null, flashing = 0, casting = true;
  // two cheats, built the first time they are used: rocket boots to fly by, and a shield for armour
  const steel = color => new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.28 });
  const lit = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, toneMapped: false });
  const piece = (parent, geometry, material, x, y, z) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = !material.isMeshBasicMaterial; parent.add(m); return m; };
  /** Put something on the body as it stands, to be carried by that bone from then on. */
  const wear = (bone, m) => { const to = model.getObjectByName(bone); if (to) { object.updateMatrixWorld(true); to.attach(m); } return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  let jetpack = null, shield = null, burning = 0;
  function makeBoots() {
    const shell = steel('#c23b2a'), dark = steel('#2a2f38'), flames = [], parts = [];
    for (const [bone, side] of [['leg-left', 1], ['leg-right', -1]]) {
      const leg = model.getObjectByName(bone);
      if (!leg) continue;
      object.updateMatrixWorld(true);
      const x = object.worldToLocal(leg.getWorldPosition(new THREE.Vector3())).x || side * 0.2, boot = new THREE.Group();
      piece(boot, box(0.36, 0.26, 0.5), shell, 0, 0.14, 0.03);
      piece(boot, box(0.38, 0.06, 0.52), dark, 0, 0.29, 0.03);
      piece(boot, box(0.3, 0.05, 0.02), lit('#ffd23f'), 0, 0.17, 0.29);
      piece(boot, new THREE.CylinderGeometry(0.09, 0.13, 0.12, 14), dark, 0, -0.04, -0.02);
      const flame = new THREE.Group(); flame.position.set(0, -0.1, -0.02);
      piece(flame, new THREE.ConeGeometry(0.12, 0.7, 14, 1, true).rotateX(Math.PI).translate(0, -0.35, 0), lit('#ff8a1f', 0.75), 0, 0, 0);
      piece(flame, new THREE.ConeGeometry(0.06, 0.42, 12, 1, true).rotateX(Math.PI).translate(0, -0.21, 0), lit('#bff3ff', 0.95), 0, 0, 0);
      boot.add(flame); flames.push(flame); boot.position.set(x, 0, 0); object.add(boot); parts.push(wear(bone, boot));
    }
    materials.push(shell, dark);
    return { flames, parts };
  }
  /** Part of a cylinder, standing upright round your front: translucent green, with a brighter edge all round. */
  function makeShield() {
    const g = new THREE.Group(), R = 1.05, ARC = 2.2, TALL = 1.7; // radius, how far round it goes (radians), height
    const wall = lit('#3dff7a', 0.28); wall.side = THREE.DoubleSide;
    piece(g, new THREE.CylinderGeometry(R, R, TALL, 40, 1, true, -ARC / 2, ARC), wall, 0, TALL / 2, 0);
    const edge = lit('#8dffb0', 0.9);
    for (const y of [0.02, TALL]) piece(g, new THREE.TorusGeometry(R, 0.022, 8, 48, ARC).rotateZ(Math.PI / 2 - ARC / 2).rotateX(Math.PI / 2), edge, 0, y, 0);
    for (const a of [-ARC / 2, ARC / 2]) piece(g, new THREE.CylinderGeometry(0.022, 0.022, TALL, 8), edge, R * Math.sin(a), TALL / 2, R * Math.cos(a));
    object.add(g);
    return g;
  }
  return {
    object,
    /** A shadow too small to see is not worth drawing. */
    shadow(on) { if (on !== casting) { casting = on; model.traverse(o => { if (o.isMesh) o.castShadow = on; }); } },
    /** Animate the body. With armPose set, the weapon arm plays that clip instead. */
    pose(name, { once = false, speed = 1, armPose = null, armSpeed = 1, armOnce = false, phase = null } = {}) {
      if (kind === 'robot') name = DRILL[name] || name;
      set('main', action(name, armPose ? 'body' : 'all'), once, speed);
      // held to a shared clock (0 to 1 through two steps), for bots that march in step
      if (phase !== null) { current.main.time = phase * current.main.getClip().duration; current.main.timeScale = 0; }
      set('arm', armPose ? action(armPose, 'arm') : null, armOnce, armSpeed);
    },
    hold(weapon) {
      if (held) hand.remove(held);
      held = weapon ? (weapon === 'breaker' ? breaker : weapon === 'emp' ? grenade : WEAPONS[weapon]).clone(true) : null;
      if (!held) return;
      held.position.set(-0.24, 0, 0.01);
      if (weapon !== 'baton' && weapon !== 'bat') held.rotation.y = -Math.PI / 2;
      held.scale.setScalar(weapon === 'scatter' || weapon === 'emp' ? 1.3 : weapon === 'breaker' ? 1.5 : weapon === 'blaster' || weapon === 'rail' ? 1 : 0.9);
      held.traverse(o => { if (o.isMesh) o.castShadow = true; });
      hand.add(held);
    },
    flash() { flashing = 0.12; },
    armour(on) {
      if (!shield) { if (!on) return; shield = makeShield(); }
      shield.visible = on;
    },
    /** Rocket boots, their flames as long as `thrust` (0 to 1); folded away at 0. */
    boots(thrust, dt) {
      if (!jetpack) { if (!thrust) return; jetpack = makeBoots(); }
      for (const p of jetpack.parts) p.visible = thrust > 0;
      burning += dt * 40;
      for (const f of jetpack.flames) f.scale.set(1.25, (0.55 + thrust * 1.3) * (1 + Math.sin(burning * 1.7) * 0.12 + Math.random() * 0.18), 1.25);
    },
    /** See-through, for when nobody can see you. */
    fade(on) {
      for (const m of materials) { m.transparent = on; m.opacity = on ? 0.25 : 1; m.depthWrite = !on; m.needsUpdate = true; }
      model.traverse(o => { if (o.isMesh && o.renderOrder === 1) o.visible = !on; }); // the outline drawn through walls
    },
    /** Wheels out (turning at `speed` metres a second) or folded away. */
    wheels(speed, dt) {
      for (const w of wheels) { w.hub.visible = speed > 0; w.spin.rotation.x += speed / radius * dt; }
    },
    /** `moved` is how far the animation goes on, where that is not the same as the time that has passed. */
    update(dt, moved = dt) {
      flashing -= dt;
      for (const m of materials) m.emissive.setScalar(flashing > 0 ? 0.8 : 0);
      mixer.update(moved);
    },
  };
}
