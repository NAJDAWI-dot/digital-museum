// Reflections for the metal: a black studio with a few long soft lights.
import * as THREE from 'three';

const LIGHTS = [
  [5, 2, 0, 9, 1, 0xfff0d8, 9],
  [1, 8, -8, 3, 3, 0xffe6cc, 4.5],
  [1, 8, 8, 3, -4, 0xbfd4ff, 5],
  [10, 0.5, 0, 3, 10, 0xffe0b0, 2.4],
  [12, 3, 0, 4, -10, 0x9fb4d8, 0.9],
  [3, 1.2, -6, 7, -6, 0xffe6c4, 4],
]; // width, height, x, y, z, colour, strength

// The film's own: the soft boxes a crew would hang round the ring, none so
// strong that bare metal burns out in it.
export const RIG = [
  [6, 2.6, 0, 9, 2.5, 0xfff1de, 3.2],
  [1.2, 7, -9, 3.5, 2, 0xffe2c2, 1.9],
  [1.2, 7, 9, 3, -4, 0xf2f3fa, 1.6],
  [9, 0.8, 0, 3.4, 10, 0xffe6c4, 1.5],
  [10, 3, 0, 5, -11, 0xdde1ea, 0.5],
];

export function studio(renderer, lights = LIGHTS) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050403);
  for (const [w, h, x, y, z, color, strength] of lights) {
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
    );
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    scene.add(light);
  }
  const maker = new THREE.PMREMGenerator(renderer);
  const made = maker.fromScene(scene, 0.02);
  maker.dispose();
  return made;
}
