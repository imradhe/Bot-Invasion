// The sun's cycle, shown by the reference's sky, plus a torch for the player after dark.
import * as THREE from 'three';

const MINUTE = 6; // real seconds to a minute on the campus clock: an hour takes six minutes
const DAY = 1440 * MINUTE;

export function createDayNight(scene, campus) {
  const torch = new THREE.PointLight('#ffe2b0', 0, 18, 1.4);
  scene.add(torch);
  let shownHour = -9, shownNight = -9;
  const clock = { time: 0.36, night: 0 }; // 0 = midnight, 0.5 = noon
  clock.update = (dt, player) => {
    clock.time = (clock.time + dt / DAY) % 1;
    const hour = clock.time * 24;
    if (Math.abs(hour - shownHour) > 0.15) { shownHour = hour; campus.sky.set(hour); } // redrawing the sky is not free
    clock.night = campus.U.night.value;
    if (clock.night !== shownNight) { shownNight = clock.night; campus.extra.night.forEach(f => f(clock.night)); }
    torch.intensity = clock.night * 14;
    torch.position.set(player.x, 3, -player.y);
  };
  // a real getter, so it always reads the current time
  return Object.defineProperty(clock, 'label', {
    get() {
      const minutes = Math.floor(clock.time * 1440 + 1e-6);
      return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    },
  });
}
