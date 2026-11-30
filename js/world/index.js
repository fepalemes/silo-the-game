// Static geometry is grouped by elevation. A fixed light pool keeps shader
// cost independent of the 148 floors and avoids recompilation during travel.
import * as THREE from "three";
import { WING_OFFSETS, WORLD } from "../config.js";
import { createLightPool } from "../lightpool.js";
import { buildTransit } from "./stairs.js";
import { buildServiceRisers, buildVerticalStructure } from "./scenery.js";
import { buildFacades } from "./facade.js";
import { buildStation } from "./station.js";
import { buildSafetySigns } from "./signs.js";
import { buildDome } from "./dome.js";
import { buildDiggerCavern, buildFanFloor } from "./depths.js";
import { mergeStatic } from "./merge.js";

export function buildWorld(scene, layout, { lightCount = 10, detailRange = 62 } = {}) {
  const structure = new THREE.Group();
  // Named so tools/world-check.cjs can tell "this sightline ended on the
  // silo's own shell" from "it ended on something inside the level".
  structure.name = "structure";
  scene.add(structure);
  // Chunks are groups shown only near the player's height; `half` is how far
  // one reaches above and below its centre.
  const chunks = [...buildServiceRisers(structure, layout), buildDome(scene, layout)];
  // The shell, the stair's core, the gallery columns and the risers, in
  // slices of a few levels (scenery.js).
  for (const chunk of buildVerticalStructure(layout)) { scene.add(chunk.group); chunks.push(chunk); }
  const interactables = [];
  // Things that move: { group, step(dt) }, stepped while their group shows.
  const animators = [];
  for (const slope of layout.slopes) {
    const group = new THREE.Group();
    buildTransit(group, layout, slope);
    scene.add(group);
    chunks.push({ group, y: (slope.yStart + slope.yEnd) / 2 });
  }
  layout.stations.forEach((station, i) => {
    const group = new THREE.Group();
    buildStation(group, station, {
      isFirst: i === 0, isLast: i === layout.stations.length - 1, detailed: !station.generated,
    }, interactables);
    scene.add(group);
    chunks.push({ group, y: station.y, level: true });
    // The floor of the light well, with its turning fans (depths.js).
    if (station.id === "gerador") {
      const floor = new THREE.Group();
      floor.position.y = station.y;
      group.add(floor);
      animators.push({ group, step: buildFanFloor(floor, station) });
    }
  });
  // The cavern under the silo, with the machine that dug it.
  chunks.push(buildDiggerCavern(scene, layout, interactables));
  // The facades behind the galleries, in blocks of levels like the risers'
  // fittings. After the stations, whose wall panels they are fixed to.
  chunks.push(...buildFacades(scene, layout, { range: detailRange }));
  // Signage spans every level, so it is one instanced batch per notice rather
  // than meshes inside the per-elevation chunks: 592 quads that are never
  // culled still cost less than 592 objects that are.
  buildSafetySigns(scene, layout);

  scene.updateMatrixWorld(true);
  const sources = [];
  const shadowLights = [];
  scene.traverse((object) => {
    if (object.isSpotLight && object.castShadow) shadowLights.push(object);
    if (object.isPointLight) sources.push({ object, position: object.getWorldPosition(new THREE.Vector3()), color: object.color.clone(), intensity: object.intensity, distance: object.distance, priority: 1, basePriority: object.userData.priority || 1 });
  });
  for (const light of shadowLights) { scene.attach(light.target); scene.attach(light); }
  for (const source of sources) source.object.removeFromParent();
  // Each level's static meshes merged by material (merge.js): the rooms built
  // box by box cost hundreds of draw calls a level. What the game reaches
  // for later stays as it is.
  const reached = new Set(interactables.flatMap((e) => [e.mesh, e.visual].filter(Boolean)));
  const keep = (o) => o.isLight || reached.has(o) || Boolean(o.name);
  for (const chunk of chunks) if (chunk.level) mergeStatic(chunk.group, keep);
  // The pool is the whole per-pixel lighting bill, so its size is a quality
  // setting (js/quality.js) rather than a constant.
  const lights = Array.from({ length: lightCount }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 16, 2);
    scene.add(light);
    return light;
  });
  // Static matrices are baked once; only camera and pooled lights move.
  for (const root of [structure, ...chunks.map((c) => c.group)]) {
    root.updateMatrixWorld(true);
    root.traverse((o) => { o.matrixAutoUpdate = false; });
  }
  const pool = createLightPool(lights.length);
  let shadowRegionVisible = false;
  let lastX = Infinity, lastY = Infinity, lastZ = Infinity;
  function update(position, dt = 0.05) {
    if (Math.hypot(position.x-lastX,position.y-lastY,position.z-lastZ) >= 0.5) {
      lastX=position.x;lastY=position.y;lastZ=position.z;
      for (const chunk of chunks) chunk.group.visible = Math.abs(chunk.y-position.y) < (chunk.range ?? 135) + (chunk.half || 0);
      const visible = Math.abs(position.y-layout.stations[0].y) < 135;
      if (visible && !shadowRegionVisible) for (const light of shadowLights) light.shadow.needsUpdate=true;
      shadowRegionVisible=visible;
      // Scene lights with a priority (the digging machine's, depths.js) only
      // win their slots from inside the cavern: from the galleries above
      // they would leave the player's own surroundings unlit, above all on
      // the headset's four-light budget.
      const below = position.y < layout.stations[layout.stations.length - 1].y - 2;
      for (const source of sources) source.priority = below ? source.basePriority : 1;
      pool.select(sources,position);
    }
    for (const a of animators) if (a.group.visible) a.step(dt);
    pool.advance(dt).forEach((slot,i) => {
      const light=lights[i],source=slot.source;
      light.intensity=source ? source.intensity*slot.weight : 0;
      if (source) {
        light.position.copy(source.position);
        light.color.copy(source.color);
        light.distance=source.distance;
      }
    });
  }

  return { interactables, update };
}
