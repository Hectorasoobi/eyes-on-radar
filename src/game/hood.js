// The sliding hood of the Spitfire. In the model its frame belongs to the fuselage and its glass to the windscreen,
// so both pieces are cut out of those meshes and put into a group of their own that can slide back over the spine.
import * as THREE from 'three';

// Which triangles hang together? Returns one list of triangle numbers per loose piece of the mesh, with its bounding box.
function islands(geometry, matrix) {
  const position = geometry.attributes.position,
    index = geometry.index?.array,
    corners = index ? index.length : position.count;
  const places = [],
    first = new Map(),
    same = new Int32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix),
      name = [p.x, p.y, p.z].map((n) => Math.round(n * 2000)).join();
    places.push(p);
    if (!first.has(name)) first.set(name, i);
    same[i] = first.get(name);
  }
  const parent = Int32Array.from(same.keys()),
    top = (i) => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
  const corner = (n) => (index ? index[n] : n);
  for (let n = 0; n < corners; n += 3) {
    const a = top(same[corner(n)]);
    parent[top(same[corner(n + 1)])] = a;
    parent[top(same[corner(n + 2)])] = a;
  }
  const found = new Map();
  for (let n = 0; n < corners; n += 3) {
    const root = top(same[corner(n)]);
    if (!found.has(root)) found.set(root, { corners: [], box: new THREE.Box3() });
    const piece = found.get(root);
    for (let k = 0; k < 3; k++) {
      const i = corner(n + k);
      piece.corners.push(i);
      piece.box.expandByPoint(places[i]);
    }
  }
  return [...found.values()];
}

const isHood = ({ min, max }) => min.z > 0.2 && max.z < 0.88 && min.y > 0.34 && max.y > 0.6 && max.x - min.x > 0.4;

export function cutHood(root, part) {
  const hood = new THREE.Group();
  root.updateWorldMatrix(true, true);
  const toRoot = root.matrixWorld.clone().invert();
  for (const mesh of [part.body, part.canopy]) {
    if (!mesh?.isMesh) continue;
    const matrix = toRoot.clone().multiply(mesh.matrixWorld),
      keep = [],
      cut = [];
    for (const piece of islands(mesh.geometry, matrix)) {
      const list = isHood(piece.box) ? cut : keep;
      for (const i of piece.corners) list.push(i);
    }
    if (!cut.length) continue;
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(cut);
    mesh.geometry.setIndex(keep);
    const piece = new THREE.Mesh(geometry, mesh.material);
    piece.castShadow = mesh.castShadow;
    piece.receiveShadow = mesh.receiveShadow;
    piece.renderOrder = mesh.renderOrder;
    matrix.decompose(piece.position, piece.quaternion, piece.scale);
    hood.add(piece);
  }
  root.add(hood);
  part.hood = hood;
}
export const HOOD = 0.56; // how far it slides, in metres
