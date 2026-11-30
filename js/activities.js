// Things to do between the journey's steps, all on the stair: porters'
// deliveries against the clock, and the race down from level 1 to 144. Plain
// functions and data, tested in Node (test/progress.test.mjs); js/main.js
// shows them and saves the tallies with the progress.

export const CARGO = ["peças de bomba", "rolos de tecido", "sacos de sementes", "fitas de dados", "remédios", "ferramentas", "filtros de água", "lâmpadas", "correspondência lacrada", "graxa"];

// Walking down the stair takes about fourteen seconds a level; running,
// eight. The clock allows a little more than running.
export const DELIVERY = { base: 25, perLevel: 10, near: 4, far: 26 };

export const timeFor = (levels) => DELIVERY.base + DELIVERY.perLevel * levels;

// A job from the board on level `from` (an index into layout.stations): to
// a level a few to a couple of dozen away, up or down, never off the ends.
export function makeJob(from, count, rand = Math.random) {
  const span = DELIVERY.near + Math.floor(rand() * (DELIVERY.far - DELIVERY.near + 1));
  let to = rand() < 0.65 ? from + span : from - span;
  if (to < 0 || to >= count) to = from + (to < 0 ? span : -span);
  to = Math.max(0, Math.min(count - 1, to));
  if (to === from) to = from + 1 < count ? from + 1 : from - 1;
  const levels = Math.abs(to - from);
  return { from, to, cargo: CARGO[Math.floor(rand() * CARGO.length)], seconds: timeFor(levels), reward: 1 + Math.floor(levels / 8) };
}

export const emptyStats = () => ({ deliveries: 0, late: 0, tokens: 0, bestDescent: null });

// Validates saved tallies: a save without them is fine, a malformed one is not.
export function validStats(stats) {
  if (stats === undefined) return true;
  if (!stats || typeof stats !== "object") return false;
  const n = (v) => Number.isFinite(v) && v >= 0;
  return n(stats.deliveries) && n(stats.late) && n(stats.tokens) && (stats.bestDescent === null || n(stats.bestDescent));
}

// The running activity, if any: one at a time. `now` in seconds.
export function createActivities(saved) {
  const stats = { ...emptyStats(), ...(saved || {}) };
  let job = null, trial = null;
  return {
    stats: () => ({ ...stats }),
    job: () => job,
    trial: () => trial,
    takeJob(next, now) { job = { ...next, started: now, deadline: now + next.seconds }; trial = null; return job; },
    startTrial(now) { trial = { started: now }; job = null; return trial; },
    // Tokens from elsewhere (a breakdown fixed, a clue) and spent at a counter.
    earn(n) { stats.tokens += n; },
    spend(n) { if (stats.tokens < n) return false; stats.tokens -= n; return true; },
    // A jump that skips the stair voids whatever was being timed on it.
    cancel() { const had = Boolean(job || trial); job = null; trial = null; return had; },
    // Called every frame with the level index the player stands on (or null
    // on the stair). Returns what happened, if anything.
    tick(level, now) {
      if (job) {
        if (level === job.to && now <= job.deadline) {
          stats.deliveries++;
          stats.tokens += job.reward;
          const done = { type: "delivered", job, seconds: now - job.started };
          job = null;
          return done;
        }
        if (now > job.deadline) {
          stats.late++;
          const lost = { type: "late", job };
          job = null;
          return lost;
        }
      }
      if (trial && level === 143) {
        const seconds = now - trial.started;
        const best = stats.bestDescent === null || seconds < stats.bestDescent;
        if (best) stats.bestDescent = seconds;
        trial = null;
        return { type: "descent", seconds, best };
      }
      return null;
    },
  };
}

export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
