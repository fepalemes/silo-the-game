import * as THREE from "three";
import { WORLD } from "../config.js";
import { mulberry32 } from "../textures.js";
import { buildBandGeometry } from "./primitives.js";
import { tint } from "./materials.js";
import { Kit, controlDesk, gauge, kitMaterial, personAt } from "./kit.js";

// The generator hall of level 144, after the fan-made model of the set
// (references/silo-series-generator-room-3d-model-*): a round hall as tall as
// two and a half levels, the generator itself a great rusted drum hanging
// over an octagonal plinth of consoles and a wheel hatch, catwalks with
// orange rails reaching out to raised pump platforms, a walkway round the
// wall head and a gantry of beams crossing to a hub overhead.
//
// The hall is a round wing (config.js: roomShape "round"), so it builds its
// own shell: floor, wall with the corridor's opening, ceiling. Collision
// keeps the body on the floor circle; what stands on it registers itself.

const H = WORLD.roomHeight;

export function buildGeneratorHall(group, station, x0, x1, R, spec = {}) {
  const RH = spec.height || 18;
  const kit = new Kit(group);
  const rand = mulberry32(144);
  const cx = x0 + R;
  const pos = (r, a) => [cx + r * Math.cos(a), r * Math.sin(a)];

  // --- Shell ---------------------------------------------------------------
  const wallMat = new THREE.MeshStandardMaterial({ color: tint(0x9a958c), roughness: 0.9, metalness: 0.03, side: THREE.DoubleSide });
  const floor = new THREE.CircleGeometry(R + 0.3, 64);
  floor.rotateX(-Math.PI / 2);
  kit.add(floor, kitMaterial("darkConcrete"), { x: cx, y: 0.003, solid: false });
  const ceil = new THREE.CircleGeometry(R + 0.3, 64);
  ceil.rotateX(Math.PI / 2);
  kit.add(ceil, kitMaterial("concrete"), { x: cx, y: RH, solid: false });
  // The opening is the corridor's height only; the wall runs whole above it.
  const gap = Math.asin(2.3 / R);
  // The two overlap: their edges do not share vertices, and butted they left
  // a hairline all the way round at 3.4m.
  for (const [from, to, top, bottom] of [[Math.PI + gap, 3 * Math.PI - gap, H + 0.15, 0], [0, Math.PI * 2, RH, H - 0.15]]) {
    const band = new THREE.Mesh(buildBandGeometry(R, from, to, top, bottom, 72, false), wallMat);
    band.position.x = cx;
    group.add(band);
  }
  // Closing the corridor's mouth to the round wall.
  for (const s of [-1, 1]) kit.span(x0 - 0.1, x0 + 0.5, 0, H, s * 1.9, s * 2.45, "concrete", { solid: false });
  // And a head over the opening, where the corridor's ceiling meets the curve.
  kit.span(x0 - 0.15, x0 + 0.6, H - 0.06, H + 0.6, -2.45, 2.45, "concrete", { solid: false });
  // The wall's panel joints and its pipes.
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < gap + 0.05) continue;
    const [px, pz] = pos(R - 0.08, a);
    kit.box(px, RH / 2, pz, 0.12, RH, 0.06, "darkConcrete", { rotY: -a, solid: false });
    if (k % 2) {
      const [qx, qz] = pos(R - 0.3, a + 0.06);
      kit.cyl(qx, RH / 2, qz, 0.11, RH, "rust", { seg: 8, solid: false });
    }
  }
  for (const y of [H + 0.2, 8.5, 13]) kit.torus(cx, y, 0, R - 0.06, 0.05, "darkConcrete", { rotX: Math.PI / 2, seg: 72 });
  // Strip lights round the wall head.
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + 0.1;
    const [lx, lz] = pos(R - 0.25, a);
    kit.box(lx, RH - 2.2, lz, 0.08, 0.14, 2.0, "glowWhite", { rotY: -a, solid: false });
  }

  // --- The walkway round the wall head, and the gantry -----------------------
  const WY = 12.5;
  const deck = new THREE.RingGeometry(R - 2.2, R, 72, 1);
  deck.rotateX(-Math.PI / 2);
  kit.add(deck, kitMaterial("darkMetal"), { x: cx, y: WY, solid: false });
  kit.torus(cx, WY + 1.05, 0, R - 2.2, 0.04, "paintOrange", { rotX: Math.PI / 2, seg: 72 });
  kit.torus(cx, WY + 0.55, 0, R - 2.2, 0.025, "paintOrange", { rotX: Math.PI / 2, seg: 72 });
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    const [px, pz] = pos(R - 2.2, a);
    kit.cyl(px, WY + 0.52, pz, 0.025, 1.05, "paintOrange", { seg: 5, solid: false });
    if (k % 3 === 0) { const [bx, bz] = pos(R - 1.1, a); kit.box(bx, WY - 0.35, bz, 2.2, 0.5, 0.12, "darkMetal", { rotY: -a, solid: false }); }
  }
  // Six beams from the wall head to the hub over the generator.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const [bx, bz] = pos(R / 2, a);
    kit.box(bx, RH - 0.7, bz, R, 0.7, 0.45, "rust", { rotY: -a, solid: false });
    const [hx, hz] = pos(R * 0.62, a);
    kit.rod([hx, RH - 1.05, hz], [hx, RH - 3.6, hz], 0.012, "darkMetal");
    kit.torus(hx, RH - 3.7, hz, 0.12, 0.03, "steel", { arc: Math.PI * 1.4, seg: 10 });
  }
  kit.cyl(cx, RH - 0.8, 0, 1.4, 1.2, "rust", { seg: 20, solid: false });

  // --- The generator -----------------------------------------------------------
  // The plinth: octagonal, consoles and the wheel hatch on its faces.
  kit.cyl(cx, 0.3, 0, 6.6, 0.6, "concrete", { seg: 8 });
  kit.cyl(cx, 0.62, 0, 6.3, 0.04, "darkConcrete", { seg: 8, solid: false });
  kit.cyl(cx, 2.4, 0, 3.4, 3.6, "paintCream", { seg: 8, solid: false });
  kit.cyl(cx, 4.4, 0, 3.9, 0.5, "darkMetal", { seg: 8, solid: false });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const [fx, fz] = pos(3.2, a);
    if (k === 4) {
      // The hatch, facing the way in.
      kit.cyl(fx - 0.05, 2.2, fz, 1.0, 0.1, "rust", { rotZ: Math.PI / 2, rotY: -a + Math.PI, seg: 20, solid: false });
      kit.torus(fx - 0.12, 2.2, fz, 0.5, 0.05, "paintRed", { rotY: Math.PI / 2 - a + Math.PI, seg: 16 });
      continue;
    }
    if (k % 2) kit.box(fx, 1.75, fz, 0.5, 1.7, 1.1, "paintCream", { rotY: -a, solid: false });
    for (let r = 0; r < 5; r++) kit.box(fx + Math.cos(a) * 0.27, 1.5 + r * 0.22, fz + Math.sin(a) * 0.27, 0.02, 0.06, 0.12, rand() < 0.4 ? "glowRed" : rand() < 0.5 ? "glowAmber" : "glowGreen", { rotY: -a, solid: false });
    kit.box(fx + Math.cos(a + 0.4) * 0.3, 2.6, fz + Math.sin(a + 0.4) * 0.3, 0.06, 1.2, 0.08, "glowAmber", { rotY: -a, solid: false });
  }
  // The drum, hanging: a tapering foot, banded body, clamps, slot windows.
  const D = 4.2, base = 5.2, top = 15.4;
  kit.cyl(cx, base - 0.6, 0, D * 0.55, 1.2, "darkMetal", { r2: 1.6, seg: 24, solid: false });
  kit.cyl(cx, (base + top) / 2, 0, D, top - base, "paintTeal", { seg: 32, solid: false });
  for (const y of [base + 0.4, base + 3.4, base + 6.6, top - 1.2]) kit.cyl(cx, y, 0, D + 0.12, 0.5, "rust", { seg: 32, solid: false });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const [sx, sz] = pos(D + 0.04, a);
    kit.box(sx, (base + top) / 2, sz, 0.1, top - base - 1, 0.08, "rust", { rotY: -a, solid: false });
    for (const y of [base + 0.4, top - 1.2]) {
      const [wx, wz] = pos(D + 0.13, a + 0.1);
      kit.box(wx, y, wz, 0.02, 0.28, 0.12, "glassDark", { rotY: -a, solid: false });
    }
    const [cx2, cz2] = pos(D + 0.2, a + 0.2);
    kit.box(cx2, base + 0.9, cz2, 0.2, 0.7, 0.25, "steel", { rotY: -a, solid: false });
  }
  kit.cyl(cx, top + 0.6, 0, D * 0.8, 1.2, "rust", { r2: D, seg: 24, solid: false });
  kit.cyl(cx, (top + RH) / 2, 0, 0.9, RH - top, "darkMetal", { seg: 12, solid: false });

  // --- The platform round the plinth, catwalks out to the pump platforms -----
  const PY = 0.6;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, b = a + Math.PI / 4;
    const p = pos(6.5, a), q = pos(6.5, b);
    if (Math.abs(Math.cos((a + b) / 2) + 1) < 0.1) continue; // open towards the way in
    kit.rod([p[0], PY + 1.05, p[1]], [q[0], PY + 1.05, q[1]], 0.035, "paintOrange");
    kit.rod([p[0], PY + 0.55, p[1]], [q[0], PY + 0.55, q[1]], 0.025, "paintOrange");
    kit.rod([p[0], PY, p[1]], [p[0], PY + 1.05, p[1]], 0.035, "paintOrange");
  }
  for (let k = 0; k < 4; k++) kit.span(cx - 6.6 - (k + 1) * 0.3, cx - 6.6 - k * 0.3, 0, PY - k * 0.15, -0.8, 0.8, "darkMetal");
  // Four raised platforms of pump sets, each joined by a gangway.
  for (const a of [0.85, -0.85, 2.3, -2.3]) {
    const [px, pz] = pos(9.8, a);
    kit.box(px, 0.8, pz, 3.8, 1.6, 4.4, "concrete", { rotY: -a });
    for (const side of [-1, 1]) {
      const [mx, mz] = [px + Math.cos(a + Math.PI / 2) * side * 1.1, pz + Math.sin(a + Math.PI / 2) * side * 1.1];
      kit.cyl(mx, 2.15, mz, 0.55, 1.6, "paintTeal", { rotZ: Math.PI / 2, rotY: -a, seg: 16, solid: false });
      kit.rod([mx, 2.7, mz], [mx, 3.7, mz], 0.14, "steel");
      kit.torus(mx - Math.cos(a) * 0.4, 3.7, mz - Math.sin(a) * 0.4, 0.4, 0.14, "steel", { arc: Math.PI / 2, rotY: -a + Math.PI / 2, seg: 8 });
      gauge(kit, mx - Math.cos(a) * 0.9, 2.1, mz - Math.sin(a) * 0.9, { r: 0.12 });
    }
    // Gangway from the platform to the plinth's deck, at deck height.
    const [gx, gz] = pos(7.3, a);
    kit.box(gx, 1.5, gz, 1.9, 0.08, 1.1, "darkMetal", { rotY: -a, solid: false });
    for (const side of [-1, 1]) {
      const [rx, rz] = [gx + Math.cos(a + Math.PI / 2) * side * 0.55, gz + Math.sin(a + Math.PI / 2) * side * 0.55];
      kit.box(rx, 2.0, rz, 1.9, 0.04, 0.04, "paintOrange", { rotY: -a, solid: false });
    }
  }
  // Operators' desks on the deck, facing the drum.
  for (const a of [Math.PI - 0.5, Math.PI + 0.5]) {
    const [dx, dz] = pos(4.9, a);
    controlDesk(kit, dx, dz, { w: 1.8, rand, rotY: -a + Math.PI });
  }
  kit.sign(["O GERADOR", "NÍVEL 144 · NÃO PARE"], { x: cx + R - 0.1, y: 4.2, z: 0, w: 2.2, h: 0.8, fg: 0xffcf9e, bg: 0x1a0f0a });

  // People at work.
  personAt(group, cx - 5.7, -1.6, Math.PI / 2, "work", { wear: "mechanical", dy: PY });
  personAt(group, cx - 5.7, 1.7, Math.PI / 2, "work", { wear: "mechanical", dy: PY });
  {
    const [px, pz] = pos(9.8, 0.85);
    personAt(group, px - 1.2, pz, Math.PI / 2, "work", { wear: "mechanical", dy: 1.6 });
  }
  personAt(group, cx - 8.5, 3.5, Math.PI / 2, "watch", { wear: "mechanical" });

  kit.finish();
  const light = (x, y, z, color, intensity, distance) => { const l = new THREE.PointLight(color, intensity, distance, 2); l.position.set(x, y, z); group.add(l); };
  light(cx - 6, 5, 0, 0xffb878, 70, 22);
  light(cx + 4, 9, 4, station.light, 60, 22);
  light(cx, RH - 3, 0, 0xfff0dc, 80, 24);
  light(cx - 3, 2.5, -5, 0xff8844, 30, 12);
}
