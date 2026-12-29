// Caged pets, following them home, and the shelter.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { blocked, addSolid } from './world.js';
import { findPath, walkable, nearestFree } from './nav.js';
import { sound } from './audio.js';

const CAMPS = window.MAP.places.camps; // names are edited in editor.html
const PETS = [
  { kind: 'dog', perk: 'digs up some change for you now and then' },
  { kind: 'cat', perk: 'spots bots from further away' },
  { kind: 'bunny', perk: 'helps you catch your breath faster' },
  { kind: 'hamster', perk: 'helps you heal faster' },
].map((p, i) => ({ ...p, name: CAMPS[i].pet, camp: i }));
const loader = new GLTFLoader();
const models = Object.fromEntries(await Promise.all(PETS.map(async p =>
  [p.kind, await loader.loadAsync(`assets/pets/animal-${p.kind}.glb`)])));

function animalActor(kind) {
  const source = models[kind], model = clone(source.scene);
  const size = new THREE.Box3().setFromObject(source.scene).getSize(new THREE.Vector3());
  model.scale.setScalar(0.5 / size.y);
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const object = new THREE.Group(); object.add(model);
  const mixer = new THREE.AnimationMixer(model);
  let current = null, name = '';
  return {
    object,
    play(next, speed = 1) {
      if (next !== name) {
        const action = mixer.clipAction(source.animations.find(c => c.name === next));
        const once = next === 'lie-down';
        action.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); action.clampWhenFinished = once;
        action.fadeIn(0.15).play(); current?.fadeOut(0.15); current = action; name = next;
      }
      current.timeScale = speed;
    },
    update: dt => mixer.update(dt),
  };
}

function label(text, color) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = 'bold 40px system-ui';
  g.font = font; c.width = g.measureText(text).width + 32; c.height = 60;
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 16, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(c.width / 70, c.height / 70, 1);
  return s;
}
const box = (parent, color, w, h, d, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
};

function makeCage(scene, at) {
  const cage = new THREE.Group(), door = new THREE.Group();
  box(cage, '#3b4045', 2.3, 0.12, 2.3, 0, 0.06, 0);
  for (const k of [-1.1, 1.1]) { // an open top, so you can see who is inside
    box(cage, '#3b4045', 2.3, 0.12, 0.12, 0, 1.5, k); box(cage, '#3b4045', 0.12, 0.12, 2.3, k, 1.5, 0);
  }
  for (let k = -1.05; k <= 1.06; k += 0.35) for (const [x, z, front] of [[k, -1.05], [-1.05, k], [1.05, k], [k, 1.05, true]])
    box(front ? door : cage, '#b9c2c9', 0.06, 1.4, 0.06, x, 0.78, z);
  cage.add(door); cage.scale.setScalar(0.65); cage.position.set(at.x, 0, -at.y); scene.add(cage);
  return { group: cage, door };
}

function makeShelter(scene, at) {
  const g = new THREE.Group(); g.position.set(at.x, 0, -at.y); g.scale.setScalar(0.85); // to sit on the amphitheatre stage
  const pad = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#d9c58f' }));
  pad.position.y = 0.1; pad.receiveShadow = true; g.add(pad);
  // fence with a gap facing the camera
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 14) {
    if (Math.abs(a - Math.PI / 2) < 0.6) continue;
    box(g, '#f0e6d2', 0.14, 0.8, 0.14, Math.cos(a) * 4.6, 0.4, Math.sin(a) * 4.6);
    box(g, '#f0e6d2', 1.0, 0.1, 0.06, Math.cos(a) * 4.6, 0.62, Math.sin(a) * 4.6).rotation.y = -a + Math.PI / 2;
  }
  box(g, '#a8653c', 2.2, 1.3, 1.6, 0, 0.75, -2.8);
  for (const s of [-1, 1]) box(g, '#7d2f2f', 1.45, 0.14, 1.9, s * 0.6, 1.65, -2.8).rotation.z = -s * 0.6;
  box(g, '#2a1c14', 0.7, 0.8, 0.05, 0, 0.5, -1.98);
  const sign = label('Pet Shelter', '#1f7a4c'); sign.position.set(0, 3.2, -2.8); g.add(sign);
  scene.add(g);
}

export function createRescue(scene, player, combat, say) {
  const shelter = nearestFree(window.MAP.places.shelter.x, window.MAP.places.shelter.y, 3);
  makeShelter(scene, shelter);
  addSolid(shelter.x, shelter.y + 2.4, 1); // the hut

  const pets = PETS.map(p => {
    const camp = combat.camps[p.camp];
    const actor = animalActor(p.kind), tag = label(p.name, '#163a5fcc');
    scene.add(actor.object, tag);
    const pet = { ...p, campAt: camp, actor, tag, cage: makeCage(scene, camp), state: 'caged',
      x: camp.x, y: camp.y, facing: Math.PI, hp: 30, path: [], repath: 0, goal: null, t: 0 };
    pet.unsolid = addSolid(camp.x, camp.y, 0.85);
    return pet;
  });
  const trail = []; // where the player has walked, newest first
  const followers = () => pets.filter(p => p.state === 'following' || p.state === 'down');
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let gate = null; // decides when a cage may be opened; set by the missions

  function behind(metres) {
    let from = player;
    for (const p of trail) {
      const d = distance(from, p);
      if (d >= metres) return { x: from.x + (p.x - from.x) * metres / d, y: from.y + (p.y - from.y) * metres / d };
      metres -= d; from = p;
    }
    return from;
  }

  function actionable() {
    for (const p of pets) {
      if (p.state === 'caged' && distance(player, p) < 3) return { pet: p, ...gate.check(p) };
      if (p.state === 'down' && distance(player, p) < 2.5) return { pet: p, text: `F: comfort ${p.name}`, ready: true };
    }
    return null;
  }

  function interact() {
    const a = actionable();
    if (!a?.ready) return;
    const p = a.pet;
    if (p.state === 'caged') { if (gate.open(p)) release(p); return; }
    say(`${p.name} is back on their paws`);
    p.state = 'following'; p.hp = 30;
  }
  function release(p) {
    p.unsolid();
    say(`${p.name} is free! Lead the way to the shelter.`); sound('clear');
    // a couple of bots come to take the pet back, partway home
    combat.ambush({ x: p.x + (shelter.x - p.x) * 0.5, y: p.y + (shelter.y - p.y) * 0.5 }, p.kind === 'dog' ? ['scout', 'scout', 'scout'] : ['scout', 'shooter', 'shooter', 'brute']);
    p.state = 'following'; p.hp = 30;
  }
  /** Put a pet straight into the shelter (loading a saved game). */
  function sendHome(p) {
    p.unsolid();
    Object.assign(p, { state: 'home', x: shelter.x + Math.random() * 3 - 1.5, y: shelter.y - Math.random() * 2, t: 0, goal: null });
    p.cage.door.position.x = 2.2;
  }

  function hurt(p, amount) {
    p.hp -= amount; sound('hurt');
    if (p.hp <= 0) { p.state = 'down'; say(`${p.name} is too scared to move. Go and help!`); }
  }

  function move(p, goal, speed, dt) {
    p.repath -= dt;
    if (p.repath <= 0) {
      p.repath = 0.6; p.path = walkable(p, goal, 0.25) ? [] : findPath(p, goal);
      while (p.path.length > 1 && walkable(p, p.path[1], 0.25)) p.path.shift();
    }
    while (p.path.length && distance(p, p.path[0]) < 0.8) p.path.shift();
    const next = p.path[0] || goal, d = distance(p, next);
    if (d < 0.1) return 0;
    const step = Math.min(d, speed * dt), dx = (next.x - p.x) / d * step, dy = (next.y - p.y) / d * step;
    const bx = p.x, by = p.y;
    if (!blocked(p.x + dx, p.y, 0.25)) p.x += dx;
    if (!blocked(p.x, p.y + dy, 0.25)) p.y += dy;
    const want = Math.atan2(next.x - p.x, -(next.y - p.y));
    p.facing += Math.atan2(Math.sin(want - p.facing), Math.cos(want - p.facing)) * Math.min(1, dt * 10);
    return Math.hypot(p.x - bx, p.y - by) / dt;
  }

  function update(dt) {
    if (!trail.length || distance(player, trail[0]) > 0.5) { trail.unshift({ x: player.x, y: player.y }); trail.length = Math.min(trail.length, 60); }
    let place = 0;
    for (const p of pets) {
      let anim = 'idle', speed = 1;
      if (p.state === 'caged') {
        anim = p.campAt.cleared ? 'positive' : 'scared';
      } else if (p.state === 'following') {
        const target = behind(1.6 + place++ * 1.1), gap = distance(p, target);
        if (distance(p, player) > 35) { p.x = target.x; p.y = target.y; } // hopelessly lost: catch up
        const moved = gap > 0.4 ? move(p, target, Math.min(7.5, 1 + gap * 3), dt) : 0;
        p.pace = (p.pace || 0) + (moved - (p.pace || 0)) * (1 - Math.exp(-dt * 6));
        p.running = p.pace > (p.running ? 2.4 : 3.4);
        if (p.running) { anim = 'run'; speed = p.pace / 5; } else if (p.pace > 0.25) { anim = 'walk'; speed = p.pace / 1.5; }
        if (distance(p, shelter) < 4.5) {
          p.state = 'home'; p.goal = null; p.t = 0; sound('clear');
          say(`${p.name} is safe!${p.perk ? ` ${p.name} ${p.perk}.` : ''}`);
        }
      } else if (p.state === 'down') {
        anim = 'lie-down';
      } else { // home: potter about the pen
        if ((p.t -= dt) <= 0) {
          p.t = 2 + Math.random() * 4;
          const a = Math.random() * 6.28, r = Math.random() * 2.8;
          p.goal = { x: shelter.x + Math.cos(a) * r, y: shelter.y + Math.sin(a) * r - 0.5 };
        }
        if (p.goal && distance(p, p.goal) > 0.3 && move(p, p.goal, 1, dt) > 0.2) anim = 'walk';
      }
      if (p.state !== 'caged') p.cage.door.position.x = THREE.MathUtils.damp(p.cage.door.position.x, 2.2, 5, dt);
      p.actor.play(anim, speed); p.actor.update(dt);
      p.actor.object.position.set(p.x, 0.12, -p.y); p.actor.object.rotation.y = p.facing;
      p.tag.position.set(p.x, p.state === 'caged' ? 2.1 : 1.25, -p.y);
    }
  }

  /** After a knock-out, pets that were still on the way are caught and caged again. */
  function recapture() {
    for (const p of followers()) {
      Object.assign(p, { state: 'caged', x: p.campAt.x, y: p.campAt.y, facing: Math.PI, path: [] });
      p.cage.door.position.x = 0; p.unsolid = addSolid(p.x, p.y, 1.25);
    }
    trail.length = 0;
  }

  return {
    shelter, pets, update, interact, actionable, followers, hurt, recapture, release, sendHome, setGate: g => gate = g,
    has: kind => pets.some(p => p.kind === kind && p.state === 'home'),
    get home() { return pets.filter(p => p.state === 'home').length; },
  };
}
