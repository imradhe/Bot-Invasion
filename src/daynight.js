// The sun's cycle: sky, fog and light colours, lamp pools after dark and a torch for the player.
import * as THREE from 'three';

const DAY = 480; // seconds for a full day and night
const colour = c => new THREE.Color(c);
const SKY = { night: colour('#0d1530'), dusk: colour('#e8946a'), day: colour('#a9d3ef') };

export function createDayNight(scene, sun, hemisphere, lamps) {
  // soft discs of light under each lamp
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,220,140,.9)'); fade.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), material, lamps.length);
  const m = new THREE.Matrix4();
  lamps.forEach(([x, y], i) => pools.setMatrixAt(i, m.makeTranslation(x, 0.17, -y)));
  scene.add(pools);
  const torch = new THREE.PointLight('#ffe2b0', 0, 18, 1.4);
  scene.add(torch);

  const sky = new THREE.Color();
  const clock = { time: 0.36 }; // 0 = midnight, 0.5 = noon
  Object.assign(clock, {
    offset: new THREE.Vector3(30, 55, 20),
    night: 0,
    update(dt, player) {
      clock.time = (clock.time + dt / DAY) % 1;
      const height = Math.sin((clock.time - 0.25) * Math.PI * 2); // -1 midnight, 1 noon
      const light = THREE.MathUtils.smoothstep(height, -0.25, 0.35);
      clock.night = 1 - light;
      sky.copy(SKY.night).lerp(SKY.day, light).lerp(SKY.dusk, Math.max(0, 1 - Math.abs(height) * 3) * 0.7);
      scene.background.copy(sky); scene.fog.color.copy(sky);
      sun.color.set('#8fa8ff').lerp(colour('#fff1d6'), light);
      sun.intensity = 0.45 + 1.55 * light;
      hemisphere.intensity = 0.55 + 1.05 * light;
      clock.offset.set(Math.cos((clock.time - 0.25) * Math.PI * 2) * 40, 25 + Math.abs(height) * 35, 20);
      material.opacity = clock.night * 0.55;
      torch.intensity = clock.night * 14;
      torch.position.set(player.x, 3.2, -player.y);
    },
  });
  // a real getter (Object.assign would copy its value once and freeze it)
  return Object.defineProperty(clock, 'label', {
    get() {
      const minutes = Math.floor(clock.time * 1440 / 10) * 10;
      return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    },
  });
}
