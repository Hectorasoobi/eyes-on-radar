// Models that several scenes share: the ship's cat, a flying helmet, a torpedo, a mackerel, a gull. One small file, loaded after the title.
import * as THREE from 'three';
import { loadPacked } from '../core/loader.js';

let file;
// Packed numbers become plain ones, so that the shapes can be moved, joined and bent.
export const plain = (mesh) => {
  const from = mesh.geometry,
    g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(from.attributes)) {
    const n = a.itemSize,
      out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, n));
  }
  if (from.index) g.setIndex(from.index.clone());
  g.applyMatrix4(mesh.matrixWorld);
  return { geometry: g, map: mesh.material.map, bumps: mesh.material.normalMap };
};
// { cat, helmet, torpedo, fish, gull }, each { geometry, map }
export const guests = () =>
  (file ??= loadPacked('guests').then((g) => {
    const out = {};
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (o.isMesh) out[(o.name || o.parent.name).replace(/_.*/, '')] = plain(o);
    });
    for (const { map } of Object.values(out)) map.anisotropy = 4;
    return out;
  }));
// An aerial torpedo of 1942, 18 inches thick, nose towards -z. long: from tip to tip.
export async function torpedoMesh(long = 4.95) {
  const { torpedo } = await guests(),
    m = new THREE.Mesh(
      torpedo.geometry.clone().scale(long / 5.048, long / 5.048, long / 5.048),
      new THREE.MeshStandardMaterial({ map: torpedo.map, roughness: 0.42, metalness: 0.35 }),
    );
  m.castShadow = m.receiveShadow = true;
  return m;
}
