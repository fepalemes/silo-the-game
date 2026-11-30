// Living in the silo: the hour and the shift, hunger and tiredness, the
// backpack and the chest in the player's room, the shops, the tomato plant,
// and the breakdowns that now and then put the silo in the dark. Plain data
// and pure functions, tested in Node (test/life.test.mjs); js/main.js shows
// them, and saves `snapshot()` with the progress.
//
// Everything runs on the game clock (main.js `gameTime`), which only moves
// while the game is being played: a pause or the headset in standby is not
// time spent in the silo.

// --- The hour -----------------------------------------------------------------
// A silo day is half an hour of play. The day starts at 07:00.
export const DAY = 1800;
export const START_HOUR = 7;
const hours = (clock) => (clock / DAY) * 24 + START_HOUR;
export const hourOf = (clock) => ((hours(clock) % 24) + 24) % 24;
export const dayOf = (clock) => Math.floor(hours(clock) / 24) + 1;
export const isNight = (hour) => hour >= 22 || hour < 6;

export const SHIFTS = [
  { id: "manha", name: "Turno da manhã", from: 6, to: 14 },
  { id: "tarde", name: "Turno da tarde", from: 14, to: 22 },
  { id: "noite", name: "Turno da noite", from: 22, to: 6 },
];
export function shiftOf(hour) {
  return SHIFTS.find((s) => (s.from < s.to ? hour >= s.from && hour < s.to : hour >= s.from || hour < s.to));
}

export function clockText(clock) {
  const h = hourOf(clock), m = Math.floor((h % 1) * 60);
  return `Dia ${dayOf(clock)} · ${String(Math.floor(h)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// How lit the silo is: 1 by day, `NIGHT_LIGHT` at night, with an hour's dusk
// and dawn. The silo dims its lamps at night; it never goes dark.
export const NIGHT_LIGHT = 0.5;
export function daylight(hour) {
  const smooth = (t) => t * t * (3 - 2 * t);
  let day;
  if (hour >= 6 && hour < 21) day = hour < 7 ? smooth(hour - 6) : 1;
  else if (hour >= 21 && hour < 22) day = 1 - smooth(hour - 21);
  else day = 0;
  return NIGHT_LIGHT + (1 - NIGHT_LIGHT) * day;
}

// Seconds of game clock from `clock` to the next 06:30.
export function untilMorning(clock) {
  const h = hourOf(clock);
  const wait = h < 6.5 ? 6.5 - h : 24 - h + 6.5;
  return (wait / 24) * DAY;
}

// --- Things -------------------------------------------------------------------
// `food` and `energy` are what eating one gives back, out of 100.
export const ITEMS = {
  racao: { name: "Ração do refeitório", kind: "food", food: 30, stack: 5 },
  pao: { name: "Pão de soja", kind: "food", food: 20, stack: 5 },
  sopa: { name: "Sopa de cogumelos", kind: "food", food: 55, energy: 5, stack: 3 },
  cha: { name: "Chá de raiz", kind: "food", food: 5, energy: 25, stack: 5 },
  tomate: { name: "Tomate do canteiro", kind: "food", food: 15, energy: 5, stack: 6 },
  caseira: { name: "Sopa de tomate caseira", kind: "food", food: 70, energy: 15, stack: 3 },
  pilha: { name: "Pilha de lanterna", kind: "tool", stack: 6 },
  semente: { name: "Sementes de tomate", kind: "seed", stack: 5 },
  radio: { name: "Rádio de pilha", kind: "decor", stack: 1 },
  luminaria: { name: "Luminária de cabeceira", kind: "decor", stack: 1 },
};
// The relics (quests.js) travel in the backpack too, as `relic:<id>`.
export const isRelic = (id) => id.startsWith("relic:");
export const BAG_SLOTS = 10;
const stackOf = (id) => (isRelic(id) ? 1 : ITEMS[id]?.stack || 1);
const known = (id) => isRelic(id) || Boolean(ITEMS[id]);

// Slots a list of { id, n } uses.
export const slotsUsed = (list) => list.reduce((sum, { id, n }) => sum + Math.ceil(n / stackOf(id)), 0);

function addTo(list, id, n = 1) {
  const entry = list.find((e) => e.id === id);
  if (entry) entry.n += n;
  else list.push({ id, n });
}
function takeFrom(list, id, n = 1) {
  const entry = list.find((e) => e.id === id);
  if (!entry || entry.n < n) return false;
  entry.n -= n;
  if (entry.n === 0) list.splice(list.indexOf(entry), 1);
  return true;
}

// --- Shops ----------------------------------------------------------------------
// Each a counter on one level (station.js puts it on the gallery), open for
// part of the day, selling for porters' tokens.
export const SHOPS = {
  refeitorio: { station: "topo", name: "Balcão do refeitório", open: [6, 22], stock: [["racao", 1], ["sopa", 2], ["cha", 1]] },
  quitanda: { station: "residencial", name: "Quitanda do 28", open: [7, 21], stock: [["pao", 1], ["racao", 1], ["cha", 1]] },
  bazar: { station: "bazar", name: "Bazar do 68", open: [8, 20], stock: [["pao", 1], ["pilha", 2], ["semente", 3], ["luminaria", 6], ["radio", 8]] },
  mecanica: { station: "mecanica", name: "Cantina da Mecânica", open: [0, 24], stock: [["racao", 1], ["cha", 1], ["pilha", 2]] },
};
export const shopOpen = (shop, hour) => hour >= shop.open[0] && hour < shop.open[1];

// --- Needs ------------------------------------------------------------------------
// Out of 100. Hunger empties over about a day and a half of play, energy over
// a day; running tires twice as fast. Neither ever hurts the player: low,
// they only take away running (hunger) and some speed (energy).
export const NEEDS = { hunger: 100 / (DAY * 1.5), energy: 100 / (DAY * 1.05), sprint: 2, weak: 20, tired: 15 };

// --- The tomato plant in the player's room -------------------------------------
// Sown, then watered once a day; three watered days and it gives three tomatoes.
export const PLANT = { stages: 3, harvest: 3 };

// --- Breakdowns -----------------------------------------------------------------
// The power fails, or the exhaust fans on 144 stop. Fixed at the bottom of
// the silo for a reward, or by the mechanics on their own after a while.
export const EVENTS = {
  power: { name: "Queda de energia", fix: "Religue a alavanca no salão do Gerador, nível 144.", lasts: 300, reward: 4 },
  fans: { name: "Pane nos exaustores", fix: "Gire o volante do quadro dos exaustores, na galeria do 144.", lasts: 300, reward: 3 },
};
// Seconds of play between the end of one and the start of the next.
export const EVENT_GAP = [600, 1200];

export function emptyLife() {
  return { clock: 0, hunger: 85, energy: 90, bag: [], chest: [], plant: null, decor: [] };
}

// A saved life, or not one: a save without it is fine, a malformed one is not.
export function validLife(life) {
  if (life === undefined) return true;
  if (!life || typeof life !== "object") return false;
  const pct = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
  const list = (l) => Array.isArray(l) && l.every((e) => e && typeof e.id === "string" && known(e.id) && Number.isInteger(e.n) && e.n > 0);
  const plant = (p) => p === null || (p && Number.isInteger(p.stage) && p.stage >= 0 && p.stage <= PLANT.stages && Number.isInteger(p.watered));
  return Number.isFinite(life.clock) && life.clock >= 0 && pct(life.hunger) && pct(life.energy) && list(life.bag) && list(life.chest) && plant(life.plant) &&
    Array.isArray(life.decor) && life.decor.every((id) => ITEMS[id]?.kind === "decor");
}

export function createLife(saved, { rand = Math.random } = {}) {
  const state = { ...emptyLife(), ...(saved || {}) };
  state.bag = (state.bag || []).map((e) => ({ ...e }));
  state.chest = (state.chest || []).map((e) => ({ ...e }));
  state.plant = state.plant ? { ...state.plant } : null;
  state.decor = [...(state.decor || [])];
  // The breakdown under way, and when the next one comes. Not saved: a
  // reload starts with the silo running.
  let event = null;
  let nextEvent = state.clock + EVENT_GAP[0] * 0.5 + rand() * (EVENT_GAP[1] - EVENT_GAP[0]) * 0.5;

  const hour = () => hourOf(state.clock);
  const fits = (id, n = 1) => {
    const after = state.bag.map((e) => ({ ...e }));
    addTo(after, id, n);
    return slotsUsed(after) <= BAG_SLOTS;
  };

  return {
    snapshot: () => ({ clock: state.clock, hunger: state.hunger, energy: state.energy, bag: state.bag.map((e) => ({ ...e })), chest: state.chest.map((e) => ({ ...e })), plant: state.plant ? { ...state.plant } : null, decor: [...state.decor] }),
    clock: () => state.clock,
    hour,
    hunger: () => state.hunger,
    energy: () => state.energy,
    bag: () => state.bag.map((e) => ({ ...e })),
    chest: () => state.chest.map((e) => ({ ...e })),
    has: (id, n = 1) => (state.bag.find((e) => e.id === id)?.n || 0) >= n,
    inRoom: (id) => state.chest.some((e) => e.id === id) || state.decor.includes(id),
    decor: () => [...state.decor],
    plant: () => (state.plant ? { ...state.plant } : null),
    event: () => event,
    // Whether running is allowed, and how fast walking is, from the needs.
    canSprint: () => state.hunger > NEEDS.weak && state.energy > NEEDS.tired,
    pace: () => (state.energy > NEEDS.tired ? 1 : 0.8),

    // Called every frame with the seconds played. `needs` false in free
    // exploration, where nobody gets hungry. Returns what happened, if
    // anything: a breakdown starting or ending, a need running low.
    tick(dt, { needs = true, sprinting = false, events = true } = {}) {
      state.clock += dt;
      const out = [];
      if (needs) {
        const wasWeak = state.hunger <= NEEDS.weak, wasTired = state.energy <= NEEDS.tired;
        state.hunger = Math.max(0, state.hunger - NEEDS.hunger * dt);
        state.energy = Math.max(0, state.energy - NEEDS.energy * dt * (sprinting ? NEEDS.sprint : 1));
        if (!wasWeak && state.hunger <= NEEDS.weak) out.push({ type: "hungry" });
        if (!wasTired && state.energy <= NEEDS.tired) out.push({ type: "tired" });
      }
      if (event && state.clock >= event.until) {
        out.push({ type: "event-end", event, fixed: false });
        event = null;
        nextEvent = state.clock + EVENT_GAP[0] + rand() * (EVENT_GAP[1] - EVENT_GAP[0]);
      } else if (!event && events && state.clock >= nextEvent) {
        const kind = rand() < 0.55 ? "power" : "fans";
        event = { kind, started: state.clock, until: state.clock + EVENTS[kind].lasts };
        out.push({ type: "event-start", event });
      } else if (!events && !event) nextEvent = Math.max(nextEvent, state.clock + EVENT_GAP[0] * 0.5);
      return out;
    },
    // Starts one at once (tests, and the ?event= switch).
    startEvent(kind) { event = { kind, started: state.clock, until: state.clock + EVENTS[kind].lasts }; return event; },
    // The player fixed it. Returns the reward, or 0 if it was not this one.
    fixEvent(kind) {
      if (event?.kind !== kind) return 0;
      event = null;
      nextEvent = state.clock + EVENT_GAP[0] + rand() * (EVENT_GAP[1] - EVENT_GAP[0]);
      return EVENTS[kind].reward;
    },

    // --- The backpack and the chest ---
    fits,
    give(id, n = 1) { if (!known(id) || !fits(id, n)) return false; addTo(state.bag, id, n); return true; },
    // Something that must not be refused (a relic just found): over the
    // limit if need be, and the player sorts it out in their room.
    force(id) { addTo(state.bag, id, 1); },
    drop(id, n = 1) { return takeFrom(state.bag, id, n); },
    eat(id) {
      const item = ITEMS[id];
      if (item?.kind !== "food" || !takeFrom(state.bag, id)) return null;
      state.hunger = Math.min(100, state.hunger + (item.food || 0));
      state.energy = Math.min(100, state.energy + (item.energy || 0));
      return item;
    },
    store(id, n = 1) { if (!takeFrom(state.bag, id, n)) return false; if (ITEMS[id]?.kind === "decor") { if (!state.decor.includes(id)) state.decor.push(id); } else addTo(state.chest, id, n); return true; },
    retrieve(id, n = 1) { if (!fits(id, n) || !takeFrom(state.chest, id, n)) return false; addTo(state.bag, id, n); return true; },
    where(id) { if (state.bag.some((e) => e.id === id)) return "bag"; if (state.chest.some((e) => e.id === id)) return "room"; return null; },

    // --- Shops: `spend(n)` takes tokens and says whether it could.
    buy(shopId, id, spend) {
      const shop = SHOPS[shopId], line = shop?.stock.find(([item]) => item === id);
      if (!line) return { error: "Isto não se vende aqui." };
      if (!shopOpen(shop, hour())) return { error: `Fechado. Abre às ${String(shop.open[0]).padStart(2, "0")}:00.` };
      if (!fits(id)) return { error: "A mochila está cheia. Guarde algo no seu quarto." };
      if (!spend(line[1])) return { error: `Custa ${line[1]} ficha${line[1] > 1 ? "s" : ""}. Faça entregas de carregador para ganhar mais.` };
      addTo(state.bag, id, 1);
      return { item: ITEMS[id], price: line[1] };
    },

    // --- Sleep: to the next morning, rested, a little hungrier.
    sleep() {
      const slept = untilMorning(state.clock);
      state.clock += slept;
      state.energy = 100;
      state.hunger = Math.max(0, state.hunger - 15);
      if (event) { event = null; nextEvent = state.clock + EVENT_GAP[0]; }
      return slept;
    },

    // --- The plant ---
    sow() { if (state.plant || !takeFrom(state.bag, "semente")) return false; state.plant = { stage: 0, watered: -1 }; return true; },
    // Once a silo day. Returns the stage it reached, or null if already watered today.
    water() {
      if (!state.plant || state.plant.stage >= PLANT.stages) return null;
      const today = dayOf(state.clock);
      if (state.plant.watered === today) return null;
      state.plant.watered = today;
      state.plant.stage++;
      return state.plant.stage;
    },
    harvest() {
      if (!state.plant || state.plant.stage < PLANT.stages) return 0;
      state.plant = null;
      addTo(state.chest, "tomate", PLANT.harvest);
      return PLANT.harvest;
    },
    // Two tomatoes from the bag or the chest make a soup.
    cook() {
      const fromBag = state.bag.find((e) => e.id === "tomate")?.n || 0, fromChest = state.chest.find((e) => e.id === "tomate")?.n || 0;
      if (fromBag + fromChest < 2 || !fits("caseira")) return false;
      const a = Math.min(2, fromBag);
      if (a) takeFrom(state.bag, "tomate", a);
      if (2 - a) takeFrom(state.chest, "tomate", 2 - a);
      addTo(state.bag, "caseira", 1);
      return true;
    },
  };
}

// The name of whatever is in a slot, relics included (quests.js has theirs).
export function itemName(id, relics = []) {
  if (isRelic(id)) return relics.find((r) => `relic:${r.id}` === id)?.name || "Relíquia";
  return ITEMS[id]?.name || id;
}
