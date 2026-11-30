import * as THREE from "three";
import { createProgress, createSaveStore, STEPS } from "./progress.js";
import { RELICS, currentStep, hintFor, talkTo } from "./quests.js";
import { clock, createActivities, makeJob } from "./activities.js";
import { createCrowd } from "./world/people.js";
import { createDrips, createDust, createShaftHaze } from "./world/atmosphere.js";
import { setGlowScale } from "./world/kit.js";
import { SCREEN } from "./world/cafeteria.js";
import { buildLayout, setWingCount, WING_OFFSETS, WORLD } from "./config.js";
import { buildWorld } from "./world/index.js";
import { createPlayer } from "./player.js";
import { initHud, levelLabels } from "./hud.js";
import { createAudio } from "./audio.js";
import { canStand, describeLocation } from "./collision.js";
import { getViewpoint } from "./viewpoints.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { pickQuality } from "./quality.js";
import { createXRSession, xrSupported } from "./xr/session.js";
import { createVignette, createXRHud } from "./xr/hud.js";
import { createHands } from "./xr/hands.js";
import { BAG_SLOTS, EVENTS, ITEMS, SHOPS, clockText, createLife, daylight, hourOf, isNight, isRelic, itemName, shiftOf, shopOpen, slotsUsed } from "./life.js";
import { CLUES, MYSTERY, REVEALS } from "./mystery.js";

// Debug/diagnostic switches, all off by default (see README):
//   ?view=<name>  park the camera at a fixed viewpoint
//   ?hud=0        hide the interface
//   ?bloom=0      skip the bloom pass (headless capture is far faster)
//   ?wings=N      rebuild each floor with N corridors
//   ?stats=1      log the scene's cost once
//   ?quality=, ?shadows=, ?lights=, ?normals=, ?hz=   see js/quality.js
const params = new URLSearchParams(window.location.search);
// Something changed while nothing is being played: draw one more frame.
let renderDirty = true;
const quality = pickQuality(params, navigator.userAgent);

const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
// Exposure is the cleanest overall brightness dial: ACES rolls the
// highlights off gracefully, so raising it lifts the image without
// flattening the contrast the way more flat ambient light would.
renderer.toneMappingExposure = 1.3;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x55574f, 18, 125);
scene.background = scene.fog.color;

// A flat ambient term this strong washes out every surface - it was the main
// reason the concrete read as painted cardboard. Most of the fill now comes
// from a hemisphere light (brighter overhead than underfoot), which gives
// surfaces a direction to respond to even away from the point lights.
const ambient = new THREE.AmbientLight(0xaeb2b5, 0.3);
scene.add(ambient);
const hemi = new THREE.HemisphereLight(0xb9c5ca, 0x34383b, 1.15);
scene.add(hemi);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 160);

renderer.shadowMap.enabled = quality.shadows;

// Bloom makes the emissive fixtures (lit windows, tube lights, the
// generator core) read as actual light sources instead of flat bright
// rectangles. Threshold is high so only genuinely hot surfaces bloom -
// concrete must not glow.
const useBloom = quality.bloom;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.23, 0.45, 1.05);
if (useBloom) composer.addPass(bloom);
composer.addPass(new OutputPass());

// ?wings=N rebuilds each floor with N corridors instead of the default,
// for measuring what denser floors actually cost before committing to them.
const wingParam = Number(params.get("wings"));
if (Number.isFinite(wingParam) && wingParam > 0) setWingCount(wingParam);

// ?stats=1 logs the scene's cost once, a few frames in. Performance here is
// dominated by build time and object count, not by how big the world is -
// see the notes in the README.
const wantStats = params.get("stats") === "1";
if (wantStats) renderer.info.autoReset = false; // the composer resets it per pass

const buildStart = performance.now();
const layout = buildLayout();
const world = buildWorld(scene, layout, { lightCount: quality.lights, detailRange: quality.detail, lampShadows: quality.lampShadows });
const { interactables } = world;
// The people of the silo (js/world/people.js). Not in diagnostic views,
// where a passer-by would only get in the way of a comparison.
const crowd = params.get("people") === "0" || (params.has("view") && params.get("people") !== "1") ? null : createCrowd(scene, layout);
const dust = params.get("dust") === "0" ? null : createDust(scene);
const drips = params.get("dust") === "0" ? null : createDrips(scene);
const haze = quality.haze && params.get("dust") !== "0" ? createShaftHaze(scene) : null;
// Normal maps are generated either way; dropping them here, before anything
// has been drawn, keeps them off the GPU and out of the shaders entirely.
// The silo is built a part at a time (world/index.js), so each part as it
// arrives.
function dropNormalMaps(root) {
  if (quality.normalMaps) return;
  root.traverse((object) => {
    for (const material of [object.material].flat()) if (material?.normalMap) material.normalMap = null;
  });
}
dropNormalMaps(scene);
world.onAdded(({ chunks }) => {
  for (const chunk of chunks) {
    dropNormalMaps(chunk.group);
    // A level's room people are only known once it is built.
    if (chunk.level) crowd?.forget(chunk.index);
  }
});

// The camera hangs from a rig rather than sitting in the scene directly. On a
// screen the rig stays at the origin and changes nothing; in a headset the
// device owns the camera's pose and the rig is what the player moves.
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

const hud = initHud();
const audio = createAudio();

const viewpoint = params.has("view") ? getViewpoint(params.get("view"), layout) : null;
if (params.get("hud") === "0") {
  for (const id of ["hud", "start-screen", "pause-screen"]) {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  }
}

const diagnostic = params.has("view") || params.has("wings");
const saveStore = createSaveStore(() => window.localStorage, layout, 'layout-148-v1');
const loaded = diagnostic ? {} : saveStore.load();
const progress = createProgress(loaded.save?.progress);
let saveProtected = Boolean(loaded.error);
// The world is built nearest the player first (world/index.js): before the
// checks below, which test the saved position against that level's
// furniture, the levels around it have to exist.
// The hour, the needs, the backpack and the room (js/life.js). Created with
// the activities further down; the world can start arriving before that.
let life = null;
const interactableMeshes = [];
if (crowd) interactableMeshes.push(...crowd.talkable.meshes);
const crowdMeshes = new Set(crowd?.talkable.meshes || []);
let lookedAt = null;
// Whatever the world adds as it is built: what can be pointed at, and the
// state the save says it is in - a relic already taken, a door left open.
function adopt(entries) {
  for (const entry of entries) {
    interactableMeshes.push(entry.mesh);
    if (entry.relic && progress.has(entry.relic)) { entry.visual.visible = false; entry.mesh.visible = false; }
    if (entry.isDoor) entry.setOpen(loaded.save?.progress.doors?.[entry.id] || false);
  }
  refreshMystery();
  refreshHome();
  refreshEventProps();
}
// The mystery's state in the world (mystery.js): which papers lie where they
// can be found - those of the chapter under way, not yet picked up.
function refreshMystery() {
  const done = progress.completed(), step = currentStep(done);
  for (const entry of interactables) {
    if (entry.clue) {
      const chapter = CLUES.find((c) => c.id === entry.clue).chapter;
      const open = (done.includes(chapter) || step?.id === chapter) && !progress.hasClue(entry.clue);
      entry.visual.visible = entry.mesh.visible = open;
    }
  }
}
adopt(interactables);
world.onAdded(({ chunks, interactables: fresh }) => {
  adopt(fresh);
  // Only worth a frame when it is in sight.
  if (chunks.some((c) => c.group.visible)) renderDirty = true;
});
// The silo around the starting point now; the rest while playing. Fixed
// viewpoints and ?progressive=0 (measurements, screenshots) build it whole.
if (viewpoint || params.get("progressive") === "0") world.ensure(0, Infinity);
else world.ensure(viewpoint?.y ?? loaded.save?.player?.y ?? 0, 45);
const buildMs = performance.now() - buildStart;
// Hoisted helpers the world's arrivals call before life exists.
function refreshHome() {
  const home = layout.stations.find((s) => s.id === "residencial")?.home;
  if (!home || !life) return;
  const relics = life.chest().filter((e) => isRelic(e.id)).map((e) => e.id.slice(6));
  home.update({ relics, plant: life.plant(), decor: life.decor() });
}
function refreshEventProps() {
  const kind = life?.event()?.kind || null;
  for (const entry of interactables) if (entry.alarm) { entry.alarm.visible = entry.fix === kind; }
}
// A save from the old residential room may overlap a new partition/furniture.
// Keep discoveries and orientation; relocate only obstructed positions.
let restoredAtSafePoint=false;
if(loaded.save) {
  const p=loaded.save.player,st=layout.stations[p.level];
  if(st?.id==='residencial' && st.obstacles.some(o=>{
    const x=p.x*Math.cos(o.angle)+p.z*Math.sin(o.angle)-o.x;
    const z=-p.x*Math.sin(o.angle)+p.z*Math.cos(o.angle)-o.z;
    return Math.hypot(Math.max(0,Math.abs(x)-o.hw),Math.max(0,Math.abs(z)-o.hd))<.35;
  })) {
    const a=st.wingRotation+WING_OFFSETS[0];
    Object.assign(p,{x:32*Math.cos(a),z:32*Math.sin(a),y:st.y,theta:st.theta});
    restoredAtSafePoint=true;
  }
}

const vignette = params.get("vignette") === "0" ? null : createVignette(camera);
let xrHud = null;
const xr = createXRSession({
  renderer,
  camera,
  rig,
  frameRate: quality.xrFrameRate,
  onStart: () => {
    // Built on first use: a desktop player never pays for the panels.
    xrHud ||= createXRHud({ scene, camera });
    xrHud.setVisible(true);
    // The page is not visible inside the headset, but it is on a monitor
    // mirroring a tethered one - where the flat HUD would sit across both eyes.
    document.body.classList.add("in-headset");
    lastProgressUI = "";
    updateProgressUI();
    xrHud.setLevel(levelLabels(describeLocation(layout, player.getState().theta, player.getState().level)));
    xrHud.setNotice("Y/B · menu    Grip · correr");
    if (!player.enterXR()) xr.exit();
  },
  onEnd: () => {
    hands?.reset();
    heldCopy?.removeFromParent();
    heldCopy = heldHand = null;
    xrHud?.setVisible(false);
    document.body.classList.remove("in-headset");
    vignette?.reset();
    player.exitXR();
    renderDirty = true;
  },
  onSelect: () => (xrHud?.menuOpen() ? chooseMenu() : interact()),
  // The headset's system menu is open, or it has been taken off.
  onVisibility: (visible) => audio.setPaused(!visible),
  onTrackingReset: () => player.trackingReset(),
});

// A save from an older layout can sit inside what is now a wall, where no step
// leads out. Keep everything else about it and stand the player on that
// level's ring, beside the landing.
if (loaded.save && !canStand(layout, loaded.save.player)) {
  const p = loaded.save.player;
  const st = layout.stations[p.level] || layout.stations.reduce((best, s) => (Math.abs(s.y - p.y) < Math.abs(best.y - p.y) ? s : best));
  Object.assign(p, { x: 19.5 * Math.cos(st.theta + 0.35), z: 19.5 * Math.sin(st.theta + 0.35), y: st.y, theta: st.theta, level: st.index });
  restoredAtSafePoint = true;
}

const player = createPlayer({
  camera,
  rig,
  xr,
  domElement: renderer.domElement,
  layout,
  initialState: viewpoint || loaded.save?.player || { x: 3.0, y: 0, z: 0, theta: 0, level: null, yaw: -Math.PI / 2 },
  frozen: Boolean(viewpoint),
  onLockChange: handleLockChange,
  onLockError: () => hud.setStatus("Não foi possível capturar o mouse. Clique em entrar para tentar novamente."),
  // On the stair the step rings; in the cavern it is in water (depths.js).
  onFootstep: () => audio.footstep(player.getState().level === null, player.getState().level === "vao"),
  // Hungry or worn out, no running; exhausted, slower (js/life.js).
  canSprint: () => freeMode || !life || life.canSprint(),
  pace: () => (freeMode || !life ? 1 : life.pace()),
});

let started = false;
function handleLockChange(locked) {
  audio.setPaused(!locked);
  if (locked) {
    started = true;
    hud.hideStart();
    hud.setPaused(false);
  } else if (started) {
    refreshTravelList();
    hud.hideLore();
    xrHud?.hideRecord();
    player.setSuspended(false);
    hud.setPaused(true);
    saveProgress(false);
  }
}

// "Entrar"/"Continuar" keeps whichever mode was last chosen; "Exploração livre"
// picks free mode, and the pause panel's Modo button goes back.
hud.showStart((free) => {
  setFreeMode(free || freeMode);
  audio.ensureContext();
  player.requestLock();
});

// The headset entrance, offered only where a session can actually start. A
// fixed viewpoint has no body to put in one.
async function enterHeadset() {
  audio.ensureContext();
  try { await xr.enter(); }
  catch (error) {
    console.warn("[silo] sessão imersiva recusada", error);
    hud.setStatus("Não foi possível iniciar a sessão no óculos. Tente novamente.");
  }
}
if (!viewpoint) xrSupported().then((supported) => {
  if (!supported) return;
  for (const id of ["vr-button", "vr-resume-button"]) {
    const button = document.getElementById(id);
    button.hidden = false;
    button.addEventListener("click", enterHeadset);
  }
  document.getElementById("vr-hint").hidden = false;
  // In the headset's own browser the session is the way in, not the extra.
  if (quality.name === "quest") {
    document.getElementById("vr-button").classList.remove("secondary");
    document.getElementById("start-button").classList.add("secondary");
  }
});

if (loaded.save) {
  document.getElementById('start-button').textContent = 'Continuar exploração →';
  hud.setStatus('Progresso de ' + new Date(loaded.save.savedAt).toLocaleString('pt-BR') + (restoredAtSafePoint ? ' · posição ajustada para um ponto seguro do nível' : ' · salvo neste navegador'));
} else if (loaded.error) hud.setStatus(loaded.error);

let lastProgressUI = '';
function updateProgressUI() {
  const data=progress.snapshot(), key=JSON.stringify(data);
  if(key===lastProgressUI)return;
  lastProgressUI=key;
  const next=currentStep(data.completed);
  const done=STEPS.filter(s=>data.completed.includes(s.id)).length;
  document.getElementById('mission-summary').textContent=next ? `${done}/${STEPS.length} · ${next.title}` : 'Jornada concluída · continue explorando';
  xrHud?.setMission(next ? `${done}/${STEPS.length} · ${next.title}` : 'Jornada concluída · continue explorando');
  document.getElementById('mission-hint').textContent=hintFor(next, data.items, data.clues);
  refreshMystery();
  // The last step done, the one under way and the next two: the whole
  // journey is ten steps, too long a list to keep on screen.
  const at=next ? STEPS.indexOf(next) : STEPS.length;
  document.getElementById('mission-steps').replaceChildren(...STEPS.filter((_,i)=>i>=at-1 && i<=at+2).map(s=>{
    const li=document.createElement('li'),done=data.completed.includes(s.id);
    li.textContent=`${done?'✓':s===next?'→':'○'} ${s.title}`;
    li.className=done?'done':s===next?'current':'';
    if(s===next)li.setAttribute('aria-current','step');
    return li;
  }));
}
function saveProgress(manual=false) {
  if(diagnostic || !started)return;
  if(saveProtected && !manual)return;
  // A failed/corrupt load is preserved until an explicit manual save.
  if(saveProtected && !window.confirm('Substituir o progresso que não pôde ser carregado pela partida atual?'))return;
  if(life)progress.setLife(life.snapshot());
  const result=saveStore.save(player.snapshot(),progress.snapshot());
  const message=result.error || `Progresso salvo às ${new Date(result.save.savedAt).toLocaleTimeString('pt-BR')}`;
  document.getElementById('save-notice').textContent=message+' · P para salvar';
  xrHud?.setNotice(message);
  document.getElementById('pause-status').textContent=message;
  if(!result.error)saveProtected=false;
}
updateProgressUI();
document.getElementById('save-button').addEventListener('click',()=>saveProgress(true));
window.setInterval(()=>{if(player.isActive())saveProgress(false);},30000);
window.addEventListener('pagehide',()=>saveProgress(false));

const pauseScreen = document.getElementById("resume-button");
pauseScreen.addEventListener("click", () => player.requestLock());

// --- Interaction (lore panel) raycast, always from the center of the screen ---
const raycaster = new THREE.Raycaster();
raycaster.far = 3.4;
const screenCenter = new THREE.Vector2(0, 0);


const hitPoint = new THREE.Vector3();
function updateInteraction() {
  // Called right after renderer.render(), so the scene graph and camera
  // matrices are already current for this frame - no need to update them
  // again here (the world is static, and re-walking the whole graph every
  // frame just to raycast 10 planes was wasted CPU work).
  //
  // On a screen the ray leaves the centre of the view; in a headset it leaves
  // the pointing hand.
  if (xrHud?.menuOpen()) return;
  const hand = player.isPresenting() ? xr.pointer() : null;
  const aimed = player.isPresenting() ? Boolean(hand) : true;
  if (hand) raycaster.setFromXRController(hand);
  else raycaster.setFromCamera(screenCenter, camera);
  if (!aimed || !player.isActive() || hud.isLoreOpen()) {
    hud.setInteractVisible(false);
    lookedAt = null;
    xr.beam.scale.z = 1.2;
    xrHud?.setPrompt(null);
    return;
  }
  const hits = raycaster.intersectObjects(interactableMeshes.filter((m) => m.visible), false);
  const hit = hits[0];
  if (hit && crowdMeshes.has(hit.object)) {
    // A person: whoever that instance is this frame.
    const person = crowd.talkable.resolve(hit);
    lookedAt = person ? { person, prompt: () => `[E] falar com ${person.name}` } : null;
  } else {
    // A plaque behind a corridor wall must not be readable through that wall:
    // tested against the whole level it belongs to (its walls may have been
    // merged into one mesh elsewhere in the level, world/merge.js).
    let levelRoot = hit?.object;
    while (levelRoot?.parent && levelRoot.parent !== scene) levelRoot = levelRoot.parent;
    const front = hit ? raycaster.intersectObjects([levelRoot], true).find((h) => h.object.visible !== false && (h.object.material?.visible ?? true) || h.object === hit.object) : null;
    lookedAt = hit && front?.object === hit.object ? interactables.find((entry) => entry.mesh === hit.object) : null;
  }
  if (lookedAt?.relic && !lookedAt.prompt) lookedAt.prompt = () => "[E] pegar o objeto";
  hud.setInteractVisible(Boolean(lookedAt) && !hud.isLoreOpen());
  // What only the mystery's chapter makes sense of says no more than that.
  const idle = lookedAt?.unlock && !progress.completed().includes(lookedAt.unlock) && currentStep(progress.completed())?.unlock !== lookedAt.unlock;
  const label = (idle ? "[E] examinar" : lookedAt?.fix && life.event()?.kind !== lookedAt.fix ? "[E] olhar o quadro" : lookedAt?.prompt?.()) || "[E] examinar registro";
  document.getElementById("interact-prompt").textContent = label;
  if (lookedAt) hitPoint.copy(hit.point);
  xr.beam.scale.z = lookedAt ? hit.distance : 1.2;
  xr.beam.material.opacity = lookedAt ? 0.9 : 0.35;
  xrHud?.setPrompt(lookedAt ? label.replace(/^\[E\]\s*/, "Gatilho · ") : null, hitPoint);
}

// --- The headset's menu (Y or B) ---------------------------------------------
// Pause, save, comfort settings and travel, pointed at with the beam. The
// screen has the same travel list on its pause screen.
const prefs = (() => { try { return JSON.parse(localStorage.getItem("silo18.xr") || "{}"); } catch { return {}; } })();
function savePrefs() { try { localStorage.setItem("silo18.xr", JSON.stringify({ fast: player.isFastXR(), seated: player.isSeated(), free: freeMode })); } catch {} }
// Free exploration: no missions on screen, every department in the travel
// list, and any level by number. The journey's state is kept as it was.
let freeMode = Boolean(prefs.free);
function setFreeMode(on) {
  freeMode = Boolean(on);
  document.body.classList.toggle("free-mode", freeMode);
  document.getElementById("jump").hidden = !freeMode;
  document.getElementById("mode-button").textContent = freeMode ? "Modo: exploração livre" : "Modo: jornada";
  savePrefs();
  refreshTravelList();
}
player.setFastXR(Boolean(prefs.fast));
if (prefs.seated) player.setSeated(true);
let menuPage = "main", menuEntries = [], jumpTarget = 1;
function visitedPlaces() { return layout.stations.filter((s) => !s.generated && (freeMode || progress.hasVisited(s.id))); }
// Arrive on the place's own gallery, beside the landing, facing the ring.
function travelTo(st) {
  world.ensure(st.y, 40);
  // Whatever was being timed on the stair is void after a jump.
  if (activities.cancel()) showActivity("Entrega ou corrida cancelada: você não desceu pela escada.");
  hud.hideLore();
  xrHud?.hideRecord();
  player.teleport({ x: 19.5 * Math.cos(st.theta + 0.35), y: st.y, z: 19.5 * Math.sin(st.theta + 0.35), theta: st.theta, level: st.index, yaw: Math.PI / 2 - st.theta - 0.35 });
  vignette?.flash?.();
  const message = `Nível ${st.level} · ${st.name}`;
  xrHud?.setNotice(message);
  document.getElementById("save-notice").textContent = message;
  renderDirty = true;
}
function showMenu(page = "main") {
  menuPage = page;
  if (page === "jump") {
    const step = (d) => () => { jumpTarget = Math.max(1, Math.min(layout.stations.length, jumpTarget + d)); showMenu("jump"); };
    menuEntries = [
      { label: `Nível ${String(jumpTarget).padStart(3, "0")} · ir →`, action: () => { closeMenu(); travelTo(layout.stations[jumpTarget - 1]); } },
      { label: "−1", action: step(-1) }, { label: "+1", action: step(1) },
      { label: "−10", action: step(-10) }, { label: "+10", action: step(10) },
      { label: "−50", action: step(-50) }, { label: "+50", action: step(50) },
      { label: "Vão do Escavador ↓", action: () => { closeMenu(); travelToCavern(); } },
      { label: "← Voltar", action: () => showMenu("main") },
    ];
  } else if (page === "travel") {
    const places = visitedPlaces();
    menuEntries = [
      ...places.map((st) => ({ label: `${String(st.level).padStart(3, "0")}  ${st.name}`, action: () => { closeMenu(); travelTo(st); } })),
      { label: places.length ? "← Voltar" : "← Nenhum setor visitado ainda", action: () => showMenu("main") },
    ];
  } else {
    menuEntries = [
      { label: "Continuar", action: closeMenu },
      { label: `Mochila (${slotsUsed(life.bag())}/${BAG_SLOTS}) →`, action: () => openBag() },
      { label: freeMode ? "Ir para um setor →" : "Ir para um setor visitado →", action: () => showMenu("travel") },
      ...(freeMode ? [{ label: `Ir para o nível ${String(jumpTarget).padStart(3, "0")} →`, action: () => showMenu("jump") }] : []),
      { label: `Modo: ${freeMode ? "exploração livre" : "jornada"}`, action: () => { setFreeMode(!freeMode); updateProgressUI(); showMenu("main"); } },
      { label: "Salvar progresso", action: () => { saveProgress(true); closeMenu(); } },
      { label: `Velocidade: ${player.isFastXR() ? "rápida" : "normal"}`, action: () => { player.setFastXR(!player.isFastXR()); savePrefs(); showMenu("main"); } },
      { label: `Modo sentado: ${player.isSeated() ? "ligado" : "desligado"}`, action: () => { player.setSeated(!player.isSeated()); savePrefs(); showMenu("main"); } },
      { label: "Recalibrar altura (de pé)", action: () => { player.recalibrateHeight(); xrHud?.setNotice("Altura recalibrada"); closeMenu(); } },
      { label: "Sair do modo VR", action: () => { closeMenu(); xr.exit(); } },
    ];
  }
  xrHud?.openMenu(page === "travel" ? (freeMode ? "Setores" : "Setores visitados") : page === "jump" ? "Ir para o nível" : "Silo 18 · Pausa", menuEntries);
  player.setSuspended(true);
}
function closeMenu() {
  choices = null;
  hud.hideChoices();
  xrHud?.closeMenu();
  if (!hud.isLoreOpen()) player.setSuspended(false);
}
function chooseMenu() {
  const entry = menuEntries[xrHud?.menuHover() ?? -1];
  if (entry) { audio.interact(); entry.action(); }
}
function updateMenu() {
  if (!player.isPresenting()) return;
  if (xr.pollButtons().menu) {
    if (xrHud?.menuOpen()) closeMenu();
    else { hud.hideLore(); xrHud?.hideRecord(); showMenu("main"); }
  }
  if (!xrHud?.menuOpen()) return;
  const hand = xr.pointer();
  xrHud.setMenuHover(xrHud.menuHit(hand));
  xr.beam.scale.z = 1.1;
  xr.beam.material.opacity = 0.9;
}

// The same travel list on the screen's pause panel.
const travelSelect = document.getElementById("travel-select");
function refreshTravelList() {
  refreshLogbook();
  const places = visitedPlaces();
  travelSelect.innerHTML = places.length ? places.map((st) => `<option value="${st.index}">${String(st.level).padStart(3, "0")} · ${st.name}</option>`).join("") : "<option value=''>Nenhum setor visitado ainda</option>";
  document.getElementById("travel-button").disabled = !places.length;
}
// Free mode: any level by number, and the cavern under the last one.
function travelToCavern() {
  world.ensure(layout.places.vao.y, 60);
  const rope = layout.ladders.corda;
  activities.cancel();
  // At the foot of the rope, in the water.
  player.teleport({ ...rope.bottom, theta: layout.stations.at(-1).theta, yaw: rope.yaw + Math.PI });
  vignette?.flash?.();
  renderDirty = true;
}
document.getElementById("jump-button").addEventListener("click", () => {
  const n = Math.round(Number(document.getElementById("jump-level").value));
  if (!(n >= 1 && n <= layout.stations.length)) return;
  jumpTarget = n;
  travelTo(layout.stations[n - 1]);
  player.requestLock();
});
document.getElementById("jump-level").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") document.getElementById("jump-button").click(); });
document.getElementById("mode-button").addEventListener("click", () => { setFreeMode(!freeMode); updateProgressUI(); });

// --- Deliveries and the stair race (activities.js) ---------------------------
const activities = createActivities(progress.stats());

// --- Living in the silo (life.js) ---------------------------------------------
// The hour and the shift, hunger and energy, the backpack and the chest in
// room 28-A, the counters, the plant, the breakdowns. Off in diagnostic
// views; `?events=0` keeps the breakdowns away, `?time=HH` sets the hour and
// `?event=power|fans` starts one (both for testing).
const savedLife = progress.life();
life = createLife(savedLife || undefined);
if (!savedLife) {
  // A new life: two rations and three tokens to start, and whatever relics an
  // older save had already found, in the backpack.
  life.give("racao", 2);
  activities.earn(3);
  for (const id of progress.items()) life.force(`relic:${id}`);
  progress.setStats(activities.stats());
}
const eventsOn = !diagnostic && params.get("events") !== "0";
if (params.has("time")) { const h = Number(params.get("time")); if (Number.isFinite(h)) life.tick(((h - hourOf(life.clock()) + 24) % 24) / 24 * 1800, { needs: false, events: false }); }
if (params.has("event") && EVENTS[params.get("event")]) life.startEvent(params.get("event"));
refreshHome();
refreshEventProps();

// Choosing from a short list: the number keys on a screen, the beam in a
// headset (the menu). `options`: [{ label, action }]; an action returning
// true keeps the list open (it redraws it itself).
let choices = null;
function openChoices(title, lines, options) {
  choices = { title, lines, options: options.slice(0, 9) };
  hud.hideLore();
  xrHud?.hideRecord();
  if (player.isPresenting()) {
    menuEntries = [...choices.options.map((o) => ({ label: o.label, action: () => runChoice(o) })), { label: "← Fechar", action: closeChoices }];
    xrHud?.openMenu(title, menuEntries);
  } else hud.showChoices(title, lines, choices.options.map((o) => o.label));
  player.setSuspended(true);
}
function runChoice(option) {
  audio.interact();
  if (!option.action()) closeChoices();
}
function closeChoices() {
  choices = null;
  hud.hideChoices();
  if (player.isPresenting()) xrHud?.closeMenu();
  if (!hud.isLoreOpen()) player.setSuspended(false);
}
function notify(text) {
  document.getElementById("save-notice").textContent = text;
  xrHud?.setNotice(text);
}
const tokens = () => activities.stats().tokens;
const spend = (n) => { const ok = activities.spend(n); if (ok) progress.setStats(activities.stats()); return ok; };
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const label = (id, n) => `${itemName(id, RELICS)}${n > 1 ? ` ×${n}` : ""}`;

function openShop(id) {
  const shop = SHOPS[id];
  const open = shopOpen(shop, life.hour());
  openChoices(shop.name, [
    open ? `Você tem ${plural(tokens(), "ficha")} de carregador. Mochila: ${slotsUsed(life.bag())}/${BAG_SLOTS}.` : `Fechado. Abre às ${String(shop.open[0]).padStart(2, "0")}:00.`,
  ], open ? shop.stock.map(([item, price]) => ({
    label: `${ITEMS[item].name} · ${plural(price, "ficha")}`,
    action: () => {
      const result = life.buy(id, item, spend);
      notify(result.error || `Comprou: ${result.item.name}.`);
      saveProgress(false);
      openShop(id);
      return true;
    },
  })) : []);
}

function describeItem(id) {
  if (isRelic(id)) return RELICS.find((r) => `relic:${r.id}` === id)?.text || [];
  const item = ITEMS[id];
  if (item.kind === "food") return [`Mata a fome (+${item.food})${item.energy ? `, dá energia (+${item.energy})` : ""}.`];
  if (item.kind === "seed") return ["Plante no canteiro do seu quarto, no 28-A."];
  if (item.kind === "decor") return ["Para o seu quarto: guarde no baú do 28-A e ele fica no lugar."];
  if (id === "pilha") return ["Recarrega a lanterna (F, ou X/A no óculos)."];
  return [];
}
function openBag(page = 0) {
  const bag = life.bag();
  const options = bag.slice(page * 7, page * 7 + 7).map(({ id, n }) => ({
    label: ITEMS[id]?.kind === "food" ? `Comer: ${label(id, n)}` : id === "pilha" ? `Trocar a pilha da lanterna (${label(id, n)})` : `Ver: ${label(id, n)}`,
    action: () => {
      if (ITEMS[id]?.kind === "food") {
        const item = life.eat(id);
        notify(`Você comeu: ${item.name}.`);
        saveProgress(false);
        openBag(page);
        return true;
      }
      if (id === "pilha") { life.drop("pilha"); battery = 100; notify("Lanterna com pilha nova."); openBag(page); return true; }
      openText(itemName(id, RELICS), describeItem(id), hitPoint);
      return false;
    },
  }));
  if (bag.length > (page + 1) * 7) options.push({ label: "Mais →", action: () => { openBag(page + 1); return true; } });
  openChoices("Mochila", [
    `${slotsUsed(bag)}/${BAG_SLOTS} espaços · ${plural(tokens(), "ficha")} · lanterna ${Math.round(battery)}%`,
    bag.length ? "Guarde o que não precisa no baú do seu quarto (28-A)." : "Vazia.",
  ], options);
}
function openChest(page = 0) {
  const rows = [
    ...life.bag().map(({ id, n }) => ({ id, n, put: true })),
    ...life.chest().map(({ id, n }) => ({ id, n, put: false })),
  ];
  const options = rows.slice(page * 7, page * 7 + 7).map(({ id, n, put }) => ({
    label: put ? `Guardar: ${label(id, n)}` : `Pegar: ${label(id, n)}`,
    action: () => {
      const ok = put ? life.store(id, ITEMS[id]?.kind === "decor" ? 1 : n) : life.retrieve(id, 1);
      notify(ok ? (put ? `Guardado: ${itemName(id, RELICS)}.` : `Na mochila: ${itemName(id, RELICS)}.`) : "A mochila está cheia.");
      refreshHome();
      saveProgress(false);
      openChest(page);
      return true;
    },
  }));
  if (rows.length > (page + 1) * 7) options.push({ label: "Mais →", action: () => { openChest(page + 1); return true; } });
  openChoices("Baú · 28-A", [`Mochila ${slotsUsed(life.bag())}/${BAG_SLOTS}. O que é guardado aqui fica no quarto: as relíquias vão para a estante.`], options);
}
function openPlanter() {
  const plant = life.plant();
  if (!plant) {
    openChoices("Canteiro", ["Terra boa e uma lâmpada de cultivo. Falta semente."], life.has("semente") ? [{ label: "Plantar sementes de tomate", action: () => { life.sow(); notify("Sementes plantadas. Regue uma vez por dia."); refreshHome(); saveProgress(false); } }] : []);
    return;
  }
  if (plant.stage >= 3) {
    openChoices("Canteiro", ["Os tomates estão maduros."], [{ label: "Colher", action: () => { const n = life.harvest(); notify(`Colheu ${n} tomates: estão no baú.`); refreshHome(); saveProgress(false); } }]);
    return;
  }
  openChoices("Canteiro", [`O pé de tomate está no estágio ${plant.stage} de 3. Regue uma vez por dia (cada dia do silo dura meia hora de jogo).`], [{
    label: "Regar",
    action: () => { const stage = life.water(); notify(stage === null ? "Já foi regado hoje." : stage >= 3 ? "Regado. Os tomates amadureceram!" : "Regado. Volte amanhã."); refreshHome(); saveProgress(false); },
  }]);
}
function sleep() {
  if (life.event()) { notify("Não dá para dormir com o silo em pane."); return; }
  const fade = document.getElementById("sleep-fade");
  fade.hidden = false;
  requestAnimationFrame(() => fade.classList.add("on"));
  player.setSuspended(true);
  activities.cancel();
  setTimeout(() => {
    life.sleep();
    refreshEventProps();
    saveProgress(false);
    notify(`Você dormiu. ${clockText(life.clock())}, ${shiftOf(life.hour()).name.toLowerCase()}.`);
    fade.classList.remove("on");
    vignette?.flash?.();
    setTimeout(() => { fade.hidden = true; if (!hud.isLoreOpen() && !choices) player.setSuspended(false); }, 1100);
  }, 1300);
}
function useHome(entry) {
  if (entry.home === "bed") { openChoices("Cama", [`${clockText(life.clock())} · energia ${Math.round(life.energy())}%.`], [{ label: "Dormir até as 06:30", action: sleep }]); return; }
  if (entry.home === "chest") { openChest(); return; }
  if (entry.home === "planter") { openPlanter(); return; }
  if (entry.home === "stove") {
    openChoices("Fogareiro", ["Dois tomates fazem uma sopa caseira, que sustenta mais que qualquer ração."], [{ label: "Cozinhar sopa de tomate (2 tomates)", action: () => { notify(life.cook() ? "Sopa caseira pronta: está na mochila." : "Faltam tomates (ou espaço na mochila)."); saveProgress(false); } }]);
    return;
  }
  if (entry.home === "radio") { radioOn = !radioOn; notify(radioOn ? "Rádio ligado." : "Rádio desligado."); return; }
  if (entry.home === "shelf") {
    const kept = life.chest().filter((e) => isRelic(e.id));
    openText("Estante", kept.length ? kept.map((e) => `${itemName(e.id, RELICS)}.`) : ["Vazia. As relíquias guardadas no baú aparecem aqui."], hitPoint);
  }
}

// --- Breakdowns ---
function startedEvent(event) {
  const info = EVENTS[event.kind];
  showActivity(`${info.name.toUpperCase()} · ${info.fix}`, 12);
  activityEl.classList.add("late");
  audio.alarm();
  refreshEventProps();
}
function fixEvent(entry) {
  const reward = life.fixEvent(entry.fix);
  if (!reward) { openText(entry.fix === "power" ? "Quadro de energia" : "Quadro dos exaustores", ["Tudo em ordem. Os ponteiros estão no verde."], hitPoint); return; }
  activities.earn(reward);
  progress.setStats(activities.stats());
  if (entry.lever) { entry.lever.rotation.x = 0; entry.lever.updateMatrix(); }
  showActivity(`${EVENTS[entry.fix].name} resolvida por você · +${plural(reward, "ficha")}`, 8);
  refreshEventProps();
  saveProgress(false);
  audio.interact();
}
// A wheel turned by hand (js/xr/hands.js) or a quarter turn per [E].
function turnWheel(entry, delta) {
  entry.turned = (entry.turned || 0) + Math.abs(delta);
  entry.wheel.rotation.z += delta;
  entry.wheel.updateMatrix();
  if (entry.turned < Math.PI * 1.5) return;
  entry.turned = 0;
  if (entry.fix) fixEvent(entry);
  else if (entry.unlock === "hatch") openUnlock(entry);
}

// --- The mystery ---
function findClue(entry) {
  const clue = CLUES.find((c) => c.id === entry.clue);
  if (!progress.find(clue.id)) return;
  entry.visual.visible = entry.mesh.visible = false;
  const chapter = MYSTERY.find((m) => m.id === clue.chapter);
  const got = chapter.clues.filter((id) => progress.hasClue(id)).length;
  activities.earn(1);
  progress.setStats(activities.stats());
  openText(`Pista · ${clue.name}`, [...clue.text, `${got} de ${chapter.clues.length} pistas deste capítulo · +1 ficha.`], hitPoint);
  updateProgressUI();
  saveProgress(false);
  audio.interact();
}
const UNLOCK_IDLE = {
  radio: ["Comunicações", ["Só chiado nas faixas de sempre."]],
  register: ["Livros de chamada", ["Livros de chamada antigos, de turmas que já cresceram. Nada que você saiba procurar."]],
  hatch: ["O túnel selado", ["Uma porta de aço do tamanho de uma parede, cravada na rocha, o cabo do Limiar entrando por cima dela.", "Dizem que os túneis ligavam os silos. Este está soldado. O volante não cede."]],
};
function openUnlock(entry) {
  const step = currentStep(progress.completed());
  const done = progress.completed().includes(entry.unlock);
  if (!done && step?.unlock !== entry.unlock) { openText(...UNLOCK_IDLE[entry.unlock], hitPoint); return; }
  if (!done && entry.unlock === "radio" && !isNight(life.hour())) {
    openText("Comunicações", ["A faixa 18-B está muda agora. O diário fala em três da manhã.", `São ${clockText(life.clock()).split(" · ")[1]}. Volte entre 22:00 e 06:00 (dormir no seu quarto passa as horas).`], hitPoint);
    return;
  }
  const reveal = REVEALS[entry.unlock];
  openText(reveal.title, reveal.lines, hitPoint);
  if (!done && progress.complete(entry.unlock)) {
    activities.earn(3);
    progress.setStats(activities.stats());
    updateProgressUI();
    saveProgress(false);
    const next = currentStep(progress.completed());
    notify(next ? `Nova tarefa: ${next.title}` : "História concluída");
  }
  audio.interact();
}
// The clock deliveries and the race are timed by: it only runs while the game
// is being played, so a pause, the menu or the headset in standby does not
// count against a deadline.
let gameTime = 0;
const activityEl = document.getElementById("activity");
let activityText = "", noticeUntil = 0;
function showActivity(text, seconds = 5) {
  activityText = text;
  noticeUntil = gameTime + seconds;
  activityEl.textContent = text;
  activityEl.hidden = false;
  activityEl.classList.remove("late");
  xrHud?.setNotice(text);
}
function updateActivity() {
  const now = gameTime;
  const state = player.getState();
  const event = activities.tick(typeof state.level === "number" ? state.level : null, now);
  if (event) {
    progress.setStats(activities.stats());
    if (event.type === "delivered") showActivity(`Entrega feita no nível ${layout.stations[event.job.to].level} em ${clock(event.seconds)} · +${event.job.reward} ficha${event.job.reward > 1 ? "s" : ""}`, 7);
    else if (event.type === "late") { showActivity(`Entrega atrasada: ${event.job.cargo} não chegou ao nível ${layout.stations[event.job.to].level}.`, 7); activityEl.classList.add("late"); }
    else showActivity(`Corrida da escada: ${clock(event.seconds)}${event.best ? " · novo recorde!" : ""}`, 9);
    saveProgress(false);
    audio.interact();
  }
  const job = activities.job(), trial = activities.trial();
  let text = null;
  if (job) text = `ENTREGA · ${job.cargo} → nível ${layout.stations[job.to].level} · ${clock(job.deadline - now)}`;
  else if (trial) text = `CORRIDA DA ESCADA · 1 → 144 · ${clock(now - trial.started)}`;
  if (text) {
    if (text !== activityText) { activityText = text; activityEl.textContent = text; activityEl.hidden = false; xrHud?.setMission(text); }
  } else if (now > noticeUntil && !activityEl.hidden) { activityEl.hidden = true; activityText = ""; lastProgressUI = ""; updateProgressUI(); }
}
function refreshLogbook() {
  const stats = progress.stats(), authored = layout.stations.filter((s) => !s.generated);
  const snap = progress.snapshot();
  const rows = [
    ["Registros lidos", `${snap.records.length}/${authored.length}`],
    ["Relíquias", `${snap.items.length}/${RELICS.length}`],
    ["Setores visitados", `${authored.filter((s) => progress.hasVisited(s.id)).length}/${authored.length}`],
    ["Entregas", `${stats.deliveries}${stats.late ? ` · ${stats.late} atrasadas` : ""}`],
    ["Fichas de carregador", String(stats.tokens)],
    ["Corrida da escada", stats.bestDescent === null ? "—" : clock(stats.bestDescent)],
  ];
  document.getElementById("logbook").innerHTML = `<div class="head">Caderneta</div>` + rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join("");
}

document.getElementById("travel-button").addEventListener("click", () => {
  const st = layout.stations[Number(travelSelect.value)];
  if (!st || travelSelect.value === "") return;
  travelTo(st);
  player.requestLock();
});

// Any text held up to read: a record, what someone says, a relic.
function openText(title, lines, anchor) {
  hud.showText(title, lines);
  xrHud?.showRecord(title, lines, anchor);
  player.setSuspended(true);
}

// The one action in the game: [E] on a keyboard, the trigger on a controller.
function interact() {
  if (!player.isActive()) return;
  if (choices && !player.isPresenting()) { closeChoices(); return; }
  if (hud.isLoreOpen()) {
    hud.hideLore();
    xrHud?.hideRecord();
    player.setSuspended(false);
    return;
  }
  // On a ladder [E] does nothing but W and S: the ends step off by themselves.
  if (player.isClimbing()) return;
  if (lookedAt?.ladder) {
    player.startClimb(layout.ladders[lookedAt.ladder], lookedAt.end);
    notify(player.isPresenting() ? "Agarre os degraus com a empunhadura e puxe" : "W sobe · S desce");
    audio.interact();
    return;
  }
  if (lookedAt?.shop) { openShop(lookedAt.shop); audio.interact(); return; }
  if (lookedAt?.home) { useHome(lookedAt); audio.interact(); return; }
  if (lookedAt?.clue) { findClue(lookedAt); return; }
  if (lookedAt?.fix) {
    if (lookedAt.wheel && life.event()?.kind === "fans") { turnWheel(lookedAt, Math.PI / 2); audio.interact(); return; }
    if (lookedAt.lever && life.event()?.kind === "power") { lookedAt.lever.rotation.x = -0.9; lookedAt.lever.updateMatrix(); }
    fixEvent(lookedAt);
    return;
  }
  if (lookedAt?.unlock) {
    // The hatch's wheel turns a quarter at a time, once the chapter asks for it.
    if (lookedAt.unlock === "hatch" && !progress.completed().includes("hatch") && currentStep(progress.completed())?.unlock === "hatch") { turnWheel(lookedAt, Math.PI / 2); audio.interact(); return; }
    openUnlock(lookedAt);
    return;
  }
  // Talking: the journey's people move it on; everyone else just talks.
  if (lookedAt?.person) {
    const person = lookedAt.person;
    const said = person.character ? talkTo(person.character, progress.completed()) : { title: person.name, lines: [person.line || "..."] };
    openText(said.title, said.lines, hitPoint);
    if (said.complete && progress.complete(said.complete)) {
      updateProgressUI();
      saveProgress(false);
      const next = currentStep(progress.completed());
      const message = next ? `Nova tarefa: ${next.title}` : "Jornada concluída";
      document.getElementById('save-notice').textContent = message;
      xrHud?.setNotice(message);
    }
    person.wait = 4;
    audio.interact();
    return;
  }
  // A porters' board: a delivery against the clock, down or up the stair.
  if (lookedAt?.jobBoard) {
    const now = gameTime;
    const current = activities.job();
    if (current) {
      openText("Entrega em andamento", [`Leve ${current.cargo} ao nível ${layout.stations[current.to].level}.`, `Faltam ${clock(current.deadline - now)}. Pela escada: viajar pelo menu cancela a entrega.`], hitPoint);
      return;
    }
    const job = activities.takeJob(makeJob(lookedAt.station.index, layout.stations.length), now);
    const to = layout.stations[job.to];
    openText(`Entrega · ${job.cargo}`, [`Do nível ${lookedAt.station.level} ao nível ${to.level}${to.generated ? "" : ` (${to.name})`}.`, `Você tem ${clock(job.seconds)}. Chegue à galeria do nível pela escada.`, `Paga ${job.reward} ficha${job.reward > 1 ? "s" : ""} de carregador.`], hitPoint);
    audio.interact();
    return;
  }
  if (lookedAt?.trial) {
    activities.startTrial(gameTime);
    openText("Corrida da escada", ["Do nível 1 ao 144, pela escada, contra o relógio.", "O relógio já está correndo. Feche este aviso e desça.", `Recorde: ${progress.stats().bestDescent === null ? "nenhum ainda" : clock(progress.stats().bestDescent)}.`], hitPoint);
    audio.interact();
    return;
  }
  if (lookedAt?.relic) {
    const relic = RELICS.find((r) => r.id === lookedAt.relic);
    if (progress.take(relic.id)) {
      life.force(`relic:${relic.id}`);
      lookedAt.visual.visible = false;
      lookedAt.mesh.visible = false;
      openText(`Relíquia · ${relic.name}`, [...relic.text, `${progress.items().length} de ${RELICS.length} relíquias encontradas.`], hitPoint);
      updateProgressUI();
      saveProgress(false);
      audio.interact();
    }
    return;
  }
  if (lookedAt?.action) {
    if(!lookedAt.action(player.getState())) {
      document.getElementById('save-notice').textContent='Afaste-se da passagem para mover a porta.';
      xrHud?.setNotice('Afaste-se da passagem para mover a porta.');
      return;
    }
    progress.door(lookedAt.id,lookedAt.getOpen());saveProgress(false);audio.interact();
    return;
  }
  if (lookedAt) {
    hud.showLore(lookedAt.station);
    xrHud?.showRecord(`${lookedAt.station.name} · Nível ${lookedAt.station.level}`, lookedAt.station.lore, hitPoint);
    if(progress.read(lookedAt.station.id)){updateProgressUI();saveProgress(false);}
    player.setSuspended(true);
    audio.interact();
  }
}

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyP" && !e.repeat && started) { e.preventDefault(); saveProgress(true); }
  if (e.code === "KeyM" && !e.repeat && player.isActive()) audio.toggleMuted();
  if (e.code === "KeyE" && !e.repeat) interact();
  if (e.code === "KeyI" && !e.repeat && player.isActive() && !player.isPresenting()) { if (choices) closeChoices(); else if (!hud.isLoreOpen()) openBag(); }
  if (e.code === "KeyF" && !e.repeat && player.isActive()) toggleLantern();
  const digit = /^Digit([1-9])$/.exec(e.code);
  if (digit && choices && !e.repeat) { const option = choices.options[Number(digit[1]) - 1]; if (option) runChoice(option); }
});

window.addEventListener("silo:asset-ready", () => { renderDirty = true; });

window.addEventListener("resize", () => {
  // The headset owns the framebuffer while a session is running.
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  if (useBloom) bloom.setSize(window.innerWidth, window.innerHeight);
  renderDirty = true;
});

const topY = layout.stations[0].y;
const bottomY = layout.stations[layout.stations.length - 1].y;
const tmpColor = new THREE.Color();
// Cool, like the concrete (CONCRETE in config.js). These were olive, and every
// level's haze and fill light drifted that way with them.
const hazeNeutral = new THREE.Color(0x40464c);
const lightNeutral = new THREE.Color(0xbfc5ca);

// --- The silo's light by the hour and in a breakdown --------------------------
let powerCut = 0, fanHaze = 0, lastGlow = 1;
const nightTint = new THREE.Color(0.8, 0.86, 1), redTint = new THREE.Color(1, 0.3, 0.24), lightTint = new THREE.Color();
const fans = () => world.animators.find((a) => a.id === "fans");
function applyAtmosphere(dt) {
  const hour = life.hour(), day = daylight(hour), event = life.event();
  powerCut += ((event?.kind === "power" ? 1 : 0) - powerCut) * Math.min(1, dt * (event?.kind === "power" ? 4 : 1.2));
  fanHaze += ((event?.kind === "fans" ? 1 : 0) - fanHaze) * Math.min(1, dt * 0.12);
  const night = (1 - day) / 0.5;
  lightTint.setRGB(1, 1, 1).lerp(nightTint, night * 0.7).lerp(redTint, powerCut);
  world.setLighting(day * (1 - 0.8 * powerCut), lightTint);
  ambient.intensity = 0.3 * (0.6 + 0.4 * day) * (1 - 0.55 * powerCut);
  hemi.intensity = 1.15 * (0.62 + 0.38 * day) * (1 - 0.6 * powerCut);
  // The fans stopped: the shaft's air thickens, slowly.
  scene.fog.near = 18 - 13 * fanHaze;
  scene.fog.far = 125 - 82 * fanHaze;
  const fan = fans();
  if (fan) fan.paused = event?.kind === "fans";
  const glow = 1 - 0.75 * powerCut;
  if (Math.abs(glow - lastGlow) > 0.01) { setGlowScale(glow); lastGlow = glow; }
  crowd?.setPresence(isNight(hour) ? 0.3 : 1);
  // The outside on the cafeteria's screen follows the same clock.
  SCREEN.time.value = performance.now() / 1000;
  SCREEN.day.value = Math.min(1, (day - 0.5) * 2 * 0.85 + 0.15);
  SCREEN.dusk.value = Math.max(0, 1 - Math.abs(hour - 20.5) / 1.5) + Math.max(0, 1 - Math.abs(hour - 6.3) / 1.2);
}

// --- The lantern: a spotlight in the hand (or on the head, on a screen) ----
// Made before the first frame, off: switching it on changes no shader.
const lantern = new THREE.SpotLight(0xfff0d6, 0, 24, 0.42, 0.55, 1.6);
lantern.position.set(0.12, -0.15, 0);
lantern.target.position.set(0, -0.6, -6);
camera.add(lantern, lantern.target);
let lanternOn = false, battery = 100, radioOn = false, darkHint = false;
function toggleLantern() {
  if (!lanternOn && battery <= 0) { notify("A lanterna está sem pilha. Compre pilhas no Bazar (68) ou na Mecânica (128)."); return; }
  lanternOn = !lanternOn;
  audio.click();
}
function placeLantern() {
  // In a headset it rides on the hand that is not pointing.
  const hand = player.isPresenting() ? xr.offHand() : camera;
  if (hand && lantern.parent !== hand) {
    hand.add(lantern, lantern.target);
    if (hand === camera) { lantern.position.set(0.12, -0.15, 0); lantern.target.position.set(0, -0.6, -6); }
    else { lantern.position.set(0, 0, -0.05); lantern.target.position.set(0, -2, -6); }
  }
}

// --- What the hands did in a headset (js/xr/hands.js) ----------------------
let hands = null, heldHand = null, heldCopy = null;
function handleHands(events) {
  for (const event of events) {
    if (event.type === "climb") { player.startClimb(event.ladder, event.end); notify("Puxe os degraus para baixo para subir"); }
    if (event.type === "twist") {
      const entry = event.entry;
      if (entry.fix && life.event()?.kind === entry.fix) turnWheel(entry, event.delta);
      else if (entry.unlock === "hatch" && currentStep(progress.completed())?.unlock === "hatch") turnWheel(entry, event.delta);
    }
    if (event.type === "grab") {
      // The thing itself in the hand, and what it says held over it.
      lookedAt = event.entry;
      event.entry.visual.getWorldPosition(hitPoint);
      heldCopy = new THREE.Mesh(event.entry.visual.geometry, event.entry.visual.material);
      heldCopy.scale.setScalar(1.4);
      heldCopy.position.set(0, 0.03, -0.06);
      event.grip.add(heldCopy);
      heldHand = event.grip;
      if (event.entry.relic) interact();
      else findClue(event.entry);
      xrHud?.holdRecord(event.grip);
    }
    if (event.type === "release") {
      heldCopy?.removeFromParent();
      heldCopy = null;
      heldHand = null;
      hud.hideLore();
      xrHud?.hideRecord();
      player.setSuspended(false);
    }
  }
}

// --- The hour and the needs on screen and on the wrist ----------------------
let lifeUiAt = 0;
function updateLifeHud() {
  if (gameTime - lifeUiAt < 0.25 && lifeUiAt) return;
  lifeUiAt = gameTime || 0.001;
  const hour = life.hour(), event = life.event();
  const text = `${clockText(life.clock())} · ${shiftOf(hour).name}${event ? ` · ${EVENTS[event.kind].name.toUpperCase()}` : ""}`;
  hud.setClock(text);
  const needs = [
    { label: "Fome", value: life.hunger(), low: life.hunger() <= 20 },
    { label: "Energia", value: life.energy(), low: life.energy() <= 15 },
  ];
  if (lanternOn || battery < 100) needs.push({ label: "Pilha", value: battery, low: battery < 15 });
  hud.setNeeds(needs);
  xrHud?.setStatus(`${clockText(life.clock()).split(" · ")[1]}${freeMode ? "" : ` · F${Math.round(life.hunger())} E${Math.round(life.energy())}`}`);
}
function tickLife(dt, motion) {
  for (const event of life.tick(dt, { needs: !freeMode, sprinting: Boolean(motion.sprinting), events: eventsOn })) {
    if (event.type === "event-start") startedEvent(event.event);
    if (event.type === "event-end") { showActivity(`${EVENTS[event.event.kind].name}: os mecânicos resolveram.`, 6); refreshEventProps(); }
    if (event.type === "hungry") notify("Você está com fome: sem forças para correr. Coma algo (I · mochila).");
    if (event.type === "tired") notify("Você está exausto. Durma no seu quarto, no 28-A.");
  }
  if (lanternOn) {
    battery = Math.max(0, battery - dt * (100 / 480));
    if (battery === 0) { lanternOn = false; notify("A pilha da lanterna acabou."); }
  }
}

// --- What the silo sounds like where the player is (audio.js) -------------
const generatorY = layout.stations.find((st) => st.id === "gerador").y;
const homeRadio = new THREE.Vector3();
let radioObject = null;
function ambienceFor(state) {
  const event = life.event(), here = typeof state.level === "number" ? layout.stations[state.level] : null;
  const depth = (topY - state.y) / (topY - bottomY);
  let radio = 0;
  if (radioOn) {
    radioObject ||= scene.getObjectByName("home-radio");
    if (radioObject?.visible) { radioObject.getWorldPosition(homeRadio); radio = Math.max(0, 1 - homeRadio.distanceTo(eye) / 14); }
  }
  return {
    depth: Math.min(1, Math.max(0, depth)),
    generator: Math.max(0, 1 - Math.abs(state.y - generatorY) / 70) * (event?.kind === "power" ? 0.25 : 1),
    fans: event?.kind === "fans" ? 0 : Math.max(0, 1 - Math.abs(state.y - generatorY) / 30),
    crowd: here && !here.generated ? (isNight(life.hour()) ? 0.25 : 1) : here ? 0.35 : 0.15,
    stair: state.level === null,
    cavern: typeof state.level === "string",
    night: isNight(life.hour()),
    alarm: Boolean(event),
    radio,
  };
}

// --- ?perf=1: frame rate and draw calls, on screen and on the wrist ---------
const perfOn = params.get("perf") === "1";
const perfEl = document.getElementById("perf");
let perfFrames = 0, perfSince = performance.now();
if (perfOn) { renderer.info.autoReset = false; perfEl.hidden = false; }
function updatePerf() {
  perfFrames++;
  const now = performance.now();
  if (now - perfSince < 1000) return;
  const fps = (perfFrames * 1000) / (now - perfSince);
  perfFrames = 0;
  perfSince = now;
  const { calls, triangles } = renderer.info.render;
  const text = `${fps.toFixed(0)} fps · ${calls} calls · ${(triangles / 1000).toFixed(0)}k tris`;
  perfEl.textContent = `${text}\n${renderer.info.programs?.length ?? "?"} programs · ${world.progress().done}/${world.progress().total} built`;
  xrHud?.setNotice(text);
}

const buildProgressEl = document.getElementById("build-progress");
function showBuildProgress() {
  const { done, total } = world.progress();
  buildProgressEl.hidden = done >= total;
  buildProgressEl.textContent = `Montando o silo · ${Math.floor((done / total) * 100)}%`;
}

let lastTime = performance.now();
let frameCount = 0;
const eye = new THREE.Vector3();
// Driven by renderer.setAnimationLoop rather than requestAnimationFrame: inside
// a headset session the frames come from the device, not from the window.
function animate() {
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const presenting = renderer.xr.isPresenting;
  // The rest of the silo, a few milliseconds a frame, nearest first. Less
  // in a headset, where a missed frame is felt.
  if (!world.isComplete() && frameCount >= 2) {
    world.step(player.getState().y, presenting ? 4 : 10);
    showBuildProgress();
  }
  // For the browser checks (tools/*.cjs): the whole silo is built.
  if (world.isComplete() && document.body.dataset.world !== "complete") document.body.dataset.world = "complete";
  if (!player.isActive() && !presenting && !renderDirty && frameCount >= 8) return;
  renderDirty = false;
  if (perfOn) renderer.info.reset();
  // The hands first: a grip on a rung moves the body this frame.
  if (presenting && started) {
    hands ||= createHands({ xr, player, layout });
    if (!xrHud?.menuOpen()) handleHands(hands.update(interactables, { blocked: (hud.isLoreOpen() && !heldHand) || Boolean(choices) }));
  }
  const motion = player.update(dt);
  const playing = player.isActive() && !xrHud?.menuOpen();
  if (playing) gameTime += dt;
  if (started && playing && !diagnostic) tickLife(dt, motion);
  applyAtmosphere(dt);
  placeLantern();
  lantern.intensity = lanternOn ? 32 : 0;
  updateLifeHud();
  const state = player.getState();
  // World position, not camera.position: in a headset that is only the
  // head's offset inside the rig.
  world.update(camera.getWorldPosition(eye), dt);
  crowd?.update(state, eye, dt);
  dust?.update(eye, dt);
  // Wetter the deeper, and wettest in the cavern; the shaft's haze is the
  // well's, not the cavern's.
  const deep = (topY - state.y) / (topY - bottomY);
  drips?.update(eye, state.y, state.level === "vao" || state.level === "andaime" ? 1 : Math.max(0, (deep - 0.55) / 0.45) * 0.6, dt);
  haze?.update(eye, dt, typeof state.level === "string" ? 0 : 1);
  if (presenting) vignette?.update(motion.travel || 0, dt);
  if(started && !diagnostic) {
    let changed=false;
    if(state.level===0 && Math.hypot(state.x,state.z)>=16) changed=progress.complete('gallery') || changed;
    const a=(layout.stations[0].wingRotation||0)+WING_OFFSETS[0];
    const x=state.x*Math.cos(a)+state.z*Math.sin(a),z=-state.x*Math.sin(a)+state.z*Math.cos(a);
    // Within a few metres of the screen on the cafeteria's far wall.
    const far=WORLD.landingR+WORLD.corridorLen+layout.stations[0].roomDepth;
    if(state.level===0 && x>far-7 && Math.abs(z)<6)changed=progress.complete('screen') || changed;
    if(changed){updateProgressUI();saveProgress(false);}
    // Every department stood in joins the travel list.
    const here = state.level !== null ? layout.stations[state.level] : null;
    if (here && !here.generated && progress.visit(here.id)) saveProgress(false);
    // The hidden store on 148 is unlit (rooms.js "access"): say so once.
    const down = layout.ladders.alcapao;
    if (!darkHint && down && state.level === down.top.level && Math.hypot(state.x - down.top.x, state.z - down.top.z) < 6 && !lanternOn) {
      darkHint = true;
      notify(player.isPresenting() ? "Está escuro. X ou A acende a lanterna." : "Está escuro. F acende a lanterna.");
    }
  }
  updateMenu();
  if (started) updateActivity();

  const info = describeLocation(layout, state.theta, state.level);
  const labels = hud.setLocation(info);
  if (labels) xrHud?.setLevel(labels);
  hud.setDepth((topY - state.y) / (topY - bottomY));

  // The zone fog colours double as the background/haze, so they get lifted
  // a little - at their raw values the depths turn into a black hole.
  const ease = viewpoint || !player.isActive() ? 1 : 1 - Math.exp(-dt * 4); // screenshots shouldn't wait for the colour fade
  tmpColor.set(info.fog).lerp(hazeNeutral, 0.65);
  scene.fog.color.lerp(tmpColor, ease);
  tmpColor.set(info.light).lerp(lightNeutral, 0.75);
  ambient.color.lerp(tmpColor, ease);
  hemi.color.lerp(tmpColor, ease);
  tmpColor.set(info.fog).multiplyScalar(0.5);
  hemi.groundColor.lerp(tmpColor, ease);

  if (wantStats) renderer.info.reset();
  // Post-processing renders to an offscreen target, which a headset session
  // cannot display; there the scene goes straight to the device, and bloom is
  // far beyond a mobile GPU's budget at that resolution anyway.
  if (presenting) {
    xrHud?.update(xr.offHand());
    renderer.render(scene, camera);
  } else composer.render();
  updateInteraction();
  audio.setAmbience(ambienceFor(state));
  if (perfOn) updatePerf();
  frameCount++;
  if (wantStats && frameCount === 8) {
    let objects = 0;
    scene.traverse(() => objects++);
    console.log(
      `[silo] build=${buildMs.toFixed(0)}ms objects=${objects} calls=${renderer.info.render.calls} ` +
        `tris=${renderer.info.render.triangles} textures=${renderer.info.memory.textures}`
    );
  }
}

renderer.setAnimationLoop(animate);

// Module exports support browser regression checks without a global debug API.
export { player, hud, layout, camera, renderer, scene, progress, world, quality, rig, xr, xrHud, life, activities, refreshMystery, refreshHome };
