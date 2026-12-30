// The guns and the grenade. Each points along +z with its grip at the origin, ready to sit in a hand.
import * as THREE from 'three';

const metal = (color, roughness = 0.35) => new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness });
const power = color => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6 });
function kit() {
  const g = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); g.add(m); return m; };
  return {
    g, add,
    box: (w, h, d, material, x, y, z, pitch = 0) => { add(new THREE.BoxGeometry(w, h, d), material, x, y, z).rotation.x = pitch; },
    /** A cylinder lying along the barrel. */
    tube: (r, length, material, x, y, z, sides = 18, r2 = r) => add(new THREE.CylinderGeometry(r2, r, length, sides).rotateX(Math.PI / 2), material, x, y, z),
    ring: (r, thick, material, x, y, z, sides = 24) => add(new THREE.TorusGeometry(r, thick, 8, sides), material, x, y, z),
    /** A side profile, as [z, y] points, given some width. */
    slab: (points, width, material, x = 0, bevel = 0.006) => {
      const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
      const shaped = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
      return add(shaped.translate(0, 0, -width / 2).rotateY(-Math.PI / 2), material, x);
    },
  };
}

/** A sidearm with a coil barrel and a charge cell you can see. */
export function blasterModel() {
  const { g, add, box, tube, ring, slab } = kit();
  const shell = metal('#d7dee8', 0.3), dark = metal('#1c2230'), steel = metal('#7f8da3', 0.25), glow = power('#53e0ff');
  slab([[-0.09, 0.05], [-0.09, 0.12], [-0.05, 0.145], [0.1, 0.145], [0.16, 0.12], [0.16, 0.07], [0.09, 0.045]], 0.062, shell);
  slab([[-0.085, 0.05], [0.03, 0.05], [0.005, -0.075], [-0.07, -0.082], [-0.075, -0.02]], 0.044, dark); // grip
  for (let i = 0; i < 4; i++) box(0.056, 0.006, 0.05, steel, 0, -0.005 - i * 0.018, -0.032 - i * 0.003, -0.18);
  add(new THREE.TorusGeometry(0.032, 0.006, 8, 16, Math.PI), dark, 0, 0.048, 0.045).rotation.set(0, Math.PI / 2, Math.PI);
  box(0.012, 0.028, 0.008, glow, 0, 0.032, 0.035, 0.3); // trigger
  tube(0.022, 0.13, dark, 0, 0.098, 0.2);
  for (const z of [0.175, 0.205, 0.235]) ring(0.031, 0.006, glow, 0, 0.098, z);
  tube(0.036, 0.022, shell, 0, 0.098, 0.27, 8);
  tube(0.014, 0.008, glow, 0, 0.098, 0.284);
  slab([[0.1, 0.045], [0.25, 0.05], [0.25, 0.064], [0.1, 0.07]], 0.03, steel); // underslung brace
  box(0.03, 0.012, 0.17, dark, 0, 0.156, 0.01);
  for (let i = 0; i < 6; i++) box(0.036, 0.008, 0.01, steel, 0, 0.165, -0.06 + i * 0.026);
  box(0.008, 0.022, 0.012, dark, 0, 0.175, 0.085); box(0.008, 0.008, 0.008, glow, 0, 0.19, 0.085);
  for (const s of [-1, 1]) {
    box(0.006, 0.036, 0.075, dark, s * 0.037, 0.098, -0.015);
    box(0.004, 0.022, 0.06, glow, s * 0.041, 0.098, -0.015); // the charge cell
    for (let i = 0; i < 3; i++) box(0.004, 0.04, 0.008, dark, s * 0.037, 0.105, 0.06 + i * 0.018, 0.5);
  }
  tube(0.024, 0.02, steel, 0, 0.098, -0.105, 8);
  return g;
}

/** The wall breaker: two rails round a furnace core, fed from a drum. */
export function breakerModel() {
  const { g, add, box, tube, ring, slab } = kit();
  const armour = metal('#5a1f1c', 0.45), dark = metal('#171b24'), steel = metal('#8b98ac', 0.25), brass = metal('#d79b3a', 0.3), glow = power('#ff8a2a');
  slab([[-0.14, 0.04], [-0.14, 0.17], [-0.08, 0.21], [0.11, 0.21], [0.15, 0.17], [0.15, 0.04]], 0.11, armour);
  slab([[-0.3, 0.02], [-0.3, 0.15], [-0.27, 0.16], [-0.14, 0.15], [-0.14, 0.08], [-0.25, 0.02]], 0.05, dark); // stock
  box(0.062, 0.14, 0.02, steel, 0, 0.085, -0.31);
  slab([[-0.075, 0.045], [-0.005, 0.045], [-0.035, -0.085], [-0.095, -0.085]], 0.048, dark); // grip
  add(new THREE.TorusGeometry(0.036, 0.007, 8, 16, Math.PI), dark, 0, 0.04, 0.025).rotation.set(0, Math.PI / 2, Math.PI);
  slab([[0.13, 0.045], [0.19, 0.045], [0.175, -0.05], [0.125, -0.05]], 0.044, dark); // foregrip
  for (const y of [0.185, 0.065]) {
    box(0.06, 0.034, 0.34, dark, 0, y, 0.31);
    box(0.066, 0.01, 0.3, steel, 0, y + (y > 0.1 ? 0.022 : -0.022), 0.3);
    for (let i = 0; i < 5; i++) box(0.02, 0.006, 0.026, glow, 0, y + (y > 0.1 ? -0.02 : 0.02), 0.2 + i * 0.057);
    box(0.072, 0.048, 0.035, brass, 0, y, 0.49);
  }
  tube(0.018, 0.3, glow, 0, 0.125, 0.3);
  for (const z of [0.19, 0.27, 0.35, 0.43]) { ring(0.064, 0.011, steel, 0, 0.125, z, 8); ring(0.042, 0.004, glow, 0, 0.125, z); }
  tube(0.075, 0.09, brass, 0, 0.005, 0.045, 12); // drum
  for (const z of [0.005, 0.085]) ring(0.066, 0.008, dark, 0, 0.005, z, 12);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; tube(0.012, 0.004, glow, 0.042 * Math.cos(a), 0.005 + 0.042 * Math.sin(a), 0.092); }
  box(0.05, 0.05, 0.11, dark, 0, 0.24, -0.02); tube(0.026, 0.02, steel, 0, 0.245, 0.042); tube(0.018, 0.006, glow, 0, 0.245, 0.054); // sight
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) box(0.006, 0.075, 0.014, dark, s * 0.062, 0.135, -0.09 + i * 0.033, 0.55);
    for (let i = 0; i < 4; i++) box(0.006, 0.018, 0.022, i % 2 ? dark : brass, s * 0.062, 0.062, 0.05 + i * 0.022, -0.6);
    tube(0.011, 0.2, brass, s * 0.052, 0.19, 0.19);
  }
  return g;
}

/** An EMP grenade: a charged core in a cage, with a pin and lever. */
export function empModel() {
  const { g, add, ring } = kit();
  const dark = metal('#20243a'), steel = metal('#9aa6bb', 0.25), glow = power('#a68bff');
  add(new THREE.IcosahedronGeometry(0.052, 1), glow);
  ring(0.064, 0.008, dark, 0, 0, 0, 32);
  ring(0.064, 0.008, dark, 0, 0, 0, 32).rotation.y = Math.PI / 2;
  ring(0.066, 0.011, steel, 0, 0, 0, 32).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(new THREE.BoxGeometry(0.014, 0.024, 0.014), dark, 0.072 * Math.cos(a), 0, 0.072 * Math.sin(a)); }
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.026, 0.034, 0.022, 8), dark, 0, s * 0.062, 0).rotation.z = s < 0 ? Math.PI : 0;
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.006, 12), glow, 0, s * 0.076, 0);
  }
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.028, 10), steel, 0, 0.09, 0);
  add(new THREE.BoxGeometry(0.016, 0.008, 0.075), steel, 0, 0.104, 0.028).rotation.x = 0.25;
  add(new THREE.TorusGeometry(0.018, 0.004, 8, 20), steel, 0, 0.11, -0.016);
  return g;
}
