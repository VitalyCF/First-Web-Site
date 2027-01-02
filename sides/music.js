// Two arrangements share a clock, harmony, and rhythm section. The sound is
// generated locally, on the first play gesture. No samples or network calls.
export function createScore(onChange = () => {}) {
  const beat = 60 / 84;
  const chords = [
    [43, 50, 54, 57, 59, 62],
    [45, 52, 54, 59, 61, 64],
    [42, 49, 52, 57, 61, 64],
    [47, 54, 57, 61, 62, 66],
    [40, 47, 54, 55, 59, 62],
    [45, 52, 55, 59, 62, 66],
    [38, 45, 54, 57, 61, 64],
    [38, 45, 54, 57, 60, 64],
  ];
  // Pairs of sixteenth-note positions and MIDI pitches.
  const melody = [
    [2, 69, 6, 71, 8, 66, 14, 62],
    [2, 64, 5, 66, 8, 61],
    [0, 61, 3, 64, 6, 69, 10, 68],
    [0, 66, 7, 62, 10, 61],
    [2, 59, 6, 62, 8, 66, 14, 67],
    [2, 66, 6, 64, 10, 61, 14, 59],
    [0, 57, 6, 61, 10, 64],
    [4, 66, 7, 64, 11, 60, 14, 57],
    [2, 69, 6, 71, 8, 74, 11, 69],
    [0, 66, 6, 64, 9, 61, 14, 59],
    [0, 57, 3, 61, 7, 64, 10, 69],
    [0, 66, 6, 61, 10, 62],
    [0, 62, 4, 59, 7, 62, 10, 66],
    [0, 69, 6, 66, 8, 64, 14, 61],
    [0, 62, 7, 61, 10, 57],
    [2, 54, 6, 57, 10, 60, 14, 62],
  ];
  let ctx,
    output,
    mix,
    hiss,
    step = 0,
    next = 0,
    interval,
    release;
  let playing = false,
    side = 'A';

  function buffer(seconds, rate = 24000, channels = 1) {
    return ctx.createBuffer(channels, Math.round(seconds * rate), rate);
  }
  function gain(dest, level) {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(dest);
    return node;
  }
  const noise = () => Math.random() * 2 - 1;

  // A small bank of pitched samples, computed with decaying resonators.
  // Bell-like overtones on the keys, mellow plucks with a short nail attack.
  const bank = new Map();
  function sample(name, base) {
    const key = name + base;
    if (bank.has(key)) return bank.get(key);
    const guitar = name === 'guitar',
      bass = name === 'bass';
    const audio = buffer(bass ? 2 : 3.2);
    const a = audio.getChannelData(0),
      rate = audio.sampleRate;
    const partials = guitar
      ? [0.61, 0.33, 0.2, 0.11, 0.053, 0.05, 0.024, 0.021, 0.01, 0.012]
      : bass
        ? [0.72, 0.39, 0.2, 0.09, 0.04]
        : [0.74, 0.106, 0.12, 0.044, 0.022, 0.01, 0.024];
    const hz = 440 * 2 ** ((base - 69) / 12);
    partials.forEach((v, j) => {
      const n = j + 1;
      const freq = hz * n * (1 + n * n * (guitar ? 0.000025 : 0.000009));
      const speed = guitar ? 1.65 + j * 1.65 : bass ? 1.25 + 0.8 * j : 1.2 + j * j * 0.48;
      const decay = Math.exp(-speed / rate),
        angle = (2 * Math.PI * freq) / rate;
      const u = Math.cos(angle) * decay,
        w = Math.sin(angle) * decay;
      let x = v * Math.cos(j * 2.15),
        y = v * Math.sin(j * 2.15);
      const end = Math.min(a.length, (8 * rate) / speed);
      for (let i = 0; i < end; i++) {
        a[i] += y;
        const old = x;
        x = x * u - y * w;
        y = y * u + old * w;
      }
    });
    let pick = 0,
      brightness = 0.065;
    const attack = rate * (guitar ? 0.002 : 0.008);
    for (let i = 0; i < a.length; i++) {
      if (guitar && i < 1450) {
        pick = 0.68 * pick + 0.32 * noise();
        a[i] += pick * brightness;
        brightness *= 0.9968;
      }
      a[i] *= Math.min(i / attack, 1, (a.length - i) / 500);
    }
    bank.set(key, audio);
    return audio;
  }

  function startGraph() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    output = gain(ctx.destination, 0);
    const room = ctx.createConvolver();
    const response = buffer(0.83, ctx.sampleRate, 2);
    for (let channel = 0; channel < 2; channel++) {
      const data = response.getChannelData(channel);
      for (let i = Math.floor(ctx.sampleRate * 0.018); i < data.length; i++)
        data[i] = noise() * Math.exp((-6 * i) / data.length);
    }
    room.buffer = response;
    room.connect(gain(output, 0.23));
    const bus = gain(output, 0.82);
    bus.connect(room);
    mix = {
      keys: gain(bus, side === 'A' ? 1 : 0),
      guitar: gain(bus, side === 'B' ? 1 : 0),
      bass: gain(bus, side === 'A' ? 1 : 0.63),
      drums: gain(bus, 1),
    };

    hiss = buffer(4);
    const a = hiss.getChannelData(0);
    let dust = 0,
      low = 0;
    for (let i = 0; i < a.length; i++) {
      if (Math.random() < 0.00024) dust += 0.26 * noise();
      dust *= 0.81;
      low = 0.54 * low + 0.46 * noise();
      a[i] = 0.37 * low + dust * 2;
    }
    const vinyl = ctx.createBufferSource();
    vinyl.buffer = hiss;
    vinyl.loop = true;
    vinyl.connect(gain(output, 0.008));
    vinyl.start();
  }

  function note(name, pitch, at, level, length, pan = 0) {
    const base = Math.round(pitch / 6) * 6;
    const node = ctx.createBufferSource();
    node.buffer = sample(name, base);
    node.playbackRate.value = 2 ** ((pitch - base + 0.033 * noise()) / 12);
    const envelope = gain(mix[name], level * (1 + 0.055 * noise()));
    if (ctx.createStereoPanner && pan) {
      const position = ctx.createStereoPanner();
      position.pan.value = pan;
      node.connect(position).connect(envelope);
    } else node.connect(envelope);
    envelope.gain.setTargetAtTime(0, at + length, 0.044);
    node.start(at);
    node.stop(at + length + 0.24);
  }

  function brush(at, tone, level, length, end = tone) {
    const node = ctx.createBufferSource();
    node.buffer = hiss;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(tone, at);
    filter.frequency.exponentialRampToValueAtTime(end, at + length);
    filter.Q.value = 1.1;
    const env = gain(mix.drums, 0);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    node.connect(filter).connect(env);
    node.start(at, Math.random() * 3, length);
  }

  function drum(at, hz, level, length) {
    const node = ctx.createOscillator(),
      env = gain(mix.drums, 0);
    node.frequency.setValueAtTime(hz * 2.1, at);
    node.frequency.exponentialRampToValueAtTime(hz, at + 0.04);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    node.connect(env);
    node.start(at);
    node.stop(at + length);
  }

  function arrange(bar, i, t) {
    const c = chords[bar % 8];
    const off = (i % 4 === 2 ? 0.035 : 0) + 0.008 + noise() * 0.006;
    const at = t + off;
    if (i === 0 || i === 10) {
      for (let j = 2; j < 6; j++)
        note('keys', c[j], at + (j - 2) * 0.012, i ? 0.044 : 0.072, i ? 0.65 : 1.47, (j - 3.5) * 0.24);
    }
    if (i % 2 === 0) {
      const order = bar % 2 ? [0, 2, 4, 1, 3, 5, 2, 1] : [0, 3, 1, 4, 2, 1, 5, 3];
      const s = order[i / 2];
      note('guitar', c[s], at, s < 2 ? 0.174 : 0.113, 1.29, (s - 2) * 0.15);
      if (i === 0) note('guitar', c[3], at + 0.024, 0.077, 0.97, 0.3);
      brush(at, 7150, (i % 4 ? 0.23 : 0.12) * (0.96 + 0.12 * noise()), i === 14 ? 0.19 : 0.092);
    }
    const motif = melody[bar];
    for (let j = 0; j < motif.length; j += 2) {
      if (i !== motif[j]) continue;
      const n = motif[j + 1];
      const duration = (motif[j + 2] || 17) - i > 3 ? 1.06 : 0.44;
      note('keys', n, at + 0.019, 0.147, duration, 0.065);
      note('guitar', n, at + 0.021, 0.162, duration, -0.095);
    }
    if (i === 0 || i === 6 || i === 10)
      note('bass', c[i === 6 ? 1 : 0] - 12, at, i ? 0.172 : 0.21, i ? 0.46 : 0.84);
    if (i === 0 || i === 10 || (i === 7 && bar % 2)) drum(at, 53, i ? 0.167 : 0.236, 0.31);
    if (i === 4 || i === 12) {
      drum(at + 0.018, 196, 0.072, 0.102);
      brush(at + 0.018, 1740, 0.47, 0.24, 1110);
    }
  }

  function schedule() {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.028;
    while (next < ctx.currentTime + 0.18) {
      arrange(Math.floor(step / 16), step % 16, next);
      step = (step + 1) % (16 * melody.length);
      next += beat / 4;
    }
  }

  function setSide(value) {
    if (value === side || !['A', 'B'].includes(value)) return;
    side = value;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [instrument, level] of Object.entries({
      keys: side === 'A' ? 1 : 0,
      guitar: side === 'B' ? 1 : 0,
      bass: side === 'A' ? 1 : 0.63,
    })) {
      const volume = mix[instrument].gain;
      volume.cancelScheduledValues(t);
      if (playing) volume.setTargetAtTime(level, t, 0.185);
      else volume.setValueAtTime(level, t);
    }
    if (playing) {
      brush(t, 590, 0.53, 0.42, 3100);
      brush(t + 0.165, 2350, 0.42, 0.39, 370);
      drum(t + 0.368, 325, 0.025, 0.04);
    }
  }

  function play() {
    if (playing || !(window.AudioContext || window.webkitAudioContext)) return;
    clearTimeout(release);
    if (!ctx) startGraph();
    ctx.resume().catch(pause);
    output.gain.setTargetAtTime(1, ctx.currentTime, 0.036);
    schedule();
    interval = setInterval(schedule, 62);
    playing = true;
    onChange(true);
  }

  function pause() {
    if (!playing) return;
    clearInterval(interval);
    output.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    release = setTimeout(() => ctx.suspend().catch(() => {}), 78);
    playing = false;
    onChange(false);
  }

  window.addEventListener('pagehide', pause);
  return { play, pause, toggle: () => (playing ? pause() : play()), setSide, isPlaying: () => playing };
}
