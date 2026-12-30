// The visitors' register on the CIE reception desk: it lies closed, swings open when you read it,
// and shows which floor Blue Locus is on, with that floor's plan.
import * as THREE from 'three';

const W = 0.42, D = 0.56, TOP = 0.93; // one page, and how high it lies
const OPEN = 1.4, FOUND = 2.2; // seconds: when the cover is over, and when the entry is picked out

const sheet = (w, h) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { g: c.getContext('2d'), map };
};
function write(g, text, x, y, size, color = '#2a2118', weight = 600, align = 'left') {
  g.font = `${weight} ${size}px system-ui, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(text, x, y);
}
const paper = g => { g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, 600, 800); };

export function createRegister(M) {
  const office = M.places.items.find(o => o.id === 4);
  const cover = sheet(600, 800), list = sheet(600, 800), plan = sheet(600, 800);
  cover.g.fillStyle = '#7a1f1a'; cover.g.fillRect(0, 0, 600, 800);
  cover.g.strokeStyle = '#d9b25a'; cover.g.lineWidth = 8; cover.g.strokeRect(36, 36, 528, 728);
  write(cover.g, 'CIE', 300, 330, 150, '#f0d48a', 800, 'center');
  write(cover.g, 'VISITORS’ REGISTER', 300, 420, 40, '#f0d48a', 700, 'center');

  // the entries; the one you came for is ringed once you have found it
  function entries(found) {
    const g = list.g; paper(g);
    write(g, 'Startups at CIE', 40, 80, 46, '#2a2118', 800);
    write(g, 'NAME', 40, 150, 24, '#8a7a5a', 700); write(g, 'WHERE', 420, 150, 24, '#8a7a5a', 700);
    [['Kisan Drones', 'First'], ['Paperlane', 'First'], ['Blue Locus Robotics', 'Second'], ['Saral Health', 'Third'], ['Voltnest', 'Third']]
      .forEach(([name, floor], i) => {
        const y = 220 + i * 90, ours = i === 2;
        if (ours && found) { g.fillStyle = `rgba(255,210,31,${0.55 + 0.25 * found})`; g.fillRect(24, y - 46, 552, 68); }
        g.fillStyle = '#d5c9aa'; g.fillRect(40, y + 28, 520, 3);
        write(g, name, 40, y, 32, '#2a2118', ours ? 800 : 500); write(g, floor, 420, y, 32, '#2a2118', ours ? 800 : 500);
      });
    if (found) { write(g, 'Blue Locus Robotics', 300, 700, 40, '#b3261e', 800, 'center'); write(g, 'SECOND FLOOR', 300, 756, 46, '#b3261e', 800, 'center'); }
    list.map.needsUpdate = true;
  }

  // the floor it is on, drawn from the campus model, with the room marked
  let floor = null;
  function drawPlan(mark) {
    const g = plan.g; paper(g);
    write(g, 'CIE · Second floor', 40, 70, 40, '#2a2118', 800);
    if (floor) {
      const points = floor.rings.flat(2);
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const k = Math.min(520 / (x1 - x0), 640 / (y1 - y0));
      const at = ([x, y]) => [300 + (x - (x0 + x1) / 2) * k, 440 - (y - (y0 + y1) / 2) * k];
      const trace = rings => { g.beginPath(); for (const ring of rings) { ring.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p))); g.closePath(); } };
      g.fillStyle = '#e2d6b6'; for (const part of floor.rings) { trace(part); g.fill('evenodd'); }
      g.strokeStyle = '#6b5a3c'; g.lineWidth = 2; for (const part of floor.walls) { trace(part); g.stroke(); }
      g.fillStyle = '#3a7bd5'; for (const s of floor.stairs) { trace([s]); g.fill(); }
      write(g, '■ stairs', 40, 778, 26, '#3a7bd5', 700);
      if (mark) {
        const [x, y] = at(office.at);
        g.fillStyle = '#d7261b'; g.beginPath(); g.arc(x, y, 13 + mark * 7, 0, 7); g.fill();
        g.strokeStyle = '#d7261b'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 34 + mark * 12, 0, 7); g.stroke();
        write(g, 'BLUE LOCUS', Math.max(130, Math.min(470, x)), y - 62, 34, '#b3261e', 800, 'center');
      }
    }
    plan.map.needsUpdate = true;
  }

  const printed = map => new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const page = (material, x, y, turn = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.02, D - 0.02), material);
    m.position.set(x, y, 0); m.rotation.set(-Math.PI / 2, 0, turn, 'ZXY');
    return m;
  };
  const slab = (w, h, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, D), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
  const book = new THREE.Group(); book.position.y = TOP;
  const block = slab(W, 0.04, '#ece3cc'); block.position.x = W / 2;
  const front = new THREE.Group(); front.position.y = 0.028; // hinged along the spine
  const board = slab(W, 0.016, '#7a1f1a'); board.position.x = W / 2;
  front.add(board, page(printed(cover.map), W / 2, 0.01), page(printed(plan.map), W / 2, -0.01, Math.PI));
  book.add(block, page(printed(list.map), W / 2, 0.021), front);
  book.position.x = 0;
  entries(0); drawPlan(0);

  let reading = false, t = 0;
  const spot = new THREE.Vector3(), eye = new THREE.Vector3(), from = new THREE.Vector3(), aim = new THREE.Vector3(), was = new THREE.Vector3();
  const smooth = v => (v = Math.max(0, Math.min(1, v))) * v * (3 - 2 * v);
  let first = true, turnTo = 0, fov = 60;

  return {
    book,
    get reading() { return reading; },
    /** Still opening, and not yet showing what you came for. */
    get playing() { return reading && t < FOUND; },
    skip() { if (reading) t = Math.max(t, FOUND); },
    /** The floor plans arrive once the campus is built. */
    setFloor(data) { floor = data; drawPlan(0); },
    /** Start reading: `desk` is where the desk stands, in three's coordinates, and you read from your side of it. */
    open(desk, reader) {
      turnTo = Math.atan2(reader.x - desk.x, -reader.y - desk.z);
      book.rotation.y = turnTo;
      spot.set(desk.x, desk.y + TOP, desk.z);
      reading = true; t = 0; first = true;
      document.getElementById('book-close').hidden = true;
    },
    /** True once it could be closed (not before it has opened). */
    close() {
      if (!reading || t < FOUND) return false;
      reading = false; front.rotation.z = 0; entries(0); drawPlan(0);
      document.getElementById('book-close').hidden = true;
      return true;
    },
    film(dt, camera) {
      if (!reading) return false;
      t += dt;
      if (first) { first = false; from.copy(camera.position); was.copy(camera.position).add(camera.getWorldDirection(aim).multiplyScalar(2)); fov = camera.fov; }
      front.rotation.z = smooth((t - 0.6) / (OPEN - 0.6)) * Math.PI;
      if (t > FOUND) {
        const beat = 0.5 + 0.5 * Math.sin((t - FOUND) * 5);
        entries(0.2 + beat * 0.8); drawPlan(0.2 + beat * 0.8);
        document.getElementById('book-close').hidden = false;
      }
      // straight down over both pages, far enough back that they fit a narrow window too
      const high = Math.max(0.68, 0.82 / camera.aspect);
      const k = smooth(t / 0.8);
      eye.set(Math.sin(turnTo) * 0.16, high, Math.cos(turnTo) * 0.16).add(spot);
      camera.position.lerpVectors(from, eye, k);
      camera.lookAt(aim.lerpVectors(was, spot, k));
      camera.fov = fov + (60 - fov) * k; camera.updateProjectionMatrix();
      return true;
    },
  };
}
