// Static geometry is grouped by elevation. A fixed light pool keeps shader
// cost independent of the 148 floors and avoids recompilation during travel.
//
// The silo is built nearest the player first. Everything below is a queue of
// tasks - a stair flight, a level, a block of facades - each with the height
// it stands at. `ensure` builds what is near a height at once (the start, a
// jump through the menu); `step` builds the rest a few milliseconds a frame,
// closest first, while the player is already walking. Building all 148
// levels before the first frame took ~3s on a desktop and several times that
// on a headset.
import * as THREE from "three";
import { createLightPool } from "../lightpool.js";
import { buildTransit } from "./stairs.js";
import { buildServiceRisers, buildVerticalStructure } from "./scenery.js";
import { buildFacades } from "./facade.js";
import { buildStation } from "./station.js";
import { buildSafetySigns } from "./signs.js";
import { buildDome } from "./dome.js";
import { buildDiggerCavern, buildFanFloor, defineCavernPlace } from "./depths.js";
import { mergeStatic } from "./merge.js";

export function buildWorld(scene, layout, { lightCount = 10, detailRange = 62, lampShadows = false } = {}) {
  const structure = new THREE.Group();
  // Named so tools/world-check.cjs can tell "this sightline ended on the
  // silo's own shell" from "it ended on something inside the level".
  structure.name = "structure";
  scene.add(structure);
  // The cavern's floor is walkable (and a save made there valid) before its
  // geometry is built.
  defineCavernPlace(layout);

  // Chunks are groups shown only near the player's height; `half` is how far
  // one reaches above and below its centre.
  const chunks = [];
  const interactables = [];
  // Things that move: { group, step(dt) }, stepped while their group shows.
  const animators = [];
  const sources = [];
  const shadowLights = [];
  const listeners = [];

  // --- The queue -------------------------------------------------------------
  // { id, y, deps, run() -> chunk[] }. A task runs once its deps have.
  const tasks = new Map();
  const done = new Set();
  const task = (id, y, run, deps = []) => tasks.set(id, { id, y, run, deps });
  const last = layout.stations[layout.stations.length - 1];

  task("dome", layout.stations[0].y + 6, () => [buildDome(scene, layout)]);
  // The shell, the stair's core, the gallery columns and the risers, in
  // slices of a few levels (scenery.js).
  buildVerticalStructure(layout).forEach((slice, k) => task(`shell-${k}`, slice.y, () => { const chunk = slice.build(); scene.add(chunk.group); return [chunk]; }));
  buildServiceRisers(structure, layout).forEach((block, k) => task(`risers-${k}`, block.y, () => [block.build()]));
  for (const slope of layout.slopes) {
    task(`stair-${slope.fromIndex}`, (slope.yStart + slope.yEnd) / 2, () => {
      const group = new THREE.Group();
      buildTransit(group, layout, slope);
      scene.add(group);
      return [{ group, y: (slope.yStart + slope.yEnd) / 2 }];
    });
  }
  layout.stations.forEach((station, i) => {
    task(`level-${i}`, station.y, () => {
      const group = new THREE.Group();
      buildStation(group, station, {
        isFirst: i === 0, isLast: i === layout.stations.length - 1, detailed: !station.generated,
      }, interactables);
      scene.add(group);
      // The floor of the light well, with its turning fans (depths.js).
      if (station.id === "gerador") {
        const floor = new THREE.Group();
        floor.position.y = station.y;
        group.add(floor);
        animators.push({ id: "fans", group, step: buildFanFloor(floor, station) });
      }
      return [{ group, y: station.y, level: true, index: i }];
    });
  });
  // The cavern under the silo, with the machine that dug it. Its lift door
  // is on a panel of the last level's wall.
  task("cavern", layout.places.vao.y + 26, () => {
    const chunk = buildDiggerCavern(scene, layout, interactables);
    // The water's ripples drift while the cavern is in sight.
    if (chunk.animate) animators.push({ id: "water", group: chunk.group, step: chunk.animate });
    return [chunk];
  }, [`level-${last.index}`]);
  // The facades behind the galleries, and the safety notices on the ring
  // wall, in blocks of levels. After the levels whose wall panels they are
  // fixed to - and the notices after the facades and the lift door, which
  // pick their panels first.
  buildFacades(scene, layout, { range: detailRange }).forEach((block, k) => {
    const deps = block.levels.map((i) => `level-${i}`);
    if (block.levels.includes(last.index)) deps.push("cavern");
    task(`facade-${k}`, block.y, () => {
      const made = block.build();
      const signs = new THREE.Group();
      buildSafetySigns(scene, block.levels.map((i) => layout.stations[i]), signs);
      scene.add(signs);
      return [...made, { group: signs, y: block.y, half: block.half, range: detailRange }];
    }, deps);
  });
  // Level 1 carries no facade, only its notices.
  task("signs-top", layout.stations[0].y, () => {
    const signs = new THREE.Group();
    buildSafetySigns(scene, [layout.stations[0]], signs);
    scene.add(signs);
    return [{ group: signs, y: layout.stations[0].y }];
  }, ["level-0"]);

  // --- Finishing what a task built -------------------------------------------
  const keepFor = () => {
    const reached = new Set(interactables.flatMap((e) => [e.mesh, e.visual].filter(Boolean)));
    return (o) => o.isLight || reached.has(o) || Boolean(o.name);
  };
  let position = null;
  let reselect = true;
  const isNear = (chunk, y) => Math.abs(chunk.y - y) < (chunk.range ?? 135) + (chunk.half || 0);
  function finish(made, firstEntry) {
    const keep = keepFor();
    for (const chunk of made) {
      const root = chunk.group;
      root.updateMatrixWorld(true);
      const found = [];
      root.traverse((object) => {
        if (object.isSpotLight && object.castShadow) shadowLights.push(object);
        if (object.isPointLight) found.push(object);
      });
      for (const object of found) {
        sources.push({ object, position: object.getWorldPosition(new THREE.Vector3()), color: object.color.clone(), intensity: object.intensity, distance: object.distance, priority: 1, basePriority: object.userData.priority || 1 });
        object.removeFromParent();
      }
      for (const light of shadowLights) if (light.parent !== scene) { scene.attach(light.target); scene.attach(light); light.shadow.needsUpdate = true; }
      // Each level's static meshes merged by material (merge.js): the rooms
      // built box by box cost hundreds of draw calls a level. What the game
      // reaches for later stays as it is.
      if (chunk.level) mergeStatic(root, keep);
      // The nearest lamp's shadows fall on and from the levels' own things.
      if (chunk.level && lampShadows) root.traverse((o) => { if (o.isMesh && !o.material.transparent && o.material.visible !== false) { o.castShadow = true; o.receiveShadow = true; } });
      // Static matrices are baked once; only camera and pooled lights move.
      root.updateMatrixWorld(true);
      root.traverse((o) => { o.matrixAutoUpdate = false; });
      root.visible = position ? isNear(chunk, position.y) : true;
      chunks.push(chunk);
    }
    reselect = true;
    const fresh = interactables.slice(firstEntry);
    for (const listener of listeners) listener({ chunks: made, interactables: fresh });
  }
  function run(entry) {
    tasks.delete(entry.id);
    const before = interactables.length;
    const made = entry.run();
    done.add(entry.id);
    finish(made, before);
  }
  // Runs a task, its missing dependencies first.
  function runWithDeps(entry) {
    for (const dep of entry.deps) if (!done.has(dep) && tasks.has(dep)) runWithDeps(tasks.get(dep));
    if (tasks.has(entry.id)) run(entry);
  }
  // Everything within `radius` metres of height `y`, nearest first.
  function ensure(y, radius = 45) {
    const near = [...tasks.values()].filter((t) => Math.abs(t.y - y) <= radius).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
    for (const entry of near) if (tasks.has(entry.id)) runWithDeps(entry);
    if (!tasks.size) resolveReady();
    return near.length;
  }
  // Some of the rest, nearest the player first, for about `budget` ms. One
  // task can run over: a detailed level is the largest, ~50-150ms.
  function step(y, budget = 8) {
    if (!tasks.size) { resolveReady(); return false; }
    const start = performance.now();
    while (tasks.size && performance.now() - start < budget) {
      let best = null;
      for (const entry of tasks.values()) {
        if (!entry.deps.every((d) => done.has(d))) continue;
        if (!best || Math.abs(entry.y - y) < Math.abs(best.y - y)) best = entry;
      }
      if (!best) break;
      run(best);
    }
    if (!tasks.size) resolveReady();
    return true;
  }
  let resolveReady = () => {};
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const total = tasks.size;

  // The pool is the whole per-pixel lighting bill, so its size is a quality
  // setting (js/quality.js) rather than a constant.
  const lights = Array.from({ length: lightCount }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 16, 2);
    scene.add(light);
    return light;
  });
  // One pooled light casts real shadows (a desktop setting, js/quality.js).
  // Redrawn only when it moves to another lamp: the levels do not move.
  if (lampShadows) {
    const caster = lights[0];
    caster.castShadow = true;
    caster.shadow.mapSize.set(512, 512);
    caster.shadow.camera.near = 0.2;
    caster.shadow.camera.far = 16;
    caster.shadow.bias = -0.003;
    caster.shadow.autoUpdate = false;
  }
  let shadowSource = null;
  structure.updateMatrixWorld(true);
  const pool = createLightPool(lights.length);
  let shadowRegionVisible = false;
  let lastX = Infinity, lastY = Infinity, lastZ = Infinity;
  // Scaled by events and the time of day (js/silo-life.js): 1 is the silo's
  // ordinary light, a power cut takes most of it away.
  let lightScale = 1;
  const tint = new THREE.Color(1, 1, 1);
  function update(at, dt = 0.05) {
    position = at;
    if (reselect || Math.hypot(at.x-lastX,at.y-lastY,at.z-lastZ) >= 0.5) {
      reselect = false;
      lastX=at.x;lastY=at.y;lastZ=at.z;
      for (const chunk of chunks) chunk.group.visible = isNear(chunk, at.y);
      const visible = Math.abs(at.y-layout.stations[0].y) < 135;
      if (visible && !shadowRegionVisible) for (const light of shadowLights) light.shadow.needsUpdate=true;
      shadowRegionVisible=visible;
      // Scene lights with a priority (the digging machine's, depths.js) only
      // win their slots from inside the cavern: from the galleries above
      // they would leave the player's own surroundings unlit, above all on
      // the headset's four-light budget.
      const below = at.y < last.y - 2;
      for (const source of sources) source.priority = below ? source.basePriority : 1;
      pool.select(sources,at);
    }
    for (const a of animators) if (a.group.visible && !a.paused) a.step(dt);
    pool.advance(dt).forEach((slot,i) => {
      const light=lights[i],source=slot.source;
      light.intensity=source ? source.intensity*slot.weight*lightScale : 0;
      if (i === 0 && lampShadows && source !== shadowSource) { shadowSource = source; light.shadow.needsUpdate = true; }
      if (source) {
        light.position.copy(source.position);
        light.color.copy(source.color).multiply(tint);
        light.distance=source.distance;
      }
    });
  }

  return {
    interactables,
    update,
    ensure,
    step,
    ready,
    lights,
    // Called with { chunks, interactables } for everything a task adds.
    onAdded: (listener) => listeners.push(listener),
    progress: () => ({ done: total - tasks.size, total }),
    isComplete: () => tasks.size === 0,
    // Events and the hour (js/silo-life.js) dim and tint the pooled lights.
    setLighting(scale, color = null) { lightScale = scale; if (color) tint.copy(color); else tint.setRGB(1, 1, 1); },
    // Stops one animator (the fans, during a breakdown) without unhooking it.
    animators,
  };
}
