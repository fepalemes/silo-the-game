// The silo's sound, all synthesized with WebAudio (no audio files):
//
//   drone      the low mechanical hum everywhere, deeper further down
//   generator  a heavy 50Hz hum with harmonics, loud near level 144
//   fans       the exhaust fans' beating whoosh on 144
//   crowd      a murmur of voices where people are, quieter at night
//   cavern     the deep rumble down by the digging machine, and drips
//   alarm      a two-tone siren while the silo is in a breakdown
//   radio      a little tune from the radio in the player's room
//
// plus footsteps (with an echo on the stair) and the interaction blips.
// main.js calls setAmbience() each frame with where the player is; every
// layer only glides towards its new level, so nothing ever clicks.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false, paused = true;
  let layers = null, echo = null;

  function noiseBuffer(duration, colour = 1) {
    const size = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < size; i++) {
      // colour < 1 browns the noise: deeper, softer.
      last = last * (1 - colour) + (Math.random() * 2 - 1) * colour;
      data[i] = colour < 1 ? last * (1 / Math.sqrt(colour)) * 0.5 : last;
    }
    return buffer;
  }
  function loopNoise(colour = 1) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3, colour);
    src.loop = true;
    src.start();
    return src;
  }
  const gainNode = (value = 0, to = master) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
  const filterNode = (type, frequency, Q = 1) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = Q; return f; };
  const osc = (type, frequency) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.start(); return o; };

  function startLayers() {
    // The drone (as before): two close sines through a breathing low-pass.
    const drone = gainNode(0.12);
    const droneFilter = filterNode("lowpass", 300);
    droneFilter.connect(drone);
    const d1 = osc("sine", 55), d2 = osc("sine", 58);
    d1.connect(droneFilter);
    d2.connect(droneFilter);
    const lfo = osc("sine", 0.07), lfoGain = gainNode(120, droneFilter.frequency);
    lfo.connect(lfoGain);

    // The generator: a sawtooth hum and its harmonics, filtered dark.
    const generator = gainNode(0);
    const genFilter = filterNode("lowpass", 420, 2);
    genFilter.connect(generator);
    for (const [f, type] of [[50, "sawtooth"], [100, "square"], [150, "sine"]]) {
      const g = gainNode(f === 50 ? 0.5 : 0.18, genFilter);
      osc(type, f).connect(g);
    }

    // The fans: noise through a band-pass, its loudness beating with the blades.
    const fans = gainNode(0);
    const fansFilter = filterNode("bandpass", 520, 0.7);
    fansFilter.connect(fans);
    const fansBeat = gainNode(0.6, fansFilter);
    loopNoise().connect(fansBeat);
    const beat = osc("sine", 3.2), beatDepth = gainNode(0.35, fansBeat.gain);
    beat.connect(beatDepth);

    // The crowd: bands of noise wandering in pitch and loudness, a murmur.
    const crowd = gainNode(0);
    for (let k = 0; k < 3; k++) {
      const f = filterNode("bandpass", 300 + k * 260, 6);
      const g = gainNode(0.5, crowd);
      f.connect(g);
      loopNoise().connect(f);
      const wander = osc("sine", 0.35 + k * 0.23), depth = gainNode(120, f.frequency);
      wander.connect(depth);
      const swell = osc("sine", 0.9 + k * 0.37), swellDepth = gainNode(0.4, g.gain);
      swell.connect(swellDepth);
    }

    // The cavern: a deep brown rumble.
    const cavern = gainNode(0);
    const rumble = filterNode("lowpass", 90, 1);
    rumble.connect(cavern);
    loopNoise(0.02).connect(rumble);

    // The alarm: two tones taking turns, through a gain that pulses.
    const alarm = gainNode(0);
    const siren = osc("triangle", 660), sirenSwap = osc("square", 0.8), sirenDepth = gainNode(110, siren.frequency);
    sirenSwap.connect(sirenDepth);
    siren.connect(alarm);

    // The radio: a small music box (scheduled in setAmbience).
    const radio = gainNode(0);
    const radioTone = filterNode("lowpass", 1800, 0.8);
    radioTone.connect(radio);

    layers = { drone, droneFilter, generator, fans, crowd, cavern, alarm, radio, radioTone, nextNote: 0, note: 0, nextDrip: 0 };

    // The stair's echo: footsteps there also go through a long decay.
    echo = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = ir.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    }
    echo.buffer = ir;
    echo.connect(gainNode(0.35));
  }

  function ensureContext() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startLayers();
    }
    if (ctx.state === "suspended") ctx.resume();
  }

  function footstep(onStair = false, wet = false) {
    if (!ctx) return;
    if (wet) {
      // Wading: a slosh of brighter noise, and a drop or two after it.
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(0.22);
      const filter = filterNode("bandpass", 900 + Math.random() * 500, 0.8);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
      setTimeout(() => blip(1600 + Math.random() * 600, 900, 0.08, 0.04), 120);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.08);
    const filter = filterNode("bandpass", 160 + Math.random() * 80, 1.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    // Metal treads in a concrete shaft: the step rings on.
    if (onStair && echo) gain.connect(echo);
    src.start();
  }

  function blip(from, to, length = 0.18, level = 0.25, type = "sine") {
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + length * 0.5);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
    o.connect(gain);
    gain.connect(master);
    o.start();
    o.stop(ctx.currentTime + length + 0.02);
  }
  const interact = () => blip(660, 880);
  const click = () => blip(1400, 900, 0.05, 0.15, "square");
  // A breakdown begins: three falling tones over the siren.
  function alarm() { for (let k = 0; k < 3; k++) setTimeout(() => blip(900, 420, 0.4, 0.22, "sawtooth"), k * 450); }

  // Glides one layer's gain towards `value` over about a second.
  const glide = (node, value, time = 0.8) => node.gain.setTargetAtTime(value, ctx.currentTime, time / 3);
  const RADIO_TUNE = [392, 440, 494, 587, 494, 440, 392, 330, 349, 392, 440, 392, 330, 294, 330, 392];
  function setAmbience(a) {
    if (!ctx || !layers) return;
    const L = layers;
    glide(L.drone, 0.1 + a.depth * 0.06);
    L.droneFilter.frequency.setTargetAtTime(300 - a.depth * 140, ctx.currentTime, 1);
    glide(L.generator, 0.22 * a.generator);
    glide(L.fans, 0.09 * a.fans, 1.5);
    glide(L.crowd, 0.05 * a.crowd);
    glide(L.cavern, a.cavern ? 0.5 : 0, 1.5);
    glide(L.alarm, a.alarm ? 0.025 : 0, 0.4);
    glide(L.radio, 0.16 * a.radio, 0.3);
    // The radio's tune, a note at a time, while there is anyone to hear it.
    if (a.radio > 0.01 && ctx.currentTime >= L.nextNote) {
      const f = RADIO_TUNE[L.note++ % RADIO_TUNE.length];
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
      o.connect(g);
      g.connect(L.radioTone);
      o.start();
      o.stop(ctx.currentTime + 0.45);
      L.nextNote = ctx.currentTime + (L.note % 4 === 0 ? 0.6 : 0.3);
    }
    // Water dripping, the deeper the more often.
    if (ctx.currentTime >= L.nextDrip) {
      if (a.depth > 0.55 || a.cavern) blip(1800 + Math.random() * 900, 700, 0.12, 0.05 + (a.cavern ? 0.05 : 0));
      L.nextDrip = ctx.currentTime + (a.cavern ? 1.2 : 4) + Math.random() * 4;
    }
  }

  function setPaused(value) {
    paused = value;
    if (master) master.gain.setTargetAtTime(paused || muted ? 0 : 0.5, ctx.currentTime, 0.15);
  }
  return { ensureContext, footstep, interact, click, alarm, setAmbience, setPaused, toggleMuted: () => { muted = !muted; setPaused(paused); } };
}
