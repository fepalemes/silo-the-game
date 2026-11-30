import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { WORLD, RISERS } from "../config.js";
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
  const ceiling = new THREE.RingGeometry(WORLD.ringInnerR - 0.1, R + 1.5, 72, 2);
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
  // --- The lift: a door on level 148's gallery wall, and a cage at the
  // bottom of its shaft, on the cavern floor under the ring.
  const panel = claimPanel(last, last.theta + 1.1, 1.2);
  const bearing = panel ? panel.theta : last.theta + 1.1;
  const cageR = 22.0;
  const cx = cageR * Math.cos(bearing), cz = cageR * Math.sin(bearing);
  for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) kit.cyl(cx + dx, FLOOR + 2, cz + dz, 0.07, 4, "steelLit", { seg: 6, solid: false });
  kit.box(cx, FLOOR + 4.05, cz, 2.6, 0.15, 2.6, "rustLit", { solid: false });
  kit.box(cx, FLOOR + 0.05, cz, 2.6, 0.1, 2.6, "metalLit", { solid: false });
  for (const dx of [-1.25, 1.25]) for (let y = 0.5; y < 4; y += 0.45) kit.box(cx + dx, FLOOR + y, cz, 0.03, 0.03, 2.5, "metalLit", { solid: false });
  kit.rod([cx, FLOOR + 4.1, cz], [cx, CEIL, cz], 0.05, "steelLit");
  kit.box(cx, FLOOR + 3.3, cz, 0.5, 0.2, 0.5, "glowAmber", { solid: false });
  kit.finish();
  const cageTarget = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.4, 3.0), new THREE.MeshBasicMaterial({ visible: false }));
  cageTarget.position.set(cx, FLOOR + 1.6, cz);
  group.add(cageTarget);
  const down = { x: 19 * Math.cos(bearing), z: 19 * Math.sin(bearing) };
  interactables.push({ mesh: cageTarget, lift: "up", prompt: () => "[E] subir ao nível 148", to: { x: 20.6 * Math.cos(bearing), z: 20.6 * Math.sin(bearing), y: last.y, theta: last.theta, level: last.index, yaw: Math.PI / 2 - bearing } });
  if (panel) {
    // The door on the gallery, with its sign.
    const at = onPanel(panel, 0, 0.06);
    const door = new THREE.Group();
    door.position.set(at.x, 0, at.z);
    door.rotation.y = at.rotY;
    group.add(door);
    const steel = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.5, metalness: 0.5 });
    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.5, 0.12), steel);
    gate.position.y = 1.25;
    door.add(gate);
    for (let k = -3; k <= 3; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.3, 0.04), kitMaterial("glowAmber")); bar.position.set(k * 0.24, 1.2, 0.08); door.add(bar); }
    mountPlate(door, letteringMaterial(makePlaqueTexture(["ELEVADOR DE CARGA", "VÃO DO ESCAVADOR ↓"], { fg: 0xffd27a, bg: 0x14100c })), { w: 1.6, h: 0.5, x: 0, y: 2.85, z: 0.02, depth: 0.04 });
    const target = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.6, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 1.3;
    door.add(target);
    // The door is drawn at the level's own height: the group sits at it.
    interactables.push({ mesh: target, lift: "down", prompt: () => "[E] descer ao Vão do Escavador", to: { x: down.x, z: down.z, y: last.y + FLOOR, theta: last.theta, level: "vao", yaw: Math.PI / 2 - bearing } });
  }
  // The cavern's floor, for the collision (collision.js "places").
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
  } };
  // These win a slot in the light pool over the galleries' fittings when the
  // player is near (index.js, lightpool.js): the machine is the view down here.
  const light = (x, y, z, color, intensity, distance) => { const l = new THREE.PointLight(color, intensity, distance, 2); l.position.set(x, y, z); l.userData.priority = 40; group.add(l); };
  light(0, TOP - 3, 9, 0xffc27a, 160, 40);
  light(12, FLOOR + 20, -10, 0xffb060, 140, 40);
  light(-20, FLOOR + 8, 14, 0x9ab0c4, 90, 45);
  return { group, y: last.y + (CEIL + FLOOR) / 2, half: (CEIL - FLOOR) / 2, range: 120 };
}

// Where the cavern is, for the world check (tools/world-check.cjs).
export const CAVERN = { floor: -52, ceiling: -0.7, radius: 56, risers: RISERS.angles.length };
