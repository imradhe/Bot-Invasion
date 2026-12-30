// The weather cheats: a clouded sky, and rain that falls around the camera.
import * as THREE from 'three';

const DROPS = 2500, SIDE = 44, TALL = 24, LONG = 0.6, FALL = 20;

export function createWeather(scene, campus, clock) {
  const points = new Float32Array(DROPS * 6);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3));
  const rain = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#b9c9dd', transparent: true, opacity: 0.55, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false;
  scene.add(rain); rain.userData.moves = rain.userData.game = false; // it is already where it should be
  const drops = Array.from({ length: DROPS }, () => [Math.random() * SIDE, Math.random() * TALL, Math.random() * SIDE]);
  const wrap = (v, around) => around + ((v - around) % SIDE + SIDE * 1.5) % SIDE - SIDE / 2;
  const sky = campus.sky, grey = new THREE.Color();
  let raining = false, cloudy = false;
  // the sky is drawn afresh as the hour moves on, so the clouding goes over it each time
  clock.weather = () => {
    const cover = raining ? 0.05 : cloudy ? 0.2 : 0.5, dim = raining ? 0.3 : cloudy ? 0.5 : 1;
    for (const m of [sky.mat, sky.envMat]) m.uniforms.uCloud.value = cover;
    sky.sun.intensity *= dim;
    const fog = scene.fog.color;
    if (dim < 1) fog.lerp(grey.setScalar((fog.r + fog.g + fog.b) / 3), 0.8).multiplyScalar(raining ? 0.7 : 0.85);
    scene.fog.density = raining ? 0.0045 : cloudy ? 0.0018 : 0.0011;
  };
  return {
    set(on) { ({ rain: raining, cloudy } = on); clock.redraw(); },
    /** How much darker the whole picture is. */
    get gloom() { return raining ? 0.8 : cloudy ? 0.9 : 1; },
    update(dt, camera, indoors) {
      rain.visible = raining && !indoors;
      if (!rain.visible) return;
      const p = camera.position, floor = p.y - 8;
      for (let i = 0; i < DROPS; i++) {
        const d = drops[i];
        d[1] = (d[1] - FALL * dt + TALL) % TALL;
        const x = wrap(d[0], p.x), y = floor + d[1], z = wrap(d[2], p.z);
        points.set([x, y, z, x + 0.05, y + LONG, z], i * 6);
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
