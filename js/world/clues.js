// Where the mystery's papers lie (mystery.js CLUES) and the things that
// open its chapters: the radio console in Communications, the old register
// in the Creche. Each room is furnished by rooms.js first; these sit on its
// counters and desks, in the room's own frame (x along the wing, z across).
// The player's own room places its note itself (home.js), and the hatch and
// the intercom are down in the cavern (depths.js).
import * as THREE from "three";
import { CLUES } from "../mystery.js";

const paperMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, emissive: 0x2a2418, emissiveIntensity: 1, roughness: 0.8 });
const SHAPES = {
  paper: () => [new THREE.BoxGeometry(0.3, 0.006, 0.22), paperMat],
  book: () => [new THREE.BoxGeometry(0.24, 0.05, 0.32), new THREE.MeshStandardMaterial({ color: 0x5a3a2a, emissive: 0x24140c, roughness: 0.7 })],
  envelope: () => [new THREE.BoxGeometry(0.2, 0.01, 0.12), new THREE.MeshStandardMaterial({ color: 0xa88a5c, emissive: 0x2a2010, roughness: 0.9 })],
  roll: () => { const g = new THREE.CylinderGeometry(0.045, 0.045, 0.6, 12); g.rotateZ(Math.PI / 2); return [g, paperMat]; },
  tag: () => [new THREE.BoxGeometry(0.07, 0.008, 0.1), new THREE.MeshStandardMaterial({ color: 0xb8a070, emissive: 0x2a2010, roughness: 0.4, metalness: 0.6 })],
  clipboard: () => [new THREE.BoxGeometry(0.24, 0.02, 0.32), new THREE.MeshStandardMaterial({ color: 0x6b5a3a, emissive: 0x1c160c, roughness: 0.7 })],
};

// `${station}:${kind}` -> what lies there. Positions from the room
// builders' own furniture (rooms.js), on top of it.
const SPOTS = {
  "ti:radio": { clue: ["escuta", "paper", (x0, x1) => [x1 - 0.78, 0.785, 0.75]],
    unlock: ["radio", "[E] ouvir a faixa 18-B", (x0, x1) => [x1 - 0.4, 1.05, -0.1], [0.7, 0.8, 1.1]] },
  "judicial:office": { clue: ["artigo", "paper", (x0) => [x0 + 2.25, 1.105, -0.6]] },
  "mecanica:workshop": { clue: ["ordem", "paper", (x0, x1, hw) => [x0 + 3.3, 0.905, -hw + 0.45]] },
  "enfermaria:ward": { clue: ["obitos", "book", (x0, x1) => [x1 - 0.95, 0.75, -0.3]] },
  "rocas:hydroponics": { clue: ["envelope", "envelope", (x0, x1) => [x1 - 0.7, 1.405, 0.22]] },
  "agua:lab": { clue: ["planta", "roll", (x0, x1, hw) => [x0 + 5.0, 0.985, hw - 0.4]] },
  "gerador:control": { clue: ["medidor", "clipboard", (x0, x1, hw) => [x0 + 1.7, 1.18, -hw + 0.5]] },
  "escavador:minestores": { clue: ["plaqueta", "tag", (x0, x1, hw) => [x0 + 1.6, 1.405, -hw + 0.6]] },
  "creche:classroom": { unlock: ["register", "[E] abrir o livro de chamada antigo", (x0, x1) => [x1 - 1.4, 0.79, -1.6], [0.6, 0.4, 0.6], "book"] },
};

// One clue, small, catching the light a little, with a bigger invisible
// target round it. Exported for home.js.
export function clueAt(group, interactables, id, shape, [x, y, z], station) {
  const [geometry, material] = SHAPES[shape]();
  geometry.computeBoundingBox();
  const visual = new THREE.Mesh(geometry, material);
  visual.position.set(x, y - geometry.boundingBox.min.y, z);
  visual.rotation.y = 0.35;
  visual.name = `clue-${id}`;
  visual.visible = false;
  group.add(visual);
  const target = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.45), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.set(x, y + 0.1, z);
  target.visible = false;
  group.add(target);
  interactables.push({ mesh: target, clue: id, visual, station, prompt: () => "[E] examinar" });
}

export function placeClues(group, station, kind, x0, x1, hw, interactables) {
  const spot = SPOTS[`${station.id}:${kind}`];
  if (!spot) return;
  if (spot.clue) {
    const [id, shape, at] = spot.clue;
    if (CLUES.some((c) => c.id === id)) clueAt(group, interactables, id, shape, at(x0, x1, hw), station);
  }
  if (spot.unlock) {
    const [id, prompt, at, size, shape] = spot.unlock;
    const [x, y, z] = at(x0, x1, hw);
    if (shape) {
      const [geometry, material] = SHAPES[shape]();
      const book = new THREE.Mesh(geometry, material);
      book.position.set(x, y + 0.025, z);
      book.rotation.y = -0.3;
      book.name = `unlock-${id}`;
      group.add(book);
    }
    const target = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(x, y + size[1] / 2 - 0.1, z);
    group.add(target);
    interactables.push({ mesh: target, unlock: id, station, prompt: () => prompt });
  }
}
