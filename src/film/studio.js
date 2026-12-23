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

export function studio(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050403);
  for (const [w, h, x, y, z, color, strength] of LIGHTS) {
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
    );
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    scene.add(light);
  }
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(scene, 0.02);
  maker.dispose();
  return texture;
}
