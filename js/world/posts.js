// Things on the galleries the player uses: the shop counters (life.js
// SHOPS) and, on 144, the two panels a breakdown is fixed at - the power
// panel with its lever and the exhaust fans' panel with its wheel. Each
// stands against a bare panel of the ring wall (signs.js claimPanel), the
// same way the porters' boards do.
import * as THREE from "three";
import { WORLD } from "../config.js";
import { SHOPS } from "../life.js";
import { makePlaqueTexture } from "../textures.js";
import { claimPanel, letteringMaterial, mountPlate, onPanel } from "./signs.js";
import { kitMaterial } from "./kit.js";

const steel = () => kitMaterial("darkMetal");
function mesh(group, geometry, material, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  group.add(m);
  return m;
}
function target(group, w, h, d, y) {
  const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  t.position.set(0, y, d / 2);
  group.add(t);
  return t;
}
// A group standing on `panel`, its +z facing into the gallery.
function standOn(scene, station, panel) {
  const at = onPanel(panel, 0, 0.03);
  const group = new THREE.Group();
  group.position.set(at.x, station.y, at.z);
  group.rotation.y = at.rotY;
  scene.add(group);
  return group;
}
// The footprint, for the collision: `depth` out from the wall, `half` along it.
function block(station, panel, depth, half) {
  station.obstacles.push({ x: WORLD.landingR - depth / 2, z: 0, hw: depth / 2 + 0.02, hd: half, angle: panel.theta });
}

// A counter with its awning and a little stock: the shops, and the market's
// stalls along the gallery of 68.
function counter(scene, station, panel, awningMat = "fabricMustard") {
  const g = standOn(scene, station, panel);
  mesh(g, new THREE.BoxGeometry(1.7, 0.98, 0.6), kitMaterial("paintGreen"), 0, 0.49, 0.32);
  mesh(g, new THREE.BoxGeometry(1.8, 0.05, 0.7), kitMaterial("darkWood"), 0, 1.0, 0.33);
  for (let k = 0; k < 5; k++) mesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), kitMaterial(k % 2 ? "brass" : "paintRed"), -0.6 + k * 0.18, 1.1, 0.22);
  mesh(g, new THREE.BoxGeometry(0.34, 0.2, 0.26), kitMaterial("cardboard"), 0.55, 1.13, 0.3);
  const awning = mesh(g, new THREE.BoxGeometry(1.9, 0.04, 0.8), kitMaterial(awningMat), 0, 2.32, 0.4);
  awning.rotation.x = 0.22;
  for (const x of [-0.85, 0.85]) mesh(g, new THREE.BoxGeometry(0.04, 1.4, 0.04), steel(), x, 1.7, 0.72);
  mesh(g, new THREE.BoxGeometry(1.5, 0.06, 0.14), kitMaterial("glowWarm"), 0, 2.22, 0.12);
  block(station, panel, 0.75, 0.95);
  return g;
}

export function buildPosts(scene, station, interactables) {
  if (station.id === "bazar") {
    // The market spills out onto the gallery: stalls under coloured awnings.
    const awnings = ["fabricRed", "fabricBlue", "fabricGreen", "paintTeal"];
    [1.9, 2.55, -2.1, 3.3].forEach((offset, k) => {
      const panel = claimPanel(station, station.theta + offset, 0.5);
      if (!panel) return;
      const g = counter(scene, station, panel, awnings[k]);
      for (let n = 0; n < 4; n++) mesh(g, new THREE.BoxGeometry(0.3, 0.22, 0.3), kitMaterial(["linen", "fabricMustard", "paleWood", "fabricRed"][n]), -0.6 + n * 0.4, 1.14, 0.35);
    });
  }
  for (const [id, shop] of Object.entries(SHOPS)) {
    if (shop.station !== station.id) continue;
    const panel = claimPanel(station, station.theta - 1.3, 1.0);
    if (!panel) continue;
    const g = counter(scene, station, panel);
    // The sign over the counter.
    mountPlate(g, letteringMaterial(makePlaqueTexture([shop.name.toUpperCase(), `ABERTO ${String(shop.open[0]).padStart(2, "0")}:00–${String(shop.open[1] % 24).padStart(2, "0")}:00`], { fg: 0xffe2bd, bg: 0x1c1610 })), { w: 1.5, h: 0.42, x: 0, y: 2.62, z: 0, depth: 0.04 });
    interactables.push({ mesh: target(g, 1.8, 1.6, 0.9, 1.0), station, shop: id, prompt: () => `[E] comprar · ${shop.name}` });
  }
  if (station.id !== "gerador") return;

  // --- The power panel: a cabinet with a lever, and a lamp that turns red.
  {
    const panel = claimPanel(station, station.theta - 1.15, 1.0);
    if (panel) {
      const g = standOn(scene, station, panel);
      mesh(g, new THREE.BoxGeometry(1.2, 2.1, 0.34), kitMaterial("paintOlive"), 0, 1.05, 0.17);
      mesh(g, new THREE.BoxGeometry(1.0, 1.3, 0.02), steel(), 0, 1.25, 0.35);
      for (let k = 0; k < 4; k++) mesh(g, new THREE.BoxGeometry(0.16, 0.08, 0.02), kitMaterial(k < 2 ? "glowGreen" : "glowAmber"), -0.33 + k * 0.22, 1.75, 0.37);
      const alarm = mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12), kitMaterial("glowRed"), 0, 2.2, 0.17);
      alarm.name = "power-alarm";
      alarm.visible = false;
      // The lever: pivots at its base, up (on) or down (off).
      const lever = new THREE.Group();
      lever.name = "power-lever";
      lever.position.set(0.3, 1.1, 0.4);
      g.add(lever);
      mesh(lever, new THREE.BoxGeometry(0.06, 0.5, 0.06), kitMaterial("steel"), 0, 0.25, 0);
      mesh(lever, new THREE.SphereGeometry(0.07, 10, 8), kitMaterial("paintRed"), 0, 0.5, 0);
      mesh(g, new THREE.BoxGeometry(0.16, 0.16, 0.08), steel(), 0.3, 1.1, 0.37);
      mountPlate(g, letteringMaterial(makePlaqueTexture(["QUADRO DE ENERGIA", "GERADOR · NÍVEL 144"], { fg: 0xffe2bd, bg: 0x1c1610 })), { w: 1.1, h: 0.36, x: 0, y: 2.5, z: 0, depth: 0.04 });
      block(station, panel, 0.45, 0.65);
      interactables.push({ mesh: target(g, 1.3, 2.0, 0.7, 1.1), station, fix: "power", lever, alarm, prompt: () => "[E] religar a alavanca" });
    }
  }
  // --- The fans' panel: a cabinet with a valve wheel to turn.
  {
    const panel = claimPanel(station, station.theta - 1.75, 1.0);
    if (panel) {
      const g = standOn(scene, station, panel);
      mesh(g, new THREE.BoxGeometry(1.2, 2.1, 0.34), kitMaterial("paintBlue"), 0, 1.05, 0.17);
      for (let k = 0; k < 3; k++) mesh(g, new THREE.CylinderGeometry(0.13, 0.13, 0.03, 16), kitMaterial("paper"), -0.35 + k * 0.35, 1.8, 0.36).rotation.x = Math.PI / 2;
      const alarm = mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12), kitMaterial("glowAmber"), 0, 2.2, 0.17);
      alarm.name = "fans-alarm";
      alarm.visible = false;
      const wheel = new THREE.Group();
      wheel.name = "fans-wheel";
      wheel.position.set(0, 1.1, 0.42);
      g.add(wheel);
      const rim = mesh(wheel, new THREE.TorusGeometry(0.3, 0.035, 8, 28), kitMaterial("paintRed"), 0, 0, 0);
      rim.rotation.set(0, 0, 0);
      for (let k = 0; k < 3; k++) mesh(wheel, new THREE.BoxGeometry(0.6, 0.04, 0.04), kitMaterial("paintRed"), 0, 0, 0).rotation.z = (k * Math.PI) / 3;
      mesh(wheel, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), steel(), 0, 0, 0).rotation.x = Math.PI / 2;
      mesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8), steel(), 0, 1.1, 0.36).rotation.x = Math.PI / 2;
      mountPlate(g, letteringMaterial(makePlaqueTexture(["QUADRO DOS EXAUSTORES", "VENTILAÇÃO DO POÇO · 144"], { fg: 0xffe2bd, bg: 0x10161c })), { w: 1.1, h: 0.36, x: 0, y: 2.5, z: 0, depth: 0.04 });
      block(station, panel, 0.5, 0.65);
      interactables.push({ mesh: target(g, 1.3, 2.0, 0.8, 1.1), station, fix: "fans", wheel, alarm, prompt: () => "[E] girar o volante" });
    }
  }
}
