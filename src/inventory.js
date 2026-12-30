// The pictures on the inventory page: each thing drawn once, from its own model, by a little renderer of its own.
import * as THREE from 'three';
import { itemModel } from './items.js';
import { locatorModel } from './locator.js';

const shots = {};
export function picture(kind) {
  if (shots[kind]) return shots[kind];
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(192, 192);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
  scene.add(new THREE.HemisphereLight('#ffffff', '#55607a', 2.4));
  const sun = new THREE.DirectionalLight('#fff0d0', 2); sun.position.set(2, 3, 4); scene.add(sun);
  const thing = kind === 'locator' ? locatorModel().group : itemModel(kind);
  if (kind === 'bat') thing.rotation.z = 0.7; // corner to corner, so that all of it shows
  else thing.rotation.set(0.35, -0.5, 0);
  scene.add(thing); thing.updateMatrixWorld(true);
  const ball = new THREE.Box3().setFromObject(thing).getBoundingSphere(new THREE.Sphere());
  camera.position.copy(ball.center).add(new THREE.Vector3(0, 0, ball.radius / Math.sin(camera.fov * Math.PI / 360)));
  camera.lookAt(ball.center);
  renderer.render(scene, camera);
  shots[kind] = renderer.domElement.toDataURL();
  renderer.dispose(); renderer.forceContextLoss();
  return shots[kind];
}
