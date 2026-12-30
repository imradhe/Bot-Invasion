// The Blue Locus Robotics mark, drawn straight onto a canvas. Whatever the system runs carries it.
// (The same shapes as assets/blue-locus/logo.svg.)
import * as THREE from 'three';

const DOTS = [[-31.4, 37.4, 1.8], [-43.2, 21.1, 2.4], [-47.2, 1.6, 3], [-43.1, -17.4, 3.5], [-31.7, -32.9, 4.1], [-15.3, -42.2, 4.7],
  [3.1, -44, 5.2], [20.3, -38.2, 5.8], [33.5, -26.2, 6.3], [40.5, -10.1, 6.9], [40.3, 7.1, 7.5]];

/** The round mark, centred on (x, y) with radius r. */
export function drawMark(g, x, y, r) {
  const k = r / 66;
  const disc = (dx, dy, radius, color) => { g.fillStyle = color; g.beginPath(); g.arc(x + dx * k, y + dy * k, radius * k, 0, Math.PI * 2); g.fill(); };
  disc(0, 0, 66, '#0b1f3a');
  DOTS.forEach(([dx, dy, radius], i) => disc(dx, dy, radius, i < 6 ? '#2f7bff' : '#53e0ff'));
  g.strokeStyle = '#53e0ff'; g.lineWidth = 4.62 * k; g.beginPath(); g.arc(x, y, 19.8 * k, 0, Math.PI * 2); g.stroke();
  disc(0, 0, 8.58, '#fff');
}

/** Mark and name side by side on a white plate `width` wide, its top left at (x, y). */
export function drawPlate(g, x, y, width) {
  const k = width / 500, h = 160 * k;
  g.save();
  g.fillStyle = '#f6f8fc'; g.beginPath(); g.roundRect(x, y, width, h, 18 * k); g.fill();
  drawMark(g, x + 86 * k, y + 80 * k, 62 * k);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.font = `800 ${58 * k}px system-ui`; g.fillStyle = '#0b1f3a'; g.fillText('blue ', x + 166 * k, y + 84 * k);
  const lead = g.measureText('blue ').width; g.fillStyle = '#2f7bff'; g.fillText('locus', x + 166 * k + lead, y + 84 * k);
  g.font = `600 ${27 * k}px system-ui`; g.fillStyle = '#0b1f3a'; g.fillText('R O B O T I C S', x + 169 * k, y + 126 * k);
  g.restore();
}

function textured(width, height, draw) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
}

let mark = null, plate = null, inlay = null;
/** The mark as part of a bot's own plating: lit and shaded like the rest of it, set into a shallow round recess. */
export function inlayMaterial() {
  if (!inlay) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const g = canvas.getContext('2d');
    const shade = g.createRadialGradient(128, 128, 98, 128, 128, 128); // the plating dips towards it
    shade.addColorStop(0, '#000000b0'); shade.addColorStop(1, '#00000000');
    g.fillStyle = shade; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
    drawMark(g, 128, 128, 104);
    g.lineWidth = 7;
    g.strokeStyle = '#00000099'; g.beginPath(); g.arc(128, 128, 105, Math.PI * 0.9, Math.PI * 1.9); g.stroke(); // the upper lip in shadow
    g.strokeStyle = '#ffffff88'; g.beginPath(); g.arc(128, 128, 105, -Math.PI * 0.1, Math.PI * 0.9); g.stroke(); // the lower one catching light
    inlay = new THREE.CanvasTexture(canvas); inlay.colorSpace = THREE.SRGBColorSpace; inlay.anisotropy = 8;
  }
  return new THREE.MeshStandardMaterial({ map: inlay, emissive: '#000000', roughness: 0.55, metalness: 0.25, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}
const disc = new THREE.CircleGeometry(1, 32), board = new THREE.PlaneGeometry(1, 0.32);
/** The mark as a badge to stick on a thing, facing +z. */
export function badge(radius) {
  const m = new THREE.Mesh(disc, mark ||= textured(128, 128, g => drawMark(g, 64, 64, 63)));
  m.scale.setScalar(radius); return m;
}
/** The name plate, `width` metres wide, facing +z. */
export function namePlate(width) {
  const m = new THREE.Mesh(board, plate ||= textured(500, 160, g => drawPlate(g, 0, 0, 500)));
  m.scale.setScalar(width); return m;
}
