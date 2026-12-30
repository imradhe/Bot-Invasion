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
  // wheels on the outside of each foot, only out for the run from the factory
  const wheels = [], radius = height * 0.12;
  if (kind === 'robot') {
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
      const clip = source.animations.find(c => c.name === name);
      const tracks = clip.tracks.filter(t => part === 'all' || t.name.startsWith('arm-right') === (part === 'arm'));
      cache.set(key, mixer.clipAction(new THREE.AnimationClip(key, clip.duration, tracks)));
    }
    return cache.get(key);
  }
  const current = { main: null, arm: null };
  function set(slot, next, once, speed) {
    if (current[slot] === next) { if (next) next.timeScale = speed; return; }
    const was = current[slot], moving = a => a && /^(walk|sprint)\//.test(a.getClip().name);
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
  return {
    object,
    /** A shadow too small to see is not worth drawing. */
    shadow(on) { if (on !== casting) { casting = on; model.traverse(o => { if (o.isMesh) o.castShadow = on; }); } },
    /** Animate the body. With armPose set, the weapon arm plays that clip instead. */
    pose(name, { once = false, speed = 1, armPose = null, armSpeed = 1, armOnce = false } = {}) {
      set('main', action(name, armPose ? 'body' : 'all'), once, speed);
      set('arm', armPose ? action(armPose, 'arm') : null, armOnce, armSpeed);
    },
    hold(weapon) {
      if (held) hand.remove(held);
      held = weapon ? WEAPONS[weapon].clone(true) : null;
      if (!held) return;
      held.position.set(-0.24, 0, 0.01);
      if (weapon !== 'baton' && weapon !== 'bat') held.rotation.y = -Math.PI / 2;
      held.scale.setScalar(weapon === 'scatter' ? 1.3 : weapon === 'blaster' || weapon === 'rail' ? 1 : 0.9);
      held.traverse(o => { if (o.isMesh) o.castShadow = true; });
      hand.add(held);
    },
    flash() { flashing = 0.12; },
    /** See-through, for when nobody can see you. */
    fade(on) {
      for (const m of materials) { m.transparent = on; m.opacity = on ? 0.25 : 1; m.depthWrite = !on; m.needsUpdate = true; }
      model.traverse(o => { if (o.isMesh && o.renderOrder === 1) o.visible = !on; }); // the outline drawn through walls
    },
    /** Wheels out (turning at `speed` metres a second) or folded away. */
    wheels(speed, dt) {
      for (const w of wheels) { w.hub.visible = speed > 0; w.spin.rotation.x += speed / radius * dt; }
    },
    update(dt) {
      flashing -= dt;
      for (const m of materials) m.emissive.setScalar(flashing > 0 ? 0.8 : 0);
      mixer.update(dt);
    },
  };
}
