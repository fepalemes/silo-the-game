import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RISERS, WING_OFFSETS, WORLD, wingSpec } from "../config.js";
import { mulberry32 } from "../textures.js";
import { addThickSlab, buildBandGeometry } from "./primitives.js";
import { Kit, kitMaterial } from "./kit.js";
import { claimPanel, letteringMaterial, mountPlate, onPanel } from "./signs.js";
import { makePlaqueTexture } from "../textures.js";

// The bottom of the silo.
//
// Level 144 is where the shaft has a floor (references/siloep9_exhaustfans):
// a dark floor a metre under the galleries, with great caged exhaust fans
// turning in it, grilled vent stacks, pipes lying across it and small amber
// lamps on posts. It closes the light well: the four levels below 144 are
// reached down the stair, through the hole round it, and see the well's
// floor overhead.
//
// Under the last level is what the silo was dug with (references/
// lu00cp2cquge1, one-for-the-nerds-...): a cavern the width of the silo with
// rock walls in bands, steel lattice on its floor, and in the middle the
// digging machine - a tower of pipework and lit platforms with a ladder tower
// up its side, standing on four jointed legs with cutting wheels for feet.
// It is seen from levels 145-148 and the last flights of the stair, through
// the open bottom of the well; it is not walked in.

// --- Level 144's floor ---------------------------------------------------------
export function buildFanFloor(group, station) {
  const FY = -1.0, OUTER = 15.3;
  const kit = new Kit(group);
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x2c2b28, roughness: 0.97, metalness: 0.05, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x4a4844, roughness: 0.95, side: THREE.DoubleSide });
  addThickSlab(group, { innerR: WORLD.hubR + 0.15, outerR: OUTER, thetaStart: 0, thetaEnd: Math.PI * 2, y: FY, thickness: 0.4, topMat: floorMat, edgeMat, segments: 72 });
  // A low wall up to the gallery, and a skirt closing the gap to its edge.
  group.add(new THREE.Mesh(buildBandGeometry(OUTER, 0, Math.PI * 2, -0.6, FY, 72, false), edgeMat));
  const skirt = new THREE.RingGeometry(OUTER, WORLD.ringInnerR + 0.05, 72, 1);
  skirt.rotateX(-Math.PI / 2);
  const skirtMesh = new THREE.Mesh(skirt, edgeMat);
  skirtMesh.position.y = -0.6;
  group.add(skirtMesh);

  // Six fans between the risers' bearings and the decks', caged and turning.
  const blades = [];
  for (let i = 0; i < 12; i++) {
    const b = new THREE.BoxGeometry(1.95, 0.04, 0.42);
    b.rotateX(0.35);
    b.translate(1.1, 0, 0);
    b.rotateY((i / 12) * Math.PI * 2);
    blades.push(b.toNonIndexed());
  }
  const bladeGeo = mergeGeometries(blades);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xb9a586, roughness: 0.6, metalness: 0.35 });
  const fans = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3, r = 11.5;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    kit.cyl(x, FY + 0.35, z, 2.3, 0.7, "rust", { seg: 28, open: true, solid: false });
    kit.torus(x, FY + 0.7, z, 2.3, 0.08, "rust", { rotX: Math.PI / 2, seg: 28 });
    kit.torus(x, FY + 0.05, z, 2.45, 0.12, "darkMetal", { rotX: Math.PI / 2, seg: 28 });
    for (const rr of [0.7, 1.4, 2.1]) kit.torus(x, FY + 0.72, z, rr, 0.015, "darkMetal", { rotX: Math.PI / 2, seg: 24 });
    for (let s = 0; s < 12; s++) kit.box(x + Math.cos(s * Math.PI / 6) * 1.15, FY + 0.72, z + Math.sin(s * Math.PI / 6) * 1.15, 2.3, 0.02, 0.02, "darkMetal", { rotY: -s * Math.PI / 6, solid: false });
    kit.cyl(x, FY + 0.45, z, 0.36, 0.2, "paintTeal", { seg: 14, solid: false });
    const fan = new THREE.Mesh(bladeGeo, bladeMat);
    fan.position.set(x, FY + 0.42, z);
    fan.name = "exhaust-fan";
    fan.raycast = () => {};
    group.add(fan);
    fans.push(fan);
    // A grilled stack nearer the stair, and an amber post lamp.
    const sx = 8.0 * Math.cos(a), sz = 8.0 * Math.sin(a);
    kit.cyl(sx, FY + 0.65, sz, 0.55, 1.3, "rust", { seg: 18, open: true, solid: false });
    kit.torus(sx, FY + 1.3, sz, 0.55, 0.04, "darkMetal", { rotX: Math.PI / 2, seg: 18 });
    for (let s = -2; s <= 2; s++) kit.box(sx + s * 0.2 * Math.cos(a + Math.PI / 2), FY + 1.28, sz + s * 0.2 * Math.sin(a + Math.PI / 2), 0.03, 0.03, 1.0, "darkMetal", { rotY: -a, solid: false });
    for (const e of [-0.2, 0.2]) {
      const lx = 9.4 * Math.cos(a + e), lz = 9.4 * Math.sin(a + e);
      kit.cyl(lx, FY + 0.3, lz, 0.12, 0.6, "rust", { seg: 8, solid: false });
      kit.cyl(lx, FY + 0.66, lz, 0.1, 0.12, "glowAmber", { seg: 8, solid: false });
    }
    // A pipe lying across the floor, curving away round the well.
    const pr = 14.4;
    kit.torus(0, FY + 0.16, 0, pr, 0.14, "rust", { arc: 0.5, rotX: -Math.PI / 2, rotZ: -(a + 0.85), seg: 16 });
  }
  kit.finish();
  const lamp = (a, color, intensity) => { const l = new THREE.PointLight(color, intensity, 14, 2); l.position.set(10 * Math.cos(a), FY + 1.2, 10 * Math.sin(a)); group.add(l); };
  lamp(Math.PI / 6, 0xffb060, 28);
  lamp(Math.PI / 6 + Math.PI, 0xffb060, 28);
  // Turned by index.js each frame while the level is near.
  return (dt) => {
    for (const [i, fan] of fans.entries()) { fan.rotation.y += dt * (2.6 + i * 0.15); fan.updateMatrix(); }
  };
}

// --- The cavern under the silo, and the machine -----------------------------------
export function buildDiggerCavern(scene, layout, interactables = []) {
  const last = layout.stations[layout.stations.length - 1];
  const group = new THREE.Group();
  // Not "structure": world-check.cjs counts what hits the silo's own shell
  // as a leak, and this is a cavern, not the shell.
  group.name = "digger-cavern";
  group.position.y = last.y;
  scene.add(group);
  const kit = new Kit(group);
  const rand = mulberry32(7331);
  const R = 56, FLOOR = -52, CEIL = -0.7;

  // Rock in bands, roughened so it is not a smooth tube.
  const wall = new THREE.CylinderGeometry(R, R, CEIL - FLOOR, 72, 24, true);
  const p = wall.attributes.position, colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const band = Math.sin(y * 1.7) * 0.5 + Math.sin(y * 0.43 + x * 0.05) * 0.8;
    const k = 1 + (band + (rand() - 0.5) * 0.6) / R;
    p.setXYZ(i, x * k, y, z * k);
    const tone = 0.22 + 0.06 * Math.sin(y * 2.1) + rand() * 0.05;
    colors.push(tone, tone * 0.98, tone * 0.95);
  }
  wall.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  wall.computeVertexNormals();
  wall.translate(0, (CEIL + FLOOR) / 2, 0);
  // A little light of its own: the work lamps' glow on the rock, which the
  // few real lights cannot reach across a cavern this size.
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98, metalness: 0.02, emissive: 0x15120f, side: THREE.BackSide });
  group.add(new THREE.Mesh(wall, rockMat));
  // The cavern's roof: open over the light well, and cut where the hidden
  // store's shaft comes through (accessHole).
  const roof = new THREE.Shape().absarc(0, 0, R + 1.5, 0, Math.PI * 2, false);
  roof.holes.push(new THREE.Path().absarc(0, 0, WORLD.ringInnerR - 0.1, 0, Math.PI * 2, true));
  const shaft = accessHole(layout);
  if (shaft) roof.holes.push(new THREE.Path(shaft.corners(0.06).map(({ x, z }) => new THREE.Vector2(x, z))));
  const ceiling = new THREE.ShapeGeometry(roof, 72);
  ceiling.rotateX(Math.PI / 2);
  const ceilingMesh = new THREE.Mesh(ceiling, new THREE.MeshStandardMaterial({ color: 0x2f2c29, roughness: 1, side: THREE.DoubleSide }));
  ceilingMesh.position.y = CEIL;
  group.add(ceilingMesh);
  const floor = new THREE.CircleGeometry(R + 1.5, 72);
  floor.rotateX(-Math.PI / 2);
  kit.add(floor, kitMaterial("rock"), { y: FLOOR, solid: false });
  // Steel lattice over the floor: rings and spokes.
  // Low, so the walk round the machine steps over it.
  for (const rr of [16, 26, 36, 46]) kit.torus(0, FLOOR + 0.08, 0, rr, 0.09, "darkMetal", { rotX: Math.PI / 2, seg: 64 });
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    kit.box(31 * Math.cos(a), FLOOR + 0.08, 31 * Math.sin(a), 30, 0.16, 0.3, "darkMetal", { rotY: -a, solid: false });
  }

  // The tower: base housing, drum, body caged in pipes, decks, lamps.
  // Its top well below the last level, so from the bays the eye reaches its
  // body and legs rather than stopping on a lid.
  const TOP = -17;
  kit.cyl(0, FLOOR + 3, 0, 12, 6, "rustLit", { seg: 32, solid: false });
  kit.cyl(0, FLOOR + 6.4, 0, 12.6, 0.8, "metalLit", { seg: 32, solid: false });
  kit.cyl(0, FLOOR + 11, 0, 10, 9, "rustLit", { r2: 11.5, seg: 32, solid: false });
  kit.cyl(0, (FLOOR + 15 + TOP) / 2, 0, 7, TOP - FLOOR - 15, "metalLit", { seg: 28, open: true, solid: false });
  kit.cyl(0, TOP - 4, 0, 6.9, 0.3, "metalLit", { seg: 28, solid: false });
  for (let k = 0; k < 12; k++) kit.box(4.5 * Math.cos(k * 0.52), TOP - 3.7, 4.5 * Math.sin(k * 0.52), 0.5, 0.3, 0.5, "glowWarm", { solid: false });
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * Math.PI * 2 + rand() * 0.05;
    const r = 7.3 + (k % 3) * 0.35;
    const y0 = FLOOR + 15 + rand() * 3, y1 = TOP - rand() * 4;
    kit.cyl(r * Math.cos(a), (y0 + y1) / 2, r * Math.sin(a), 0.16 + (k % 4) * 0.06, y1 - y0, k % 5 ? "steelLit" : "rustLit", { seg: 6, solid: false });
  }
  for (let y = FLOOR + 16; y < TOP; y += 3.4) kit.torus(0, y, 0, 7.8, 0.12, "rustLit", { rotX: Math.PI / 2, seg: 40 });
  for (const y of [FLOOR + 15, FLOOR + 25, FLOOR + 35, TOP - 1]) {
    const deck = new THREE.RingGeometry(7, 9.4, 40, 1);
    deck.rotateX(-Math.PI / 2);
    kit.add(deck, kitMaterial("metalLit"), { y, solid: false });
    kit.torus(0, y + 1.05, 0, 9.4, 0.04, "paintOrange", { rotX: Math.PI / 2, seg: 40 });
  }
  // Work lamps all over it: what makes it read as a machine in the dark.
  for (let k = 0; k < 90; k++) {
    const a = rand() * Math.PI * 2, y = FLOOR + 4 + rand() * (TOP - FLOOR - 6);
    const r = y < FLOOR + 15 ? 11.6 : 8.1;
    kit.box(r * Math.cos(a), y, r * Math.sin(a), 0.5, 0.32, 0.5, rand() < 0.8 ? "glowWarm" : "glowAmber", { solid: false });
  }
  // The head: an open ring on spokes, and the mast up to the stair's core.
  kit.torus(0, TOP + 0.4, 0, 6.6, 0.45, "rustLit", { rotX: Math.PI / 2, seg: 32 });
  for (let k = 0; k < 6; k++) kit.box(3.3 * Math.cos(k * Math.PI / 3), TOP + 0.4, 3.3 * Math.sin(k * Math.PI / 3), 6.6, 0.5, 0.5, "rustLit", { rotY: -k * Math.PI / 3, solid: false });
  kit.cyl(0, (TOP - 5) / 2, 0, 1.1, -5 - TOP, "metalLit", { seg: 16, solid: false });
  for (const y of [TOP + 2, TOP + 6, -7]) kit.cyl(0, y, 0, 1.6, 0.7, "rustLit", { seg: 16, solid: false });
  // A crane arm reaching out from the head, as in the reference.
  kit.rod([0, TOP + 0.6, 0], [12, TOP + 6, -6], 0.35, "rustLit");
  kit.rod([12, TOP + 6, -6], [12, TOP - 6, -6], 0.04, "metalLit");
  // A lattice ladder tower up one side.
  {
    const a = 0.7, r = 10.6, x = r * Math.cos(a), z = r * Math.sin(a);
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) kit.cyl(x + dx, (FLOOR + TOP) / 2, z + dz, 0.12, TOP - FLOOR, "rustLit", { seg: 6, solid: false });
    for (let y = FLOOR + 1; y < TOP; y += 2.2) {
      kit.box(x, y, z - 1.2, 2.4, 0.1, 0.1, "rustLit", { solid: false });
      kit.box(x, y, z + 1.2, 2.4, 0.1, 0.1, "rustLit", { solid: false });
      kit.rod([x - 1.2, y, z - 1.2], [x + 1.2, y + 2.2, z - 1.2], 0.05, "rustLit");
      kit.rod([x - 1.2, y, z + 1.2], [x + 1.2, y + 2.2, z + 1.2], 0.05, "rustLit");
    }
  }
  // Four legs: from the drum out to a knee, down to a cutting wheel.
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const at = (r, y) => [r * Math.cos(a), y, r * Math.sin(a)];
    const hip = at(10.5, FLOOR + 12), knee = at(25, FLOOR + 24), foot = at(37, FLOOR + 3);
    kit.rod(hip, knee, 1.3, "rustLit");
    kit.rod(knee, foot, 1.1, "rustLit");
    // Hydraulic rams alongside.
    const off = [-Math.sin(a) * 1.6, 0, Math.cos(a) * 1.6];
    kit.rod(at(12, FLOOR + 9).map((v, i) => v + off[i]), at(23, FLOOR + 21).map((v, i) => v + off[i]), 0.35, "steelLit");
    kit.rod(at(24, FLOOR + 22).map((v, i) => v - off[i]), at(33, FLOOR + 8).map((v, i) => v - off[i]), 0.3, "steelLit");
    kit.cyl(...knee, 2.1, 3.4, "metalLit", { rotX: Math.PI / 2, rotY: -a, seg: 18, solid: false });
    // The wheel, spiked.
    const [fx, fy, fz] = foot;
    kit.cyl(fx, fy, fz, 3.2, 1.4, "rustLit", { rotX: Math.PI / 2, rotY: -a + Math.PI / 2, seg: 24, solid: false });
    for (let t = 0; t < 14; t++) {
      const s = (t / 14) * Math.PI * 2;
      const ox = Math.cos(s) * 3.4, oy = Math.sin(s) * 3.4;
      kit.box(fx + ox * Math.cos(a), fy + oy, fz + ox * Math.sin(a), 0.6, 0.6, 1.0, "steelLit", { rotY: -a, solid: false });
    }
  }
  buildPlatform(group, kit, interactables, last);
  buildSealedTunnel(group, interactables, last);
  // The way down: the hidden store's ladder, the scaffolding, the rope.
  buildScaffold(group, kit, interactables, layout);
  kit.finish();
  const water = buildWater(group, R);
  defineCavernPlace(layout);
  // These win a slot in the light pool over the galleries' fittings when the
  // player is near (index.js, lightpool.js): the machine is the view down here.
  const light = (x, y, z, color, intensity, distance) => { const l = new THREE.PointLight(color, intensity, distance, 2); l.position.set(x, y, z); l.userData.priority = 40; group.add(l); };
  light(0, TOP - 3, 9, 0xffc27a, 160, 40);
  light(12, FLOOR + 20, -10, 0xffb060, 140, 40);
  light(-20, FLOOR + 8, 14, 0x9ab0c4, 90, 45);
  return { group, y: last.y + (CEIL + FLOOR) / 2, half: (CEIL - FLOOR) / 2, range: 120, animate: water };
}

// --- The water ----------------------------------------------------------------
// The cavern's floor is under a hand's depth of still water (the set has the
// machine standing in it): a dark sheet a little over the rock, the lattice
// showing through, catching every lamp. Its ripples drift; returns the step
// that moves them.
export const WATER = { depth: 0.22 };
function rippleTexture() {
  const size = 128, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"), img = ctx.createImageData(size, size);
  const rand = mulberry32(99);
  const waves = Array.from({ length: 7 }, () => ({ kx: Math.round((rand() - 0.5) * 8), ky: Math.round((rand() - 0.5) * 8) || 1, p: rand() * 6.28, a: 0.4 + rand() * 0.6 }));
  const h = (x, y) => waves.reduce((sum, w) => sum + w.a * Math.sin(((x * w.kx + y * w.ky) / size) * Math.PI * 2 + w.p), 0);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const n = [-dx * 0.35, -dy * 0.35, 1], l = Math.hypot(...n);
    const i = (y * size + x) * 4;
    img.data[i] = (n[0] / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (n[1] / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (n[2] / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(28, 28);
  return texture;
}
function buildWater(group, R) {
  const FLOOR = -52;
  const normalMap = rippleTexture();
  const material = new THREE.MeshStandardMaterial({ color: 0x24302e, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.8, normalMap, normalScale: new THREE.Vector2(0.4, 0.4), depthWrite: false });
  // No real reflection (it would mean drawing the cavern twice): at a
  // glancing angle the water takes on the warm murk of the lamps over it,
  // broken up by the ripples, which is most of what reads as "water".
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float glance = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
      outgoingLight += vec3(0.26, 0.21, 0.15) * glance * 0.32;
      #include <opaque_fragment>`);
  };
  const sheet = new THREE.Mesh(new THREE.RingGeometry(11.6, R + 1.5, 96, 2), material);
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.y = FLOOR + WATER.depth;
  sheet.name = "cavern-water";
  sheet.raycast = () => {};
  sheet.renderOrder = 2;
  group.add(sheet);
  let t = 0;
  return (dt) => { t += dt; normalMap.offset.set(t * 0.004, Math.sin(t * 0.05) * 0.01); };
}

// --- The way down: a hole, a ladder, the scaffolding, a rope ------------------
// Hidden and dark, as on the set: at the end of level 148's unlit store
// (config.js SIDE_ROOMS, rooms.js "access") a hole in the floor; a ladder
// down it to the scaffolding the machine was serviced from - a catwalk on
// beams under the cavern's roof, out to the machine's mast - and from a
// platform off the catwalk, a knotted rope down to the water.
export const SCAFFOLD = { y: -10, half: 0.8, inner: 2.4, rope: { u: 19.6, v: -2.15 }, side: { u0: 18.7, u1: 20.5, v0: -2.0 } };
const ROPE = { speed: 1.6, slide: 2.2 };

// Where the store's hole is, in the cavern's frame (its origin under the
// last level): from the wing it is in.
export function accessHole(layout) {
  const last = layout.stations[layout.stations.length - 1];
  const i = WING_OFFSETS.findIndex((_, k) => wingSpec(last, k).kind === "access");
  if (i < 0) return null;
  const spec = wingSpec(last, i), A = (last.wingRotation || 0) + WING_OFFSETS[i];
  const roomStart = WORLD.landingR + WORLD.corridorLen, h = spec.hole(roomStart, roomStart + spec.depth, spec.halfW);
  const world = (lx, lz) => ({ x: lx * Math.cos(A) - lz * Math.sin(A), z: lx * Math.sin(A) + lz * Math.cos(A) });
  const center = world((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2);
  return {
    world, h, center, r: Math.hypot(center.x, center.z), bearing: Math.atan2(center.z, center.x),
    corners: (m = 0) => [world(h.x0 - m, h.z0 - m), world(h.x1 + m, h.z0 - m), world(h.x1 + m, h.z1 + m), world(h.x0 - m, h.z1 + m)],
    // Standing in the store, beside the hole.
    beside: world(h.x0 - 0.65, (h.z0 + h.z1) / 2),
  };
}

function buildScaffold(group, kit, interactables, layout) {
  const FLOOR = -52, CEIL = -0.7, last = layout.stations[layout.stations.length - 1];
  const hole = accessHole(layout);
  if (!hole) return;
  const { y, half, inner, side, rope } = SCAFFOLD, end = hole.r + 1.0;
  // The catwalk's own frame: x out along its bearing, z across.
  const sc = new THREE.Group();
  sc.name = "scaffold";
  sc.rotation.y = -hole.bearing;
  group.add(sc);
  const k = new Kit(sc);
  // Deck, the landing at the ladder's foot, the side platform for the rope.
  k.span(inner, end, y - 0.08, y, -half, half, "metalLit", { solid: false });
  k.span(hole.r - 1.4, end, y - 0.08, y, -1.4, 1.4, "metalLit", { solid: false });
  k.span(side.u0, side.u1, y - 0.08, y, side.v0, -half, "metalLit", { solid: false });
  // Rails along both edges, broken at the side platform.
  for (const v of [-half, half]) {
    for (let u = inner; u < end - 0.2; u += 2) {
      if (v < 0 && u > side.u0 - 0.2 && u < side.u1 + 0.2) continue;
      k.cyl(u, y + 0.5, v, 0.03, 1.0, "paintOrange", { seg: 6, solid: false });
      if (!(v < 0 && u + 2 > side.u0 - 0.2 && u < side.u1 + 0.2)) k.rod([u, y + 1.0, v], [Math.min(u + 2, end), y + 1.0, v], 0.025, "paintOrange");
    }
  }
  k.rod([side.u0, y + 1.0, side.v0], [side.u1, y + 1.0, side.v0], 0.025, "paintOrange");
  for (const u of [side.u0, side.u1]) k.rod([u, y + 1.0, side.v0], [u, y + 1.0, -half], 0.025, "paintOrange");
  // Beams across under the deck every six metres, hangers up to the roof
  // where there is one, braces back to the mast where there is not.
  for (let u = inner + 1; u < end; u += 6) k.span(u - 0.12, u + 0.12, y - 0.42, y - 0.08, -2.6, 2.6, "rustLit", { solid: false });
  for (let u = 17; u < end; u += 4) for (const v of [-half, half]) k.rod([u, CEIL, v], [u, y + 1.0, v], 0.03, "steelLit");
  for (const u of [4, 8, 12, 15]) k.rod([1.1, y - 4, 0], [u, y - 0.42, 0], 0.09, "rustLit");
  k.span(0.9, inner + 0.2, y - 0.4, y - 0.08, -0.5, 0.5, "rustLit", { solid: false });
  for (let u = inner + 3; u < end; u += 7) k.box(u, y + 1.15, half, 0.22, 0.2, 0.22, "glowAmber", { solid: false });
  // The rope's arm: a post at the platform's corner, reaching out over the
  // edge to where the rope hangs (clear of whoever stands at the rope).
  k.rod([side.u1 - 0.05, y, side.v0], [side.u1 - 0.05, y + 2.3, side.v0], 0.05, "paintOrange");
  k.rod([side.u1 - 0.05, y + 2.25, side.v0], [rope.u, y + 2.25, rope.v], 0.05, "paintOrange");
  k.finish();
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 0.95 });
  const r = layout.ladders.corda.rungs;
  kit.add(new THREE.CylinderGeometry(0.025, 0.025, y + 2.2 - FLOOR, 6), ropeMat, { x: r.x, y: (y + 2.2 + FLOOR) / 2, z: r.z, solid: false });
  for (let h = FLOOR + 0.6; h < y + 2; h += 0.5) kit.add(new THREE.SphereGeometry(0.045, 6, 4), ropeMat, { x: r.x, y: h, z: r.z, solid: false });
  kit.torus(r.x * 1.02, FLOOR + WATER.depth + 0.03, r.z * 1.02, 0.35, 0.04, "paleWood", { rotX: Math.PI / 2, seg: 18 });
  // The ladder down the hole: stiles and rungs from the catwalk up to a
  // metre over the store's floor, to take hold of.
  const l = layout.ladders.alcapao, n = [-Math.sin(l.bearing), Math.cos(l.bearing)];
  for (const w of [-0.24, 0.24]) kit.cyl(l.rungs.x + n[0] * w, (y + 1.0) / 2, l.rungs.z + n[1] * w, 0.03, 1.0 - y, "steelLit", { seg: 6, solid: false });
  for (let h = y + 0.3; h < 1.0; h += 0.3) kit.rod([l.rungs.x - n[0] * 0.24, h, l.rungs.z - n[1] * 0.24], [l.rungs.x + n[0] * 0.24, h, l.rungs.z + n[1] * 0.24], 0.018, "steelLit");
  // What can be taken hold of: each end of the ladder and of the rope.
  const target = (x, ty, z, w, h, id, end, prompt) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ visible: false }));
    t.position.set(x, ty, z);
    group.add(t);
    interactables.push({ mesh: t, station: last, ladder: id, end, prompt: () => prompt });
  };
  target(hole.center.x, 0.5, hole.center.z, 1.3, 1.2, "alcapao", "top", "[E] descer pelo buraco · S desce, W sobe");
  target(l.rungs.x, y + 1.3, l.rungs.z, 1.0, 2.6, "alcapao", "bottom", "[E] subir a escada · W sobe, S desce");
  const c = layout.ladders.corda;
  // Narrow: whoever stands at the rope is close to it, and a target the
  // eye is inside of cannot be pointed at.
  target(r.x, y + 1.2, r.z, 0.4, 2.4, "corda", "top", "[E] descer pela corda · S desce, W sobe");
  target(r.x, FLOOR + 1.3, r.z, 0.5, 2.6, "corda", "bottom", "[E] subir pela corda · W sobe, S desce");
  const light = (u, v, ly, intensity) => { const p = new THREE.PointLight(0xffc27a, intensity, 18, 2); p.position.set(u * Math.cos(hole.bearing) - v * Math.sin(hole.bearing), ly, u * Math.sin(hole.bearing) + v * Math.cos(hole.bearing)); p.userData.priority = 40; group.add(p); };
  light(hole.r - 2, 0, y + 2.4, 40);
  light(rope.u, rope.v, y + 2.6, 40);
}

// The cavern's floor, for the collision (collision.js "places"). Pure: the
// world builds the silo nearest the player first (index.js), and a save made
// down here has to validate - and be walked on - before the cavern's
// geometry exists.
export function defineCavernPlace(layout) {
  if (layout.places?.vao) return layout.places.vao;
  const last = layout.stations[layout.stations.length - 1];
  const R = 56, FLOOR = -52;
  const feet = Array.from({ length: 4 }, (_, k) => { const a = Math.PI / 4 + (k * Math.PI) / 2; return [37 * Math.cos(a), 37 * Math.sin(a)]; });
  const risers = RISERS.angles.map((a) => [RISERS.r * Math.cos(a), RISERS.r * Math.sin(a)]);
  layout.places = { ...(layout.places || {}), vao: {
    y: last.y + FLOOR, station: last, name: "O VÃO DO ESCAVADOR", sub: "A máquina que cavou o silo", number: "ABAIXO DO NÍVEL 148",
    walkable(x, z, pr) {
      const r = Math.hypot(x, z);
      if (r < 13.2 + pr || r > R - 2.5 - pr) return false;
      if (feet.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 4.2 + pr)) return false;
      return !risers.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 0.8 + pr);
    },
  },
  // The catwalk under the roof, down the hidden store's ladder (SCAFFOLD).
  andaime: (() => {
    const hole = accessHole(layout), { half, inner, side, y } = SCAFFOLD;
    const b = hole ? hole.bearing : 0, end = hole ? hole.r + 1.0 : 0;
    return {
      y: last.y + y, station: last, name: "ANDAIME DA PERFURATRIZ", sub: "Vigas sob o teto da caverna", number: "ABAIXO DO NÍVEL 148",
      walkable(x, z, pr) {
        if (!hole) return false;
        const u = x * Math.cos(b) + z * Math.sin(b), v = -x * Math.sin(b) + z * Math.cos(b);
        if (u > inner + pr && u < end - pr && Math.abs(v) < half - pr) return true;
        if (u > hole.r - 1.4 + pr && u < end - pr && Math.abs(v) < 1.4 - pr) return true;
        return u > side.u0 + pr && u < side.u1 - pr && v > side.v0 + pr && v < -half + pr;
      },
    };
  })(),
  // The maintenance deck on the machine's side, up the ladder (PLATFORM).
  plataforma: {
    y: last.y + FLOOR + PLATFORM.height, station: last, name: "PLATAFORMA DE MANUTENÇÃO", sub: "A perfuratriz, de perto", number: "ABAIXO DO NÍVEL 148",
    walkable(x, z, pr) {
      const r = Math.hypot(x, z), a = Math.atan2(z, x);
      const margin = pr / r;
      return r > PLATFORM.inner + pr && r < PLATFORM.outer - pr && a > PLATFORM.from + margin && a < PLATFORM.to - margin;
    },
  } };
  // The ladder between the two (player.js climbs it): where it stands and
  // where each end leaves the player.
  const L = PLATFORM.ladder;
  const at = (r, a) => ({ x: r * Math.cos(a), z: r * Math.sin(a) });
  layout.ladders = { ...(layout.ladders || {}), torre: {
    id: "torre", bearing: L.bearing, rungs: at(L.r, L.bearing),
    bottom: { ...at(L.r + 0.75, L.bearing), y: last.y + FLOOR, level: "vao" },
    top: { ...at(PLATFORM.outer - 0.8, L.bearing), y: last.y + FLOOR + PLATFORM.height, level: "plataforma" },
    // Facing the rungs: towards the machine.
    yaw: Math.PI / 2 - L.bearing,
  } };
  // The ladder down the hidden store's hole, and the rope from the
  // scaffolding to the water (SCAFFOLD).
  const hole = accessHole(layout);
  if (hole) {
    const { y, rope, side } = SCAFFOLD, b = hole.bearing;
    const onCatwalk = (u, v) => ({ x: u * Math.cos(b) - v * Math.sin(b), z: u * Math.sin(b) + v * Math.cos(b) });
    layout.ladders.alcapao = {
      id: "alcapao", bearing: b, rungs: at(hole.r - 0.35, b),
      bottom: { ...onCatwalk(hole.r - 1.1, 0), y: last.y + y, level: "andaime" },
      top: { ...hole.beside, y: last.y, level: last.index },
      yaw: Math.PI / 2 - b,
    };
    const ropeAt = onCatwalk(rope.u, rope.v), rb = Math.atan2(ropeAt.z, ropeAt.x), rr = Math.hypot(ropeAt.x, ropeAt.z);
    layout.ladders.corda = {
      id: "corda", bearing: rb, rungs: ropeAt, speed: ROPE.speed, slide: ROPE.slide,
      bottom: { ...at(rr + 0.8, rb), y: last.y + FLOOR, level: "vao" },
      top: { ...onCatwalk(rope.u, side.v0 + 0.5), y: last.y + y, level: "andaime" },
      yaw: Math.PI / 2 - rb,
    };
  }
  return layout.places.vao;
}

// --- The maintenance deck and its ladder ---------------------------------------
// An arc of deck on the machine's base, between two of its legs, eight
// metres up; a ladder up to it from the cavern floor.
export const PLATFORM = { height: 8, inner: 12.4, outer: 15.6, from: 0.97, to: 2.18, ladder: { bearing: 1.15, r: 16.15 } };

function buildPlatform(group, kit, interactables, last) {
  const FLOOR = -52, y = FLOOR + PLATFORM.height, { inner, outer, from, to } = PLATFORM;
  const deck = new THREE.MeshStandardMaterial({ color: 0x4a4640, emissive: 0x1a1714, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide });
  addThickSlab(group, { innerR: inner, outerR: outer, thetaStart: from, thetaEnd: to, y, thickness: 0.25, topMat: deck, edgeMat: deck, segments: 24, capOuter: true });
  // Rails on both edges, broken at the ladder's head; brackets under it.
  const L = PLATFORM.ladder;
  for (const [r, gap] of [[outer - 0.05, true], [inner + 0.05, false]]) {
    for (let a = from; a <= to + 1e-6; a += (to - from) / 12) {
      if (gap && Math.abs(a - L.bearing) < 0.04) continue;
      kit.cyl(r * Math.cos(a), y + 0.55, r * Math.sin(a), 0.03, 1.1, "paintOrange", { seg: 6, solid: false });
    }
    const steps = 24;
    for (let k = 0; k < steps; k++) {
      const a0 = from + ((to - from) * k) / steps, a1 = from + ((to - from) * (k + 1)) / steps;
      if (gap && Math.abs((a0 + a1) / 2 - L.bearing) < 0.045) continue;
      kit.rod([r * Math.cos(a0), y + 1.08, r * Math.sin(a0)], [r * Math.cos(a1), y + 1.08, r * Math.sin(a1)], 0.03, "paintOrange");
    }
  }
  for (let a = from + 0.08; a < to; a += 0.2) kit.rod([12.2 * Math.cos(a), FLOOR + 6.4, 12.2 * Math.sin(a)], [outer * Math.cos(a), y - 0.25, outer * Math.sin(a)], 0.07, "rustLit");
  for (let a = from + 0.15; a < to; a += 0.45) kit.box(outer * Math.cos(a), y + 1.2, outer * Math.sin(a), 0.3, 0.2, 0.3, "glowAmber", { solid: false });
  // The ladder: two stiles and a rung every 30cm, from the floor to the rail.
  const n = [-Math.sin(L.bearing), Math.cos(L.bearing)];
  const lx = L.r * Math.cos(L.bearing), lz = L.r * Math.sin(L.bearing);
  for (const side of [-0.26, 0.26]) kit.cyl(lx + n[0] * side, FLOOR + (PLATFORM.height + 1.1) / 2, lz + n[1] * side, 0.03, PLATFORM.height + 1.1, "steelLit", { seg: 6, solid: false });
  for (let h = 0.3; h < PLATFORM.height + 1.0; h += 0.3) kit.rod([lx - n[0] * 0.26, FLOOR + h, lz - n[1] * 0.26], [lx + n[0] * 0.26, FLOOR + h, lz + n[1] * 0.26], 0.018, "steelLit");
  // Hoops of a safety cage over the upper part.
  for (let h = 2.4; h < PLATFORM.height + 1; h += 1.2) kit.torus(lx + Math.cos(L.bearing) * 0.35, FLOOR + h, lz + Math.sin(L.bearing) * 0.35, 0.42, 0.015, "steelLit", { rotX: Math.PI / 2, seg: 16 });
  const plate = new THREE.Group();
  plate.position.set((outer + 0.9) * Math.cos(L.bearing + 0.06), FLOOR, (outer + 0.9) * Math.sin(L.bearing + 0.06));
  // Facing out, at whoever walks up to the ladder.
  plate.rotation.y = Math.PI / 2 - L.bearing;
  group.add(plate);
  for (const dx of [-0.55, 0.55]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 0.06), kitMaterial("darkMetal")); post.position.set(dx, 1.05, -0.04); plate.add(post); }
  // A board behind the plate, between the posts: a sign stands on something.
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.56, 0.04), kitMaterial("darkMetal"));
  board.position.set(0, 1.9, -0.045);
  plate.add(board);
  mountPlate(plate, letteringMaterial(makePlaqueTexture(["PLATAFORMA DE MANUTENÇÃO", "SUBIDA PELA ESCADA ↑"], { fg: 0xffd27a, bg: 0x14100c })), { w: 1.3, h: 0.42, x: 0, y: 1.9, z: 0, depth: 0.04 });
  for (const end of ["bottom", "top"]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.0, end === "bottom" ? 2.6 : 1.6, 1.0), new THREE.MeshBasicMaterial({ visible: false }));
    const r = end === "bottom" ? L.r + 0.2 : outer - 0.35;
    t.position.set(r * Math.cos(L.bearing), end === "bottom" ? FLOOR + 1.3 : y + 0.8, r * Math.sin(L.bearing));
    group.add(t);
    interactables.push({ mesh: t, station: last, ladder: "torre", end, prompt: () => (end === "bottom" ? "[E] subir a escada · W/S" : "[E] descer a escada · W/S") });
  }
  const light = new THREE.PointLight(0xffc27a, 60, 18, 2);
  light.position.set(14 * Math.cos(1.55), y + 2.5, 14 * Math.sin(1.55));
  light.userData.priority = 40;
  group.add(light);
}

// --- The sealed tunnel ----------------------------------------------------------
// In the cavern's east wall, where the Limiar's cable goes into the rock: the
// mouth of a tunnel that, the story goes, joins the silos to each other -
// and is shut. A great steel door in a concrete portal, a wheel in its
// middle that gives a few centimetres and no more. The mystery's third
// chapter ends here (mystery.js): the door stays closed, but someone answers
// from the other side.
export const TUNNEL = { bearing: -2.5 * Math.PI / 180, r: 53.2, half: 2.3, height: 4.2 };

function buildSealedTunnel(group, interactables, last) {
  const FLOOR = -52, { r, half, height } = TUNNEL;
  const t = new THREE.Group();
  t.name = "sealed-tunnel";
  t.rotation.y = -TUNNEL.bearing;
  group.add(t);
  const kit = new Kit(t);
  // The portal, standing out of the rock, and a lintel band.
  kit.span(r - 0.4, r + 2.4, FLOOR, FLOOR + height + 1.6, -half - 2.4, -half, "darkConcrete", { solid: false });
  kit.span(r - 0.4, r + 2.4, FLOOR, FLOOR + height + 1.6, half, half + 2.4, "darkConcrete", { solid: false });
  kit.span(r - 0.4, r + 2.4, FLOOR + height, FLOOR + height + 2.8, -half - 2.4, half + 2.4, "darkConcrete", { solid: false });
  kit.span(r - 0.45, r - 0.35, FLOOR + height + 0.1, FLOOR + height + 0.4, -half, half, "paintOrange", { solid: false });
  for (let k = -3; k <= 3; k++) kit.span(r - 0.42, r - 0.38, FLOOR + height + 0.1, FLOOR + height + 0.4, k * 0.65 - 0.12, k * 0.65 + 0.12, "darkMetal", { solid: false });
  // A caged lamp over the door, the cable going into the rock above it.
  kit.box(r - 0.55, FLOOR + height + 0.75, 0, 0.25, 0.3, 0.5, "glowAmber", { solid: false });
  kit.cyl(r - 0.2, FLOOR + height + 1.1, -half + 0.4, 0.07, 1.2, "rubber", { rotZ: Math.PI / 2, seg: 8, solid: false });
  kit.finish();
  // The door: a slab of steel with straps and rivets, the wheel in the middle.
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d4a44, emissive: 0x1a1714, roughness: 0.55, metalness: 0.55 });
  const door = new THREE.Group();
  door.name = "tunnel-door";
  door.position.set(r - 0.3, FLOOR, 0);
  t.add(door);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.3, height, half * 2), leafMat);
  leaf.position.y = height / 2;
  door.add(leaf);
  for (const dy of [0.6, height / 2, height - 0.6]) { const strap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, half * 2 - 0.2), kitMaterial("rustLit")); strap.position.y = dy; door.add(strap); }
  for (let k = 0; k < 10; k++) for (const dy of [0.6, height - 0.6]) { const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), kitMaterial("steel")); rivet.position.set(-0.17, dy, -half + 0.3 + k * ((half * 2 - 0.6) / 9)); door.add(rivet); }
  const wheel = new THREE.Group();
  wheel.name = "tunnel-wheel";
  wheel.position.set(-0.24, 1.45, 0);
  wheel.rotation.y = Math.PI / 2;
  door.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 28), kitMaterial("paintRed")));
  for (let k = 0; k < 3; k++) { const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.05), kitMaterial("paintRed")); spoke.rotation.z = (k * Math.PI) / 3; wheel.add(spoke); }
  const target = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.8, half * 2), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.set(r - 0.9, FLOOR + 1.4, 0);
  t.add(target);
  interactables.push({ mesh: target, station: last, unlock: "hatch", wheel, prompt: () => "[E] girar o volante da porta" });
  const sign = new THREE.Group();
  sign.position.set(r - 0.45, FLOOR, half + 1.2);
  sign.rotation.y = -Math.PI / 2;
  t.add(sign);
  mountPlate(sign, letteringMaterial(makePlaqueTexture(["TÚNEL · LINHA 18-C", "SELADO · ART. 9 DO PACTO"], { fg: 0xffd27a, bg: 0x1a0c08 })), { w: 1.3, h: 0.46, x: 0, y: 1.8, z: 0, depth: 0.04 });
  const lamp = new THREE.PointLight(0xffb060, 34, 14, 2);
  lamp.position.set(r - 2.6, FLOOR + 3.4, 0);
  lamp.userData.priority = 40;
  t.add(lamp);
}

// Where the cavern is, for the world check (tools/world-check.cjs).
export const CAVERN = { floor: -52, ceiling: -0.7, radius: 56, risers: RISERS.angles.length };
