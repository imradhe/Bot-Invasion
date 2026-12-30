// What you hold in the prologue: the phone with its screen, the Blue Locus brochure, and your own hands
// when the camera looks through your eyes. Also aims the character's one-piece arms at what they hold.
import * as THREE from 'three';

const SKIN = '#8a4b36', SLEEVE = '#3fae6a';
const lit = color => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
// printed and glowing things are drawn as they are, so the words stay readable in any light
const flat = map => new THREE.MeshBasicMaterial({ map, toneMapped: false });
const canvasTexture = (w, h) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { g: c.getContext('2d'), t };
};
const box = (w, h, d, material, x = 0, y = 0, z = 0, parent) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); parent?.add(m); return m;
};

/** The phone's screen: 'locked' with no network, or the voicemail playing, `s` seconds in. */
export function phoneScreen() {
  const { g, t } = canvasTexture(540, 1116);
  const font = (size, weight = 600) => `${weight} ${size}px system-ui, sans-serif`;
  const say = (text, x, y, size, color, weight, align = 'center') => { g.font = font(size, weight); g.fillStyle = color; g.textAlign = align; g.fillText(text, x, y); };
  const WORDS = ['“Where are you?', 'Bots everywhere!', 'Run away.', 'Save yourself.', 'It’s Blue Locus', 'Robotics!”'];
  const draw = (state, s = 0) => {
    g.fillStyle = '#0d1421'; g.fillRect(0, 0, 540, 1116);
    say('14:00', 40, 56, 34, '#fff', 700, 'left'); say('No service', 500, 56, 32, '#ff6b5e', 700, 'right');
    if (state === 'locked') {
      say('14:00', 270, 320, 170, '#fff', 300); say('Wednesday', 270, 385, 38, '#9fb0c8');
      g.fillStyle = '#1b2638'; g.fillRect(40, 500, 460, 150); g.fillRect(40, 670, 460, 150);
      say('⚠  No network', 270, 590, 44, '#ff6b5e', 700);
      say('1 missed call · 1 voicemail', 270, 760, 34, '#fff');
    } else {
      say('VOICEMAIL', 270, 150, 30, '#7f93b0', 700);
      g.fillStyle = '#2f7bff'; g.beginPath(); g.arc(270, 255, 66, 0, 7); g.fill();
      say('K', 270, 280, 70, '#fff', 800);
      say('Karthik', 270, 388, 52, '#fff', 700);
      for (let i = 0; i < 34; i++) { // the voice
        const h = 10 + Math.abs(Math.sin(i * 1.7 + s * 9) * Math.sin(i * 0.6 + s * 4)) * 80;
        g.fillStyle = i / 34 < s / 7 ? '#53e0ff' : '#2b3b55'; g.fillRect(33 + i * 14, 470 - h / 2, 8, h);
      }
      WORDS.forEach((line, i) => { if (s > 0.4 + i * 0.95) say(line, 270, 600 + i * 72, 54, '#fff', 800); });
      say(`0:${String(Math.min(7, Math.floor(s))).padStart(2, '0')} / 0:07`, 270, 1060, 32, '#7f93b0');
    }
    t.needsUpdate = true;
  };
  draw('locked');
  return { texture: t, draw };
}

/** The brochure, printed from its artwork. */
export function brochureArt(src) {
  const { g, t } = canvasTexture(900, 1275);
  g.fillStyle = '#f6f8fc'; g.fillRect(0, 0, 900, 1275);
  const image = new Image();
  image.onload = () => { g.drawImage(image, 0, 0, 900, 1275); t.needsUpdate = true; };
  image.src = src;
  return t;
}

/** A thin thing with the print on its +z face. */
export function printed(w, h, depth, map, edge) {
  const side = lit(edge);
  return box(w, h, depth, [side, side, side, side, flat(map), side]);
}

/** Your own hands round the sides of something `w` wide, as you see them looking at it. */
export function povHands(w, sides = [-1, 1]) {
  const group = new THREE.Group(), skin = lit(SKIN), sleeve = lit(SLEEVE);
  for (const s of sides) {
    const x = s * (w / 2 + 0.02);
    box(0.07, 0.15, 0.07, skin, x, -0.21, -0.02, group);           // palm, behind the edge
    box(0.05, 0.04, 0.04, skin, x - s * 0.02, -0.19, 0.03, group); // thumb, over the edge, clear of the print
    const arm = box(0.09, 0.42, 0.09, sleeve, x + s * 0.09, -0.45, 0.02, group);
    arm.rotation.z = s * 0.45;
  }
  return group;
}

/** Point an arm (a single piece that reaches sideways from the shoulder) at a place in the world. */
const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
export function reach(actor, side, target, much = 1) {
  const arm = actor.object.getObjectByName(`arm-${side}`);
  arm.parent.updateWorldMatrix(true, false);
  arm.updateWorldMatrix(false, false);
  b.copy(target).sub(a.setFromMatrixPosition(arm.matrixWorld)).normalize();
  b.applyQuaternion(arm.parent.getWorldQuaternion(q).invert());
  arm.quaternion.slerp(q.setFromUnitVectors(a.set(side === 'left' ? 1 : -1, -0.12, 0).normalize(), b), much);
}
