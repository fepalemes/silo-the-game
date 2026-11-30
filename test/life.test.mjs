// Living in the silo (js/life.js): the hour, the needs, the backpack and the
// chest, the counters, sleep, the plant, the breakdowns, and the save.
import assert from 'node:assert/strict';
import { BAG_SLOTS, DAY, EVENTS, NEEDS, SHOPS, clockText, createLife, daylight, dayOf, emptyLife, hourOf, isNight, shiftOf, slotsUsed, untilMorning, validLife } from '../js/life.js';
import { createProgress, createSaveStore } from '../js/progress.js';
import { buildLayout } from '../js/config.js';

// The hour: a day is half an hour of play, starting at 07:00.
assert.equal(hourOf(0), 7);
assert.equal(clockText(0), 'Dia 1 · 07:00');
assert.equal(dayOf(DAY * (17 / 24)), 2, 'midnight starts day 2');
assert(isNight(23) && isNight(3) && !isNight(12));
assert.equal(shiftOf(9).id, 'manha'); assert.equal(shiftOf(15).id, 'tarde'); assert.equal(shiftOf(2).id, 'noite');
assert.equal(daylight(12), 1); assert.equal(daylight(2), 0.5);
assert(daylight(21.5) < 1 && daylight(21.5) > 0.5, 'dusk in between');
assert(Math.abs(hourOf(DAY * (23.5 / 24)) - 6.5) < 1e-9 && Math.abs(untilMorning(0) - DAY * (23.5 / 24)) < 1e-6, 'from 07:00 the next morning is 23.5 hours on');

// Needs run down with play, faster running, and are only ever an inconvenience.
{
  const life = createLife(undefined, { rand: () => 0.99 });
  const events = [];
  for (let t = 0; t < DAY * 2; t += 1) events.push(...life.tick(1, { needs: true, events: false }));
  assert.equal(life.hunger(), 0); assert.equal(life.energy(), 0);
  assert(events.some((e) => e.type === 'hungry') && events.some((e) => e.type === 'tired'), 'running low is announced');
  assert(!life.canSprint() && life.pace() < 1, 'hungry and tired: no running, slower');
  const free = createLife();
  free.tick(DAY, { needs: false, events: false });
  assert.equal(free.hunger(), emptyLife().hunger, 'nobody gets hungry in free exploration');
  const run = createLife(), walk = createLife();
  run.tick(100, { sprinting: true, events: false }); walk.tick(100, { events: false });
  assert(run.energy() < walk.energy(), 'running tires faster');
}

// The backpack, eating, the chest.
{
  const life = createLife();
  assert(life.give('pao', 5) && life.give('pao') && slotsUsed(life.bag()) === 2, 'stacks of five');
  assert(!life.give('bogus'), 'only known things');
  for (let k = 0; k < BAG_SLOTS - 2; k++) assert(life.give('radio'), 'a radio is a slot of its own');
  assert(!life.give('pilha'), 'a full backpack takes nothing more');
  life.force('relic:livro');
  assert(life.where('relic:livro') === 'bag', 'a relic found is never refused');
  const before = life.hunger();
  assert.equal(life.eat('pao').name, 'Pão de soja');
  assert(life.hunger() > before || life.hunger() === 100);
  assert(!life.eat('radio'), 'not everything is food');
  assert(life.store('relic:livro') && life.where('relic:livro') === 'room', 'a relic goes to the chest');
  assert(life.store('radio') && life.decor().includes('radio') && life.inRoom('radio'), 'the radio goes on the table');
  assert(life.retrieve('relic:livro') && life.where('relic:livro') === 'bag');
}

// The counters: open hours, tokens, room in the backpack.
{
  const life = createLife();
  let tokens = 2;
  const spend = (n) => (tokens >= n ? ((tokens -= n), true) : false);
  assert.equal(life.buy('refeitorio', 'sopa', spend).price, 2);
  assert(life.buy('refeitorio', 'sopa', spend).error.startsWith('Custa'), 'no tokens, no soup');
  assert(life.buy('refeitorio', 'pilha', spend).error, 'only what that counter sells');
  life.tick(DAY * (16 / 24), { needs: false, events: false });
  assert(isNight(life.hour()) && life.buy('bazar', 'pao', () => true).error.startsWith('Fechado'), 'the market closes at night');
  assert(!life.buy('mecanica', 'cha', () => true).error, 'the canteen of the mechanics never closes');
  assert(Object.values(SHOPS).every((s) => s.stock.length), 'every counter sells something');
}

// Sleep, the plant, cooking.
{
  const life = createLife();
  life.tick(DAY * (15 / 24), { events: false });
  life.sleep();
  assert(Math.abs(life.hour() - 6.5) < 1e-6 && life.energy() === 100, 'sleep is until 06:30, rested');
  assert(!life.sow(), 'no seeds, no plant');
  life.give('semente');
  assert(life.sow() && life.plant().stage === 0);
  assert.equal(life.water(), 1); assert.equal(life.water(), null, 'once a day');
  for (let d = 0; d < 2; d++) { life.tick(DAY, { needs: false, events: false }); life.water(); }
  assert.equal(life.harvest(), 3, 'three days watered, three tomatoes');
  assert(life.chest().some((e) => e.id === 'tomate' && e.n === 3), 'into the chest');
  assert(life.cook() && life.has('caseira'), 'two tomatoes make a soup');
}

// Breakdowns: they come, they are fixed, or they end on their own.
{
  const life = createLife(undefined, { rand: () => 0 });
  let started = null;
  for (let t = 0; t < 2000 && !started; t += 1) started = life.tick(1, { needs: false }).find((e) => e.type === 'event-start');
  assert(started && life.event().kind === 'power', 'a breakdown comes after a while');
  assert.equal(life.fixEvent('fans'), 0, 'not that one');
  assert.equal(life.fixEvent('power'), EVENTS.power.reward, 'fixed for a reward');
  life.startEvent('fans');
  const ends = []; for (let t = 0; t < EVENTS.fans.lasts + 2; t++) ends.push(...life.tick(1, { needs: false, events: false }));
  assert(ends.some((e) => e.type === 'event-end') && !life.event(), 'or the mechanics fix it');
  const quiet = createLife(undefined, { rand: () => 0 });
  for (let t = 0; t < 3000; t++) assert(!quiet.tick(1, { events: false }).length || true);
  assert(!quiet.event(), '?events=0: none at all');
}

// Saved with the progress; an old save without it still loads.
{
  const layout = buildLayout(), data = new Map(), storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const store = createSaveStore(() => storage, layout, 'test');
  const p = { x: 3, y: 0, z: 0, theta: 0, level: null, yaw: 0, pitch: 0 };
  const life = createLife(); life.give('pao', 2); life.give('semente'); life.sow();
  const progress = createProgress(); progress.setLife(life.snapshot());
  assert(store.save(p, progress.snapshot()).save);
  const back = createLife(createProgress(store.load().save.progress).life());
  assert.deepEqual(back.snapshot(), life.snapshot(), 'the life round-trips');
  assert(validLife(undefined) && validLife(emptyLife()), 'none, or a fresh one, is valid');
  assert(!validLife({ ...emptyLife(), hunger: 140 }) && !validLife({ ...emptyLife(), bag: [{ id: 'bogus', n: 1 }] }) && !validLife({ ...emptyLife(), decor: ['pao'] }), 'a broken one is not');
  assert(store.save(p, { ...progress.snapshot(), life: { ...emptyLife(), energy: -1 } }).error, 'and is refused');
  assert(NEEDS.weak > 0);
}
console.log('LIFE TESTS PASSED: the hour and the shifts, hunger and energy, the backpack and the chest, the counters, sleep, the plant, cooking, breakdowns, the save');
