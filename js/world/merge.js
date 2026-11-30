import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Static meshes of one chunk, merged by material. The older rooms make one
// mesh (and one material) per box: a detailed level is several hundred draw
// calls, and the bottom of the silo, six detailed levels in a row, passed
// 800. Meshes that look alike - same kind of material, colour, texture,
// finish - become one.
//
// Left alone: anything the game still reaches for after building (what
// `keep` returns true for - interactables, things that move), lettering on a
// canvas (tools/world-check.cjs reads plates one by one), instanced batches,
// transparent and double-material meshes, and anything with a non-identity
// group above it that will move.
function signature(mesh) {
  const m = mesh.material, g = mesh.geometry;
  const attrs = Object.keys(g.attributes).sort().join(",");
  const colour = m.color ? m.color.getHexString() : "";
  const emissive = m.emissive ? `${m.emissive.getHexString()}:${m.emissiveIntensity}` : "";
  return [m.type, colour, emissive, m.map?.uuid, m.normalMap?.uuid, m.roughnessMap?.uuid, m.roughness, m.metalness, m.side, m.vertexColors, m.fog, m.toneMapped, m.depthTest, attrs, mesh.castShadow, mesh.receiveShadow, Boolean(mesh.raycast === THREE.Mesh.prototype.raycast)].join("|");
}

export function mergeStatic(root, keep) {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const skipped = new Set();
  root.traverse((o) => {
    if (skipped.has(o.parent) || keep(o)) { skipped.add(o); return; }
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent || m.map?.isCanvasTexture || !o.visible || o.renderOrder) return;
    if (o.children.length) return;
    const key = signature(o);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  let removed = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geometries = list.map((mesh) => {
      const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone());
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
      for (const name of Object.keys(g.morphAttributes)) delete g.morphAttributes[name];
      return g;
    });
    const merged = mergeGeometries(geometries);
    if (!merged) continue;
    const first = list[0];
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    if (first.raycast !== THREE.Mesh.prototype.raycast) mesh.raycast = first.raycast;
    mesh.name = "merged";
    root.add(mesh);
    // Not disposed: some geometries are shared with meshes left alone.
    for (const old of list) old.removeFromParent();
    removed += list.length - 1;
  }
  return removed;
}
