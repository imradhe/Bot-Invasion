// The Locator: the device itself, the moment you win it, and taking it out of your pocket to use it.
// It is drawn in a small scene of its own, over the game, so that no wall can get between you and your own hands.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { povHands } from './handheld.js';
import { itemModel } from './items.js';
import { sound } from './audio.js';

const canvasTexture = (w, h) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { g: c.getContext('2d'), map };
};

/** A rugged handheld, 0.24 wide and 0.38 tall, its face towards +z. `light(on, t)` runs its screen. */
export function locatorModel() {
  const group = new THREE.Group();
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...extra });
  const orange = mat('#e8892b'), black = mat('#161a21'), steel = mat('#aab2bd', { metalness: 0.85, roughness: 0.3 });
  const part = (geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); group.add(m); return m; };
  const slab = (w, h, d, r) => {
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
    s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
    return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).translate(0, 0, -d / 2);
  };
  part(slab(0.23, 0.37, 0.036, 0.03), orange);
  part(slab(0.204, 0.344, 0.008, 0.022), black, 0, 0, 0.022);
  for (const x of [-0.1, 0.1]) for (const y of [-0.165, 0.165]) part(new THREE.CylinderGeometry(0.022, 0.022, 0.056, 16).rotateX(Math.PI / 2), black, x, y, 0); // corner bumpers
  part(new THREE.CylinderGeometry(0.012, 0.016, 0.11, 12), black, 0.075, 0.235, 0);
  part(new THREE.SphereGeometry(0.018, 14, 10), orange, 0.075, 0.295, 0);
  part(new THREE.BoxGeometry(0.05, 0.02, 0.03), steel, -0.06, 0.19, 0);
  const screen = canvasTexture(360, 430);
  part(new THREE.PlaneGeometry(0.176, 0.21), new THREE.MeshBasicMaterial({ map: screen.map, toneMapped: false }), 0, 0.043, 0.0335);
  const button = part(new THREE.CylinderGeometry(0.03, 0.03, 0.016, 28).rotateX(Math.PI / 2), mat('#2f7bff', { emissive: '#1d4fa0', emissiveIntensity: 0.5 }), 0, -0.118, 0.034);
  part(new THREE.TorusGeometry(0.036, 0.004, 8, 28), steel, 0, -0.118, 0.031);
  for (const x of [-0.068, 0.068]) for (const y of [-0.102, -0.134]) part(new THREE.BoxGeometry(0.028, 0.016, 0.008), steel, x, y, 0.029);
  const badge = canvasTexture(256, 48);
  badge.g.fillStyle = '#53e0ff'; badge.g.font = '800 28px system-ui'; badge.g.textAlign = 'center'; badge.g.fillText('BLUE LOCUS', 128, 34); badge.map.needsUpdate = true;
  part(new THREE.PlaneGeometry(0.12, 0.022), new THREE.MeshBasicMaterial({ map: badge.map, transparent: true, toneMapped: false }), 0, -0.162, 0.033);

  const BOTS = [[-90, -60, '#ffd23f'], [70, -110, '#ffd23f'], [110, 40, '#4aa3ff'], [-60, 100, '#ff4a3d'], [40, 80, '#ffd23f']];
  function light(on, t = 0) {
    const g = screen.g;
    g.fillStyle = on ? '#04131c' : '#090c10'; g.fillRect(0, 0, 360, 430);
    if (on) {
      g.strokeStyle = '#1f6f7a'; g.lineWidth = 3;
      for (const r of [50, 100, 150]) { g.beginPath(); g.arc(180, 220, r, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(30, 220); g.lineTo(330, 220); g.moveTo(180, 70); g.lineTo(180, 370); g.stroke();
      g.fillStyle = '#53e0ff33'; g.beginPath(); g.moveTo(180, 220); g.arc(180, 220, 150, t * 3, t * 3 + 0.9); g.fill();
      for (const [x, y, c] of BOTS) { g.fillStyle = c; g.beginPath(); g.arc(180 + x, 220 + y, 9, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(180, 205); g.lineTo(192, 232); g.lineTo(180, 225); g.lineTo(168, 232); g.fill();
      g.fillStyle = '#53e0ff'; g.font = '700 26px system-ui'; g.textAlign = 'center'; g.fillText('LOCATOR', 180, 36); g.fillText('5 BOTS IN RANGE', 180, 408);
    }
    screen.map.needsUpdate = true;
  }
  light(false);
  return { group, button, light };
}

export function createLocator(renderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 10);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight('#fff', 1.8); sun.position.set(0.5, 1, 1); scene.add(sun);
  const device = locatorModel();
  const holding = povHands(0.23, [-1]);
  const rig = new THREE.Group(); rig.add(device.group, holding); scene.add(rig);
  // anything else being shown off, each brought to the same size about its own middle
  const shown = {};
  function trophy(kind) {
    if (!shown[kind]) {
      const model = itemModel(kind), box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const k = (kind === 'bat' ? 0.52 : 0.34) / Math.max(size.x, size.y);
      model.scale.setScalar(k); model.position.copy(mid).multiplyScalar(-k);
      const holder = new THREE.Group(); holder.add(model); if (kind === 'bat') { holder.rotation.z = 0.6; holder.position.y = 0.05; }
      shown[kind] = new THREE.Group(); shown[kind].add(holder); rig.add(shown[kind]);
    }
    return shown[kind];
  }
  // the other hand, one finger out
  const skin = new THREE.MeshStandardMaterial({ color: '#8a4b36', roughness: 0.8 }), sleeve = new THREE.MeshStandardMaterial({ color: '#3fae6a', roughness: 0.8 });
  const finger = new THREE.Group(); scene.add(finger);
  const bit = (w, h, d, m, x, y, z, turn = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.z = turn; finger.add(b); };
  bit(0.022, 0.07, 0.022, skin, 0.022, -0.03, 0.004, 0.62); bit(0.06, 0.07, 0.05, skin, 0.068, -0.085, 0.015, 0.62); bit(0.08, 0.34, 0.08, sleeve, 0.19, -0.25, 0.03, 0.66);
  const halo = (() => {
    const { g, map } = canvasTexture(256, 256), glow = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    glow.addColorStop(0, '#ffd23f88'); glow.addColorStop(0.5, '#2f7bff33'); glow.addColorStop(1, '#0000');
    g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    m.position.z = -0.25; scene.add(m); return m;
  })();
  const sky = new THREE.Color('#0a1020');

  let mode = null, t = 0, done = null, clicked = false;
  const ease = x => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  function pose(dt) {
    t += dt;
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    if (mode === 'award') {
      rig.position.set(0, 0.055 + Math.sin(t * 1.6) * 0.008, -1.02);
      rig.rotation.set(-0.08, Math.sin(t * 0.9) * 0.6, 0);
      halo.position.set(0, 0.06, -1.3); halo.scale.setScalar(1 + Math.sin(t * 2) * 0.05);
      device.light(true, t);
      return;
    }
    // up out of the right-hand pocket, a press of the button, then up to your face
    const up = ease(t / 0.5), press = ease((t - 0.5) / 0.3), close = ease((t - 1.05) / 0.45);
    rig.position.set(THREE.MathUtils.lerp(0.42, 0, up), THREE.MathUtils.lerp(-0.78, -0.02, up) - close * 0.045, -0.78 + close * 0.34);
    rig.rotation.set(-0.5 + up * 0.38, (1 - up) * -0.9, (1 - up) * -0.8);
    const away = t < 0.95 ? 1 - press : ease((t - 0.95) / 0.25);
    const push = t > 0.76 && t < 0.94 ? 0.008 : 0;
    finger.position.set(rig.position.x + 0.006 + away * 0.3, rig.position.y - 0.12 - away * 0.3, rig.position.z + 0.062 - push);
    device.button.position.z = 0.034 - push;
    if (t > 0.8 && !clicked) { clicked = true; sound('pickup'); }
    device.light(clicked, t);
    if (t > 1.55) { const then = done; stop(); then?.(); }
  }
  function stop() { mode = null; done = null; }
  return {
    get busy() { return mode === 'take'; },
    get awarding() { return mode === 'award'; },
    /** Out of the pocket and switched on; `then` is called when it is ready to read. */
    take(then) { for (const m of Object.values(shown)) m.visible = false; device.group.visible = true; mode = 'take'; t = 0; done = then; clicked = false; finger.visible = true; halo.visible = false; scene.background = null; sound('step'); },
    /** Held up and turning, for as long as the achievement is on screen. */
    award(kind = 'locator') {
      mode = 'award'; t = 0; finger.visible = false; holding.visible = false; halo.visible = true; scene.background = sky; sound('clear');
      for (const m of Object.values(shown)) m.visible = false;
      device.group.visible = kind === 'locator';
      if (kind !== 'locator') trophy(kind).visible = true;
    },
    stop,
    /** Done with the pocket: straight to what comes after. */
    skip() { if (mode === 'take') t = 9; },
    /** Call each frame after the game is drawn; in the award it takes the whole screen. */
    draw(dt, exposure) {
      if (!mode) return;
      holding.visible = mode === 'take';
      pose(dt);
      if (!mode) return;
      const auto = renderer.autoClear;
      renderer.autoClear = mode === 'award';
      renderer.setRenderTarget(null);
      if (mode !== 'award') renderer.clearDepth();
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
      renderer.render(scene, camera);
      renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = auto;
    },
  };
}
