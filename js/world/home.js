// The player's own room: apartment 28-A in the residential wing
// (residential.js builds the flat, this adds what is theirs). The bed to
// sleep in until morning, the chest that keeps what the backpack cannot
// carry, a shelf where the relics kept here are shown, a tomato planter, the
// hotplate on the kitchen counter, and - once bought - a radio and a lamp.
//
// In the residential wing's frame: the flat runs from x = a to b, its door
// on z = s * P.half, the bedroom behind the partition at z = s * 7.2.
import * as THREE from "three";
import { kitMaterial } from "./kit.js";
import { clueAt } from "./clues.js";
import { RELICS } from "../quests.js";

const ON = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc98a).multiplyScalar(1.6) });

export function furnishHome(group, box, { a, b, s, station, interactables }) {
  const mesh = (geometry, material, x, y, z, name = null) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    if (name) m.name = name;
    group.add(m);
    return m;
  };
  const target = (w, h, d, x, y, z) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
    t.position.set(x, y, z);
    group.add(t);
    return t;
  };
  const entry = (kind, t, prompt, extra = {}) => interactables.push({ mesh: t, station, home: kind, prompt, ...extra });

  // The bed, already there (residential.js): what it is for now.
  entry("bed", target(1.25, 0.9, 2.1, a + 1.5, 0.45, s * 9.45), () => "[E] dormir até o amanhecer");

  // The chest, at the foot of the bathroom wall. A box from residential.js's
  // helper, so it is an obstacle like the rest of the furniture.
  const cx = a + 3.38, cz = s * 7.8;
  box(cx, 0.27, cz, 0.6, 0.5, 0.8, 0x6e4a32);
  mesh(new THREE.BoxGeometry(0.64, 0.08, 0.84), kitMaterial("darkWood"), cx, 0.56, cz);
  for (const dz of [-0.28, 0.28]) mesh(new THREE.BoxGeometry(0.62, 0.52, 0.04), kitMaterial("darkMetal"), cx, 0.29, cz + dz);
  mesh(new THREE.BoxGeometry(0.06, 0.1, 0.12), kitMaterial("brass"), cx - 0.31, 0.45, cz);
  entry("chest", target(0.8, 0.8, 1.0, cx, 0.4, cz), () => "[E] abrir o baú");

  // The shelf over the sofa, and the relics kept in the room on it.
  const sx = a + 0.2, sz = s * 4.8;
  mesh(new THREE.BoxGeometry(0.26, 0.04, 1.9), kitMaterial("darkWood"), sx, 1.62, sz);
  for (const dz of [-0.8, 0.8]) mesh(new THREE.BoxGeometry(0.2, 0.18, 0.03), kitMaterial("darkMetal"), sx - 0.02, 1.52, sz + dz);
  const relicMat = new THREE.MeshStandardMaterial({ color: 0xd9c08a, emissive: 0x3a2a12, roughness: 0.45, metalness: 0.35 });
  const shapes = {
    livro: new THREE.BoxGeometry(0.04, 0.26, 0.2),
    semente: new THREE.BoxGeometry(0.01, 0.16, 0.12),
    retalho: new THREE.BoxGeometry(0.02, 0.18, 0.22),
    frasco: new THREE.CylinderGeometry(0.04, 0.045, 0.16, 10),
    isqueiro: new THREE.BoxGeometry(0.025, 0.07, 0.04),
  };
  const shown = {};
  RELICS.forEach((relic, k) => {
    const g = shapes[relic.id] || new THREE.BoxGeometry(0.1, 0.1, 0.1);
    g.computeBoundingBox();
    const m = mesh(g, relicMat, sx + 0.02, 1.64 - g.boundingBox.min.y, sz - 0.72 + k * 0.36, `home-relic-${relic.id}`);
    m.visible = false;
    shown[relic.id] = m;
  });
  entry("shelf", target(0.5, 0.5, 2.0, sx + 0.15, 1.8, sz), () => "[E] olhar a estante");

  // The planter on the kitchen counter, under its own grow lamp. Four
  // plants, one per stage; whichever the plant is at is shown.
  const px = b - 0.45, pz = s * 5.75;
  mesh(new THREE.BoxGeometry(0.5, 0.2, 0.55), kitMaterial("terracotta"), px, 1.07, pz);
  mesh(new THREE.BoxGeometry(0.44, 0.03, 0.49), kitMaterial("soil"), px, 1.17, pz);
  mesh(new THREE.BoxGeometry(0.04, 0.8, 0.04), kitMaterial("darkMetal"), px + 0.2, 1.55, pz - 0.24);
  mesh(new THREE.BoxGeometry(0.4, 0.04, 0.12), kitMaterial("glowGrow"), px, 1.95, pz - 0.05);
  const leaf = kitMaterial("leaf"), fruit = kitMaterial("paintRed");
  const stages = [0, 1, 2, 3].map((stage) => {
    const plant = new THREE.Group();
    plant.name = `home-plant-${stage}`;
    plant.position.set(px, 1.18, pz);
    plant.visible = false;
    group.add(plant);
    const h = [0.05, 0.22, 0.42, 0.6][stage];
    for (const dz of [-0.12, 0.12]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, h, 6), leaf);
      stem.position.set(0, h / 2, dz);
      plant.add(stem);
      for (let k = 0; k < stage * 2 + 1; k++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.05 + stage * 0.012, 6, 4), leaf);
        l.scale.set(1, 0.35, 0.6);
        l.position.set(Math.cos(k * 2.4) * 0.06, h * (0.3 + (k / (stage * 2 + 1)) * 0.7), dz + Math.sin(k * 2.4) * 0.06);
        plant.add(l);
      }
      if (stage === 3) for (let k = 0; k < 3; k++) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), fruit);
        t.position.set(Math.cos(k * 2.1) * 0.07, h * (0.45 + k * 0.15), dz + Math.sin(k * 2.1) * 0.07);
        plant.add(t);
      }
    }
    return plant;
  });
  entry("planter", target(0.6, 0.8, 0.7, px, 1.4, pz), () => "[E] cuidar do canteiro");

  // The hotplate on the counter (residential.js draws it): cooking.
  entry("stove", target(0.6, 0.45, 0.75, b - 0.43, 1.15, s * 4.25), () => "[E] cozinhar no fogareiro");

  // Bought, and kept here: the radio on the table and the lamp beside it.
  const radio = new THREE.Group();
  radio.name = "home-radio";
  radio.position.set(a + 2.75, 0.69, s * 5.5);
  radio.visible = false;
  group.add(radio);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.15), kitMaterial("paintTeal"));
  body.position.y = 0.1;
  radio.add(body);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.01), kitMaterial("darkMetal"));
  grille.position.set(-0.06, 0.1, s * -0.076);
  radio.add(grille);
  const dial = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.01), ON);
  dial.position.set(0.09, 0.13, s * -0.076);
  radio.add(dial);
  const radioTarget = target(0.45, 0.35, 0.3, a + 2.75, 0.85, s * 5.5);
  radioTarget.visible = false;
  entry("radio", radioTarget, () => "[E] ligar ou desligar o rádio");
  const lamp = new THREE.Group();
  lamp.name = "home-lamp";
  lamp.position.set(a + 3.5, 0.69, s * 5.2);
  lamp.visible = false;
  group.add(lamp);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 10), kitMaterial("brass"));
  foot.position.y = 0.15;
  lamp.add(foot);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.18, 14, 1, true), ON);
  shade.position.y = 0.38;
  lamp.add(shade);

  // A note slid under the door: one of the mystery's clues (mystery.js).
  clueAt(group, interactables, "bilhete", "paper", [a + 2.6, 0.006, s * 2.75], station);

  // What the room shows of the player's life (life.js), set by main.js.
  station.home = {
    update({ relics = [], plant = null, decor = [] } = {}) {
      for (const [id, m] of Object.entries(shown)) m.visible = relics.includes(id);
      stages.forEach((p, k) => { p.visible = Boolean(plant) && plant.stage === k; });
      radio.visible = radioTarget.visible = decor.includes("radio");
      lamp.visible = decor.includes("luminaria");
    },
  };
}
