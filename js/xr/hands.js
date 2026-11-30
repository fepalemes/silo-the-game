// What the hands do in a headset besides pointing (js/xr/session.js): the
// grip squeezed near something takes hold of it.
//
//   a ladder's rungs   climb it hand over hand (player.js climbs)
//   a relic or a paper pick it up and hold it to read; let go to put it away
//   a valve wheel      turn it by twisting the wrist (the trigger, pointed
//                      at it, does too)
//
// The grip anywhere else still runs, as before. Nothing here knows the
// game's rules: it reports what the hands did and js/main.js decides.
import * as THREE from "three";

const REACH = 0.42, RUNG_REACH = 0.55;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _up = new THREE.Vector3(), _c = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createHands({ xr, player, layout }) {
  // Per hand id: what it holds { kind, entry }, its last height (climbing)
  // and its last twist angle (a wheel).
  const state = new Map();
  const of = (id) => { if (!state.has(id)) state.set(id, { holding: null, lastY: null, lastAngle: null, squeezed: false }); return state.get(id); };

  // Nearest of `entries` whose visual (or target) is within `reach` of `at`.
  function nearest(entries, at, reach) {
    let best = null, bestD = reach;
    for (const entry of entries) {
      const object = entry.visual || entry.mesh;
      if (!object.visible || (entry.visual && !entry.mesh.visible)) continue;
      object.getWorldPosition(_c);
      const d = _c.distanceTo(at);
      if (d < bestD) { best = entry; bestD = d; }
    }
    return best;
  }
  // The ladder whose rungs pass within reach of `at`, and its nearer end.
  function ladderNear(at) {
    for (const ladder of Object.values(layout.ladders || {})) {
      const d = Math.hypot(at.x - ladder.rungs.x, at.z - ladder.rungs.z);
      if (d < RUNG_REACH && at.y > ladder.bottom.y - 0.2 && at.y < ladder.top.y + 1.4) {
        return { ladder, end: at.y - ladder.bottom.y < (ladder.top.y - ladder.bottom.y) / 2 ? "bottom" : "top" };
      }
    }
    return null;
  }
  // The angle of the hand's "up" round the wheel's axis.
  function twistAngle(grip, wheel) {
    wheel.getWorldDirection(_n);
    _u.set(0, 1, 0);
    if (Math.abs(_u.dot(_n)) > 0.9) _u.set(1, 0, 0);
    _u.addScaledVector(_n, -_u.dot(_n)).normalize();
    _v.crossVectors(_n, _u);
    grip.getWorldQuaternion(_q);
    _up.set(0, 1, 0).applyQuaternion(_q);
    return Math.atan2(_up.dot(_v), _up.dot(_u));
  }

  // One frame. `entries`: the interactables. Returns what happened.
  function update(entries, { blocked = false } = {}) {
    const events = [];
    let pull = 0;
    const hands = xr.hands();
    const grabbable = entries.filter((e) => e.relic || e.clue);
    const wheels = entries.filter((e) => e.wheel);
    for (const hand of hands) {
      const s = of(hand.id);
      hand.grip.getWorldPosition(_p);
      const pressed = hand.squeeze && !s.squeezed, released = !hand.squeeze && s.squeezed;
      s.squeezed = hand.squeeze;
      if (released && s.holding) {
        if (s.holding.kind === "item") events.push({ type: "release", hand: hand.id, entry: s.holding.entry });
        s.holding = null;
        s.lastY = s.lastAngle = null;
        xr.setGrabbing(hand.id, false);
      }
      if (pressed && !s.holding && !blocked) {
        const ladder = player.isClimbing() ? null : ladderNear(_p);
        const item = nearest(grabbable, _p, REACH);
        const wheel = nearest(wheels, _p, 0.6);
        // Already on a ladder: any squeeze takes a rung.
        if (player.isClimbing()) s.holding = { kind: "rung" };
        else if (ladder) {
          s.holding = { kind: "rung" };
          events.push({ type: "climb", ladder: ladder.ladder, end: ladder.end });
        } else if (item) {
          s.holding = { kind: "item", entry: item };
          events.push({ type: "grab", hand: hand.id, entry: item, grip: hand.grip });
        } else if (wheel) {
          s.holding = { kind: "wheel", entry: wheel };
          s.lastAngle = twistAngle(hand.grip, wheel.wheel);
        }
        if (s.holding) xr.setGrabbing(hand.id, true);
      }
      if (s.holding?.kind === "rung") {
        const y = hand.grip.position.y;
        // The hands hold the same ladder: whichever moved most moved the body.
        if (s.lastY !== null && player.isClimbing() && Math.abs(s.lastY - y) > Math.abs(pull)) pull = s.lastY - y;
        s.lastY = y;
      }
      if (s.holding?.kind === "wheel") {
        const a = twistAngle(hand.grip, s.holding.entry.wheel);
        const delta = wrap(a - s.lastAngle);
        s.lastAngle = a;
        if (Math.abs(delta) > 1e-3) events.push({ type: "twist", entry: s.holding.entry, delta });
      }
    }
    xr.setClimbPull(pull);
    return events;
  }

  // Lets go of everything (a teleport, the session ending).
  function reset() {
    for (const [id, s] of state) { s.holding = null; s.lastY = s.lastAngle = null; xr.setGrabbing(id, false); }
    xr.setClimbPull(0);
  }
  const holding = (id) => state.get(id)?.holding || null;
  return { update, reset, holding };
}
