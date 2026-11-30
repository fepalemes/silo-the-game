// The journey, in a real page: people are there, the sheriff can be talked to
// and moves the journey on, a relic can be picked up and stays picked up.
//
//   node tools/journey-check.cjs      (server running; BASE to point elsewhere)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE || 'http://localhost:8080';

(async () => {
 const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
 try {
 const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
 const errors = [];
 page.on('pageerror', (e) => errors.push(e.message));
 await page.goto(`${BASE}/?bloom=0`);
 await page.waitForFunction(() => !document.getElementById('start-button').disabled, null, { timeout: 180000 });
 await page.waitForFunction(() => document.body.dataset.world === 'complete', null, { timeout: 240000, polling: 250 });
 await page.click('#start-button');
 await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 30000 });
 // Moved about through the game's own modules, as the other checks do.
 const frames = (n) => page.evaluate((n) => new Promise((resolve) => { let k = 0; const step = () => (++k >= n ? resolve() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);

 // The first steps done, standing in the sheriff's station facing the sheriff.
 const setup = await page.evaluate(async () => {
  const { progress, player, layout } = await import('/js/main.js');
  progress.complete('gallery'); progress.complete('screen'); progress.read('topo');
  const st = layout.stations[0];
  const spot = st.npcSpots.find((s) => s.character === 'xerife');
  // Two metres in front of him, looking at his chest.
  const x = spot.x + Math.sin(spot.yaw) * 2, z = spot.z + Math.cos(spot.yaw) * 2;
  player.teleport({ x, y: st.y, z, theta: st.theta, level: 0, yaw: Math.atan2(-(spot.x - x), -(spot.z - z)), pitch: -0.05 });
  return { spot, step: (await import('/js/quests.js')).currentStep(progress.completed()).id };
 });
 assert.equal(setup.step, 'sheriff', 'after the first steps the sheriff is next');
 await frames(6);
 const crowd = await page.evaluate(async () => (await import('/js/main.js')).scene.getObjectByName('crowd-torso').count);
 assert(crowd > 5, `people are about (${crowd})`);
 await page.waitForFunction(() => /falar com Xerife/.test(document.getElementById('interact-prompt').textContent) && !document.getElementById('interact-prompt').hidden, null, { timeout: 30000 });
 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => !document.getElementById('lore-panel').hidden);
 const talk = await page.evaluate(async () => ({
  title: document.getElementById('lore-title').textContent,
  step: (await import('/js/quests.js')).currentStep((await import('/js/main.js')).progress.completed()).id,
  mission: document.getElementById('mission-summary').textContent,
 }));
 assert(/Xerife/.test(talk.title), 'the sheriff speaks');
 assert.equal(talk.step, 'pouch', 'and sends the player down to the deputy station');
 assert(/malote/.test(talk.mission), `the mission panel follows (${talk.mission})`);
 await page.screenshot({ path: 'shots/journey-sheriff.png' });
 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => document.getElementById('lore-panel').hidden);

 // A relic: the book in the Pact's archive, on level 39.
 const relic = await page.evaluate(async () => {
  const { world, player, layout } = await import('/js/main.js');
  const THREE = await import('three');
  const entry = world.interactables.find((e) => e.relic === 'livro');
  const at = entry.mesh.getWorldPosition(new THREE.Vector3());
  const st = layout.stations.find((s) => s.id === 'judicial');
  // Back along the room's axis from the book, at the reading table's chair.
  const toward = Math.atan2(at.z, at.x), x = at.x - Math.cos(toward) * 1.4, z = at.z - Math.sin(toward) * 1.4;
  player.teleport({ x, y: st.y, z, theta: st.theta, level: st.index, yaw: Math.atan2(-(at.x - x), -(at.z - z)), pitch: Math.atan2(at.y - (st.y + 1.65), Math.hypot(at.x - x, at.z - z)) });
  return { x, z };
 });
 await frames(6);
 await page.waitForFunction(() => /pegar/.test(document.getElementById('interact-prompt').textContent) && !document.getElementById('interact-prompt').hidden, null, { timeout: 30000 });
 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => !document.getElementById('lore-panel').hidden);
 const taken = await page.evaluate(async () => ({ items: (await import('/js/main.js')).progress.items(), title: document.getElementById('lore-title').textContent }));
 assert.deepEqual(taken.items, ['livro'], 'the book is taken');
 assert(/Relíquia/.test(taken.title), 'and read');
 await page.screenshot({ path: 'shots/journey-relic.png' });

 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => document.getElementById('lore-panel').hidden);

 // Every level's arrival point (travel, "go to level N") is standable, props and all.
 const unstandable = await page.evaluate(async () => {
  const { layout } = await import('/js/main.js'); const { canStand } = await import('/js/collision.js');
  return layout.stations.filter((st) => !canStand(layout, { x: 19.5 * Math.cos(st.theta + 0.35), y: st.y, z: 19.5 * Math.sin(st.theta + 0.35), theta: st.theta, level: st.index })).map((s) => s.level);
 });
 assert.deepEqual(unstandable, [], 'every arrival point is clear');

 // A delivery from the board on level 1, carried to its level.
 const job = await page.evaluate(async () => {
  const { world, player, layout } = await import('/js/main.js');
  const board = world.interactables.find((e) => e.jobBoard && e.station.level === 1);
  const THREE = await import('three'); const at = board.mesh.getWorldPosition(new THREE.Vector3());
  const a = Math.atan2(at.z, at.x), x = 21 * Math.cos(a), z = 21 * Math.sin(a), st = layout.stations[0];
  player.teleport({ x, y: st.y, z, theta: st.theta, level: 0, yaw: Math.atan2(-(at.x - x), -(at.z - z)), pitch: 0 });
  return true;
 });
 await frames(4);
 await page.waitForFunction(() => /entrega/.test(document.getElementById('interact-prompt').textContent) && !document.getElementById('interact-prompt').hidden, null, { timeout: 30000 });
 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => !document.getElementById('lore-panel').hidden);
 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => /ENTREGA/.test(document.getElementById('activity').textContent), null, { timeout: 30000 });
 const to = await page.evaluate(async () => {
  const { player, layout } = await import('/js/main.js');
  const timer = document.getElementById('activity').textContent;
  const m = /nível (\d+)/.exec(timer); const st = layout.stations[Number(m[1]) - 1];
  player.teleport({ x: 19.5 * Math.cos(st.theta + 0.35), y: st.y, z: 19.5 * Math.sin(st.theta + 0.35), theta: st.theta, level: st.index });
  return { timer, level: st.level };
 });
 assert(/ENTREGA/.test(to.timer), `the clock shows (${to.timer})`);
 await page.waitForFunction(() => /Entrega feita/.test(document.getElementById('activity').textContent), null, { timeout: 30000 });
 assert.equal(await page.evaluate(async () => (await import('/js/main.js')).progress.stats().deliveries), 1, 'and it counts');

 // Aiming at something: stand at `at` (x, z, y, level) and look at the
 // interactable `pick` finds, as a player would before pressing E.
 const aim = (pick, at) => page.evaluate(async ({ pick, at }) => {
  const { world, player, layout } = await import('/js/main.js');
  const THREE = await import('three');
  const entry = world.interactables.find(new Function('e', `return ${pick}`));
  const p = entry.mesh.getWorldPosition(new THREE.Vector3());
  const stand = typeof at === 'string' ? new Function('layout', 'p', `return ${at}`)(layout, p) : at;
  const eye = { x: stand.x, y: stand.y + 1.65, z: stand.z };
  const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
  player.teleport({ ...stand, theta: stand.theta ?? layout.stations.at(-1).theta, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) });
  for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(r));
  return document.getElementById('interact-prompt').textContent;
 }, { pick, at });
 // Climbing: a held key, the player stepped through time until it lets go.
 const climb = (key) => page.evaluate(async (key) => {
  const { player } = await import('/js/main.js');
  window.dispatchEvent(new KeyboardEvent('keydown', { code: key }));
  let n = 0;
  for (; n < 2000 && player.isClimbing(); n++) player.update(0.05);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: key }));
  return { level: player.getState().level, y: player.getState().y, steps: n };
 }, key);

 // The way down to the digging machine (world/depths.js): the hole in the
 // floor of 148's dark store, the ladder to the scaffolding, the rope to
 // the water.
 const prompt = await aim(`e.ladder === 'alcapao' && e.end === 'top'`, `({ ...layout.ladders.alcapao.top })`);
 assert(/buraco/.test(prompt), `the hole in the store is found (${prompt})`);
 await page.keyboard.press('KeyE');
 assert(await page.evaluate(async () => (await import('/js/main.js')).player.isClimbing()), 'E takes the ladder');
 const scaffold = await climb('KeyS');
 assert.equal(scaffold.level, 'andaime', 'down the ladder onto the scaffolding');
 const onCatwalk = await page.evaluate(async () => {
  const { player, layout } = await import('/js/main.js'); const { resolveMove } = await import('/js/collision.js');
  const s = player.getState(), b = layout.ladders.alcapao.bearing, moved = resolveMove(layout, s, -Math.cos(b) * 0.6, -Math.sin(b) * 0.6);
  const off = resolveMove(layout, s, -Math.sin(b) * 3, Math.cos(b) * 3);
  return { along: Math.hypot(moved.x - s.x, moved.z - s.z), across: Math.hypot(off.x - s.x, off.z - s.z) };
 });
 assert(onCatwalk.along > 0.3 && onCatwalk.across < 2.2, `the catwalk is walked along, not off (${JSON.stringify(onCatwalk)})`);
 const ropePrompt = await aim(`e.ladder === 'corda' && e.end === 'top'`, `({ ...layout.ladders.corda.top })`);
 assert(/corda/.test(ropePrompt), `the rope is found (${ropePrompt})`);
 await page.keyboard.press('KeyE');
 const water = await climb('KeyS');
 assert.equal(water.level, 'vao', 'down the rope into the cavern');
 await frames(6);
 const below = await page.evaluate(async () => {
  const { player, layout } = await import('/js/main.js'); const { resolveMove } = await import('/js/collision.js');
  const s = player.getState(); const moved = resolveMove(layout, s, 0.5, 0.5);
  return { level: s.level, label: document.getElementById('level-name').textContent, moved: Math.hypot(moved.x - s.x, moved.z - s.z), y: s.y, last: layout.stations.at(-1).y };
 });
 assert(below.y < below.last - 40 && below.moved > 0.3, 'the cavern floor is walkable, far under the last level');
 assert(/ESCAVADOR/.test(below.label), `and the HUD says where (${below.label})`);
 // Saved down there, it comes back down there.
 await page.keyboard.press('KeyP');
 const savedLevel = await page.evaluate(() => JSON.parse(localStorage.getItem('silo18.progress.v1')).player.level);
 assert.equal(savedLevel, 'vao', 'a save in the cavern is accepted');
 // And back up the rope a little, which is quicker than it looks.
 await aim(`e.ladder === 'corda' && e.end === 'bottom'`, `({ ...layout.ladders.corda.bottom })`);
 await page.keyboard.press('KeyE');
 const up = await page.evaluate(async () => {
  const { player } = await import('/js/main.js');
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  for (let n = 0; n < 40; n++) player.update(0.05);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  const c = player.climbing(); player.teleport({ ...player.snapshot() });
  return c;
 });
 assert(up && up.h > 2, `W climbs the rope (${JSON.stringify(up)})`);

 // The mystery's last lock: the sealed tunnel answers, and stays shut.
 const sealed = await page.evaluate(async () => {
  const { progress, refreshMystery } = await import('/js/main.js');
  const { MYSTERY } = await import('/js/mystery.js');
  const { STEPS } = await import('/js/quests.js');
  for (const s of STEPS) { if (s.id === 'hatch') break; if (s.clues) s.clues.forEach((c) => progress.find(c)); else progress.complete(s.id); }
  refreshMystery();
  return MYSTERY.length;
 });
 assert.equal(sealed, 6, 'three chapters, a lock each');
 await aim(`e.unlock === 'hatch'`, `({ x: 51.4 * Math.cos(-0.0436), z: 51.4 * Math.sin(-0.0436), y: layout.places.vao.y, level: 'vao' })`);
 for (let k = 0; k < 6 && !(await page.locator('#lore-panel').isVisible()); k++) await page.keyboard.press('KeyE');
 const answer = await page.evaluate(async () => ({ text: document.getElementById('lore-body').textContent, done: (await import('/js/main.js')).progress.completed().includes('hatch') }));
 assert(answer.done && /Rute/.test(answer.text), 'turning the wheel, someone answers from the other side');
 await page.keyboard.press('KeyE');

 // Living in the silo: a counter, eating, a breakdown fixed, the lantern.
 const shop = await aim(`e.shop === 'refeitorio'`, `({ x: (Math.hypot(p.x, p.z) - 1.7) * Math.cos(Math.atan2(p.z, p.x)), z: (Math.hypot(p.x, p.z) - 1.7) * Math.sin(Math.atan2(p.z, p.x)), y: 0, level: 0, theta: 0 })`);
 assert(/comprar/.test(shop), `the cafeteria counter (${shop})`);
 await page.keyboard.press('KeyE');
 await page.waitForFunction(() => !document.getElementById('choice-panel').hidden);
 const bought = await page.evaluate(async () => { const { life } = await import('/js/main.js'); return life.bag().length; });
 await page.keyboard.press('Digit1');
 await page.waitForFunction((n) => import('/js/main.js').then((m) => m.life.bag().length >= n), bought);
 await page.keyboard.press('KeyE');
 await page.keyboard.press('KeyI');
 await page.waitForFunction(() => /Mochila/i.test(document.querySelector('#choice-panel .title').textContent));
 const hunger = await page.evaluate(async () => (await import('/js/main.js')).life.hunger());
 await page.keyboard.press('Digit1');
 assert(await page.evaluate(async (h) => (await import('/js/main.js')).life.hunger() >= h, hunger), 'eating from the backpack');
 await page.keyboard.press('KeyE');
 await page.evaluate(async () => { (await import('/js/main.js')).life.startEvent('power'); });
 await aim(`e.fix === 'power'`, `({ x: (Math.hypot(p.x, p.z) - 1.6) * Math.cos(Math.atan2(p.z, p.x)), z: (Math.hypot(p.x, p.z) - 1.6) * Math.sin(Math.atan2(p.z, p.x)), y: layout.stations[143].y, level: 143, theta: layout.stations[143].theta })`);
 const tokens = await page.evaluate(async () => (await import('/js/main.js')).progress.stats().tokens);
 await page.keyboard.press('KeyE');
 const fixed = await page.evaluate(async () => { const m = await import('/js/main.js'); return { event: m.life.event(), tokens: m.progress.stats().tokens }; });
 assert(!fixed.event && fixed.tokens > tokens, 'the lever brings the power back, for tokens');
 await page.keyboard.press('KeyF');
 await frames(3);
 const lit = await page.evaluate(async () => { const { scene } = await import('/js/main.js'); let on = false; scene.traverse((o) => { if (o.isSpotLight && !o.castShadow && o.intensity > 0) on = true; }); return on; });
 assert(lit, 'F lights the lantern');
 await page.keyboard.press('KeyF');

 // The fans on level 144's floor turn.
 const fan = await page.evaluate(async () => {
  const { scene, player, layout } = await import('/js/main.js');
  const st = layout.stations[143];
  player.teleport({ x: 19.5 * Math.cos(st.theta + 0.35), y: st.y, z: 19.5 * Math.sin(st.theta + 0.35), theta: st.theta, level: 143 });
  const f = scene.getObjectByName('exhaust-fan');
  const read = () => [f.rotation.y, f.matrixWorld.elements[0]];
  for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
  const a = read();
  for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
  return [a, read()];
 });
 assert(fan[0][0] !== fan[1][0] && fan[0][1] !== fan[1][1], 'the exhaust fans turn');

 await page.screenshot({ path: 'shots/journey-digger.png' });

 // Free mode: any level by number.
 await page.evaluate(() => document.exitPointerLock());
 await page.waitForFunction(() => !document.getElementById('pause-screen').hidden);
 await page.click('#mode-button');
 assert(!(await page.locator('#jump').isHidden()), 'free mode offers a level by number');
 await page.fill('#jump-level', '77');
 await page.click('#jump-button');
 await page.waitForFunction(async () => (await import('/js/main.js')).player.getState().level === 76, null, { timeout: 30000 });

 assert.deepEqual(errors, [], 'no runtime errors');
 console.log('JOURNEY CHECKS PASSED: people about, the sheriff talks and sends the player on, the mission panel follows, a relic is taken, every arrival point clear, a delivery made, the hole, the ladder, the scaffolding and the rope down to the machine, saving down there, the sealed tunnel answers, a counter, eating, a power cut fixed, the lantern, the fans turning, free mode by level number');
 } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
