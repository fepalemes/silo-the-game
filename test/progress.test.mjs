import assert from 'node:assert/strict';
import { createProgress, createSaveStore, SAVE_KEY } from '../js/progress.js';
import { buildLayout } from '../js/config.js';
const layout=buildLayout(),data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const store=createSaveStore(()=>storage,layout,'test');
const p={x:3,y:0,z:0,theta:0,level:null,yaw:1.2,pitch:-.4};
const progress=createProgress();
assert.equal(progress.complete('screen'),true);
assert.equal(progress.complete('screen'),false);
assert.equal(progress.read('topo'),true);
progress.complete('gallery');
assert.equal(progress.snapshot().completed.length,3);
assert(store.save(p,progress.snapshot()).save);
assert.deepEqual(store.load().save.player,p);
assert.deepEqual(createProgress(store.load().save.progress).snapshot(),progress.snapshot());
progress.door('apt-28-a',true);
assert(store.save(p,progress.snapshot()).save);
assert.equal(store.load().save.progress.doors['apt-28-a'],true);
assert(store.save(p,{...progress.snapshot(),doors:{invalid:true}}).error);
assert(store.save({...p,theta:-.2},progress.snapshot()).save,'top landing accepts negative bearing');
const valid=data.get(SAVE_KEY);
assert(store.save({...p,x:Infinity},progress.snapshot()).error);
assert.equal(data.get(SAVE_KEY),valid,'invalid write preserves previous save');
assert(createSaveStore(()=>storage,layout,'different').load().error);
assert.equal(data.get(SAVE_KEY),valid);
data.set(SAVE_KEY,'{bad');assert(store.load().error);assert.equal(data.get(SAVE_KEY),'{bad');
assert(createSaveStore(()=>{throw Error('denied')},layout,'test').load().error);
assert(createSaveStore(()=>({setItem(){throw Error('full')}}),layout,'test').save(p,progress.snapshot()).error);
// The journey: nobody skips ahead, relics found early count, and the chain
// runs from the sheriff to the bottom of the silo.
{
  const { talkTo, currentStep, hintFor, RELICS, STEPS: ALL } = await import('../js/quests.js');
  const run = createProgress();
  assert.equal(talkTo('delegada', run.completed()).complete, null, 'the delegate has nothing to take before the sheriff gives the pouch');
  for (const id of ['gallery', 'screen']) run.complete(id);
  run.read('topo');
  assert.equal(currentStep(run.completed()).id, 'sheriff', 'after the first steps the sheriff is next');
  run.take('livro');
  for (const who of ['xerife', 'delegada', 'chefe', 'engenheira']) {
    const said = talkTo(who, run.completed());
    assert(said.complete && said.lines.length, `${who} hands on the next part of the journey`);
    run.complete(said.complete);
  }
  assert.equal(currentStep(run.completed()).id, 'relics', 'then the relic hunt');
  assert(hintFor(currentStep(run.completed()), run.items()).startsWith('Faltam 4'), 'the hunt counts the relic found before it began');
  for (const r of RELICS) run.take(r.id);
  assert.equal(currentStep(run.completed()).id, 'vault', 'the fifth relic finishes the hunt on its own');
  run.complete(talkTo('tecnico', run.completed()).complete);
  run.read('limiar');
  assert.equal(currentStep(run.completed()).id, 'ch1', 'the record at the bottom ends the journey and opens the mystery');
  // The mystery (mystery.js): three clues open each chapter's lock.
  const { CLUES, MYSTERY } = await import('../js/mystery.js');
  assert(hintFor(currentStep(run.completed()), run.items(), run.clues()).startsWith('Faltam 3'), 'a chapter counts its clues');
  assert(!run.find('bogus') && run.find('escuta') && !run.find('escuta'), 'a clue is found once');
  for (const step of MYSTERY) {
    assert.equal(currentStep(run.completed()).id, step.id, `the mystery goes in order (${step.id})`);
    if (step.clues) for (const id of step.clues) run.find(id);
    else run.complete(step.id);
  }
  assert.equal(currentStep(run.completed()), null, 'the sealed tunnel ends the story');
  assert.equal(run.completed().length, ALL.length);
  assert.equal(CLUES.length, 9);
  assert(store.save(p, run.snapshot()).save && createProgress(store.load().save.progress).clues().length === 9, 'clues survive a save');
  assert(store.save(p, { ...run.snapshot(), clues: ['bogus'] }).error, 'an unknown clue is refused');
  assert(store.save(p, run.snapshot()).save && createProgress(store.load().save.progress).items().length === RELICS.length, 'relics survive a save');
  assert(store.save(p, { ...run.snapshot(), items: ['bogus'] }).error, 'an unknown relic is refused');
}
// Deliveries and the stair race.
{
  const { createActivities, makeJob, timeFor, validStats } = await import('../js/activities.js');
  let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) {
    const from = Math.floor(rand() * 148), job = makeJob(from, 148, rand);
    assert(job.to >= 0 && job.to < 148 && job.to !== from, `a delivery goes somewhere else on the stair (${from} -> ${job.to})`);
    assert(job.seconds === timeFor(Math.abs(job.to - from)) && job.reward >= 1);
  }
  const a = createActivities();
  a.takeJob({ from: 10, to: 20, cargo: 'graxa', seconds: 100, reward: 2 }, 0);
  assert.equal(a.tick(15, 50), null, 'passing other levels does nothing');
  assert.equal(a.tick(20, 60).type, 'delivered', 'arriving in time delivers');
  assert.deepEqual([a.stats().deliveries, a.stats().tokens], [1, 2]);
  a.takeJob({ from: 10, to: 20, cargo: 'graxa', seconds: 10, reward: 1 }, 100);
  assert.equal(a.tick(12, 111).type, 'late', 'too slow is late');
  a.startTrial(200);
  assert.equal(a.tick(143, 330).seconds, 130, 'the race ends on level 144');
  a.startTrial(400);
  assert(!a.tick(143, 600).best && a.stats().bestDescent === 130, 'a slower race keeps the record');
  a.takeJob({ from: 1, to: 2, cargo: 'x', seconds: 9, reward: 1 }, 0);
  assert(a.cancel() && !a.job(), 'a jump voids the delivery');
  assert(validStats(undefined) && validStats(a.stats()) && !validStats({ deliveries: -1 }), 'tallies validate');
  const saved = createProgress(); saved.setStats(a.stats());
  assert(store.save(p, saved.snapshot()).save && createProgress(store.load().save.progress).stats().bestDescent === 130, 'the record survives a save');
  const old = { ...saved.snapshot() }; delete old.stats; delete old.items; delete old.visited; delete old.clues;
  assert(store.save(p, old).save, 'a save from before the tallies, the clues and the life still loads');
}
console.log('PROGRESS TESTS PASSED: roundtrip, orientation, out-of-order objectives, corrupt/incompatible saves, denied storage, quota failure, the journey from the sheriff to the bottom, the mystery to the sealed tunnel, deliveries and the stair race');
