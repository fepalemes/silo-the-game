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

 // Down the cargo lift to the digging machine, walk a little, and back up.
 await page.evaluate(async () => {
  const { world, player } = await import('/js/main.js');
  player.teleport(world.interactables.find((e) => e.lift === 'down').to);
 });
 await frames(6);
 const below = await page.evaluate(async () => {
  const { player, layout } = await import('/js/main.js'); const { resolveMove } = await import('/js/collision.js');
  const s = player.getState(); const moved = resolveMove(layout, s, 0.5, 0.5);
  return { level: s.level, label: document.getElementById('level-name').textContent, moved: Math.hypot(moved.x - s.x, moved.z - s.z), y: s.y, last: layout.stations.at(-1).y };
 });
 assert.equal(below.level, 'vao', 'the lift takes the player to the cavern');
 assert(below.y < below.last - 40 && below.moved > 0.3, 'its floor is walkable, far under the last level');
 assert(/ESCAVADOR/.test(below.label), `and the HUD says where (${below.label})`);
 // Saved down there, it comes back down there.
 await page.keyboard.press('KeyP');
 const savedLevel = await page.evaluate(() => JSON.parse(localStorage.getItem('silo18.progress.v1')).player.level);
 assert.equal(savedLevel, 'vao', 'a save in the cavern is accepted');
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
 console.log('JOURNEY CHECKS PASSED: people about, the sheriff talks and sends the player on, the mission panel follows, a relic is taken, every arrival point clear, a delivery made, the lift to the digging machine, saving down there, the fans turning, free mode by level number');
 } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
