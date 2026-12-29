// Sign posts around campus that teach what has to be collected, and why.
import * as THREE from 'three';
import { label } from './world.js';
import { nearestFree } from './nav.js';

export function createHints(scene, { combat, loot, rescue, player }) {
  const P = window.MAP.places, camp = P.camps[0];
  const towards = (a, b, m) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: a.x + (b.x - a.x) / l * m, y: a.y + (b.y - a.y) / l * m }; };
  const bin = loot.bins.reduce((a, b) => Math.hypot(b.x - P.canteens[2].x, b.y - P.canteens[2].y) < Math.hypot(a.x - P.canteens[2].x, a.y - P.canteens[2].y) ? b : a);
  const list = [
    [{ x: P.start.x + 4, y: P.start.y + 2 }, 'Start here', 'Your baton is not enough for what is coming. Collect Scrap 🔩, Circuits 💾 and Batteries 🔋, then build better weapons at the Workbench beside the shelter.'],
    [towards(bin, P.canteens[2], 1.8), 'Dustbins', 'Search the campus dustbins (F). Some are empty, some hold parts or a little money. They fill up again after a while.'],
    [towards(camp, P.shelter, 22), 'Bot camp ahead', 'Sneak (C) and pick off stragglers first. Destroyed bots drop parts. A Pulse blaster makes camps far easier.'],
    [{ x: P.canteens[0].x - 3, y: P.canteens[0].y - 3 }, 'Canteen', 'Health does not fully come back by itself. Earn money, buy food here, and press E to eat it.'],
    [{ x: P.labs[0].x, y: P.labs[0].y }, 'Labs', 'Labs and the bags left in classrooms hold the rarer parts: circuits and batteries. Some rooms are guarded.'],
    [{ x: -18, y: 120 }, 'Locked cages', 'Some cages will not open with force. Keep 3 Batteries 🔋 with you before you go to the Kohli court.'],
  ].map(([at, title, text]) => {
    const p = nearestFree(at.x, at.y, 0.6), g = new THREE.Group();
    g.position.set(p.x, 0, -p.y);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), new THREE.MeshLambertMaterial({ color: '#4a4f55' }));
    post.position.y = 0.85; g.add(post);
    const sign = label(`? ${title}`, '#9a6b00', 100); sign.position.y = 2; g.add(sign);
    scene.add(g);
    return { ...p, title, text };
  });
  return {
    list,
    near: () => player.h < 2.5 ? list.find(h => Math.hypot(h.x - player.x, h.y - player.y) < 5) : null,
  };
}
