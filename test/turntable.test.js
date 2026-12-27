import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { setImmediate as tick } from 'node:timers/promises';

// Run the actual input handlers with a silent controller and manually completed
// CSS transitions. No browser, Spotify connection or audio files are required.
async function turntable({ reduced = false, seekable = true } = {}) {
  const noop = () => {};
  let time = 0;
  const nodes = new Map(), timers = new Map(), commands = [], motor = [];
  function query(selector) {
    if (!nodes.has(selector)) nodes.set(selector, element());
    return nodes.get(selector);
  }
  function element() {
    const classes = new Set();
    return {
      children: [], dataset: {}, lastElementChild: {}, style: { setProperty: noop },
      classList: {
        add: name => classes.add(name), remove: name => classes.delete(name),
        toggle(name, on) { if (name === 'on') motor.push(on); on ? classes.add(name) : classes.delete(name); }
      },
      setAttribute(name, value) { this[name] = value; },
      setPointerCapture(id) { this.capture = id; },
      hasPointerCapture(id) { return this.capture === id; },
      releasePointerCapture() { this.capture = null; },
      append(...items) { this.children.push(...items); this.firstChild = this.children[0]; },
      replaceChildren(...items) { this.children = items; this.firstChild = items[0]; },
      click() { return this.onclick({ detail: 1 }); },
      querySelector: query, focus: noop, insertAdjacentHTML: noop, add: noop, addEventListener: noop,
      animate: () => ({ finished: Promise.resolve() }), getAnimations: () => [],
      getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, top: 0, bottom: 200 }),
      getContext: () => ({ clearRect: noop, beginPath: noop, arc: noop, stroke: noop })
    };
  }
  const env = createContext({
    URL, performance: { now: () => time }, navigator: { userAgent: 'iPhone' }, matchMedia: () => ({ matches: reduced }),
    document: { querySelector: query, querySelectorAll: () => [], createElement: element,
      head: { appendChild: noop }, addEventListener: noop },
    window: { addEventListener: noop, scrollTo: noop }, location: { hash: '' }, innerHeight: 844,
    history: { pushState: noop, replaceState: noop }, Image: class {}, Option: class {},
    RecordStream: class { async start() {} stop() {} }, ResizeObserver: class { observe() {} },
    requestAnimationFrame: () => 1, clearTimeout: fn => timers.delete(fn),
    setTimeout(fn, ms) { if (ms < 1000) fn(); else timers.set(fn, ms); return fn; }
  });
  for (const name of ['collection', 'guest', 'music']) {
    const filename = 'public/vinyl/' + name + '.js';
    runInContext(readFileSync(filename, 'utf8'), env, { filename });
  }
  await tick();
  const handlers = {};
  const emit = (event, data) => handlers[event]({ data });
  env.window.onSpotifyIframeApiReady({ createController(_, options, done) {
    commands.push('mount');
    const controller = {
      addListener(name, callback) { handlers[name] = callback; },
      seek(seconds) { if (!seekable) throw Error('Not available'); commands.push(['seek', seconds]); },
      loadUri(uri) { commands.push(uri); }
    };
    for (const method of ['play', 'resume', 'pause', 'restart', 'destroy']) {
      controller[method] = () => commands.push(method);
    }
    done(controller);
    emit('ready', { playingURI: options.uri });
  } });
  const transitions = [];
  query('#arm').getAnimations = () => {
    const { promise, resolve } = Promise.withResolvers();
    transitions.push(resolve);
    return [{ finished: promise }];
  };
  await query('#put').click();
  return {
    query, commands, motor, emit, timers, advance(ms) { time += ms; },
    track: i => query('#tracklist').children[i].firstChild,
    trackURI: runInContext('i => GuestStream.uri(catalog[0].sides[0][i].stream)', env),
    async finishMotion() { transitions.shift()(); await tick(); }
  };
}

test('the record spins during arm travel and playback waits for contact', async () => {
  const { commands, motor, finishMotion } = await turntable();
  assert.equal(motor.at(-1), true);
  assert.deepEqual(commands, ['mount']);
  await finishMotion(); // sweep
  assert.deepEqual(commands, ['mount']);
  await finishMotion(); // drop
  assert.deepEqual(commands, ['mount', 'play']);
});

test('cancelling the cue or leaving the deck prevents a delayed start', async () => {
  for (const control of ['#vinyl', '#back']) {
    const { query, commands, motor, finishMotion } = await turntable();
    await finishMotion();
    query(control).click();
    await finishMotion();
    assert.equal(motor.at(-1), false);
    assert.ok(!commands.includes('play'));
  }
});

test('rapid groove changes keep the motor on and ignore stale Spotify events on iPhone', async () => {
  const { query, commands, motor, emit, track } = await turntable({ reduced: true });
  const uri = () => 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  const first = uri(), arm = query('#arm'), homeGroove = arm.style.transform;
  emit('playback_update', { playingURI: first, isPaused: false, position: 1000 });
  commands.length = motor.length = 0;
  track(2).click();
  const third = uri();
  assert.notEqual(arm.style.transform, homeGroove);
  track(0).click();
  assert.deepEqual(commands, [third, 'play', first, 'play']);
  emit('playback_update', { playingURI: first, isPaused: true, position: 0 });
  emit('playback_update', { playingURI: third, isPaused: false, position: 800 });
  emit('playback_update', { playingURI: first, isPaused: false, position: 500 });
  assert.equal(track(0)['aria-current'], 'true');
  assert.equal(arm.style.transform, homeGroove);
  assert.ok(motor.length && motor.every(Boolean));
  query('#vinyl').click();
  assert.equal(commands.at(-1), 'pause');
  assert.equal(query('#receiver').hidden, false);
  assert.equal(motor.at(-1), false);
});

test('changing the target during the sweep starts only the last selected track', async () => {
  const { query, commands, finishMotion, track } = await turntable();
  track(1).click();
  track(3).click();
  await finishMotion();
  await finishMotion();
  await finishMotion();
  assert.ok(!commands.includes('play'));
  await finishMotion();
  assert.equal(commands.filter(c => c === 'play').length, 1);
  assert.equal(commands.at(-2), 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop());
  assert.equal(track(3)['aria-current'], 'true');
});

test('blocked playback keeps the Spotify control and the selected groove available', async () => {
  const { query, commands, motor, emit, timers, track } = await turntable({ reduced: true });
  const first = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  emit('playback_update', { playingURI: first, isPaused: false, position: 1000 });
  track(1).click();
  const playingURI = commands.at(-2);
  emit('playback_update', { playingURI, isPaused: true, position: 0 });
  const [check] = [...timers].find(([, ms]) => ms === 2400);
  check();
  assert.match(query('#cueHint').textContent, /Tap Play in Spotify/);
  assert.equal(query('#receiver').hidden, false);
  assert.equal(motor.at(-1), true);
  emit('playback_update', { playingURI, isPaused: false, position: 500 });
  assert.equal(query('#vinyl')['aria-label'], 'Pause record');
  assert.equal(track(1)['aria-current'], 'true');
});

async function playingRecord(options = {}) {
  const deck = await turntable({ reduced: true, ...options });
  const { query, emit, commands, motor } = deck;
  const playingURI = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  const update = (position, isPaused = false) => emit('playback_update', { playingURI, isPaused, position, duration: 30000 });
  update(10000);
  commands.length = motor.length = 0;
  const vinyl = query('#vinyl');
  vinyl.getBoundingClientRect = () => ({ left: 40, top: 10, width: 200, height: 180 });
  const finger = (type, x = 1, y = 0, pointerId = 1) => vinyl['on' + type]({
    pointerId, isPrimary: pointerId === 1, button: 0, clientX: 140 + 80 * x, clientY: 100 + 72 * y
  });
  const turn = direction => {
    finger('pointermove', 0, direction);
    finger('pointermove', -1, 0);
    finger('pointermove', 0, -direction);
    finger('pointermove', 1, 0);
  };
  return { ...deck, vinyl, finger, turn, update };
}

test('holding the vinyl stops it in its groove and turning seeks once on release', async () => {
  const { query, finger, turn, commands, update, motor, advance, vinyl } = await playingRecord();
  const arm = query('#arm').style.transform;
  advance(300);
  finger('pointerdown');
  assert.equal(query('#scrubTime').textContent, '0:10.3 / 0:30');
  update(10300, true);
  update(30000);
  advance(4500);
  finger('pointermove', 0, -1, 2);
  finger('pointerup', 0, -1, 2);
  turn(1);
  turn(1);
  assert.equal(query('#scrubTime').textContent, '0:13.9 / 0:30');
  assert.equal(query('#arm').style.transform, arm);
  assert.deepEqual(commands, ['pause']);
  finger('pointerup');
  vinyl.click(); // Compatibility click after pointerup.
  assert.deepEqual(commands, ['pause', ['seek', 14], 'resume']);
  assert.equal(query('#scrubTime').hidden, true);
  update(14000);
  finger('pointerdown');
  turn(-1);
  finger('pointerup');
  assert.deepEqual(commands.slice(-3), ['pause', ['seek', 12], 'resume']);
  assert.ok(motor.every(Boolean));
});

test('zero and the last playable second stay within a Spotify preview', async () => {
  const { commands, update, finger, turn } = await playingRecord();
  update(500);
  finger('pointerdown');
  turn(-1);
  finger('pointerup');
  update(29700);
  finger('pointerdown');
  turn(1);
  finger('pointerup');
  assert.deepEqual(commands, ['pause', ['seek', 0], 'resume', 'pause', ['seek', 29], 'resume']);
});

test('a hold, a cancellation and lost capture resume without a seek', async () => {
  const { commands, update, finger, turn } = await playingRecord();
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    finger('pointerdown');
    if (end !== 'pointerup') turn(1);
    finger(end);
    finger('pointerup');
    assert.deepEqual(commands.splice(0), ['pause', 'resume']);
    update(10000);
  }
});

test('switching tracks or leaving mid-turn discards the old gesture', async () => {
  for (const leave of [false, true]) {
    const { commands, query, finger, track, turn } = await playingRecord();
    finger('pointerdown');
    turn(1);
    (leave ? query('#back') : track(1)).click();
    assert.equal(query('#scrubTime').hidden, true);
    const before = commands.slice();
    finger('pointerup');
    assert.deepEqual(commands, before);
    assert.ok(!commands.includes('resume'));
  }
});

test('a Spotify album advance during a hold cancels the previous seek', async () => {
  const { query, commands, finger, turn, emit, track, trackURI } = await playingRecord();
  finger('pointerdown');
  turn(1);
  emit('playback_update', { playingURI: trackURI(1), isPaused: false, position: 500, duration: 30000 });
  assert.equal(track(1)['aria-current'], 'true');
  assert.equal(query('#scrubTime').hidden, true);
  finger('pointerup');
  assert.deepEqual(commands, ['pause']);
});

test('buffering after a successful seek is not counted as playback time', async () => {
  const { query, finger, turn, update, advance } = await playingRecord();
  finger('pointerdown');
  turn(1);
  finger('pointerup');
  advance(3000);
  update(12100);
  assert.doesNotMatch(query('#cueHint').textContent, /Spotify didn’t seek/);
});

test('an unsupported or ignored Spotify seek resumes with feedback and uses real progress', async () => {
  for (const seekable of [true, false]) {
    const { commands, query, finger, turn, update, advance } = await playingRecord({ seekable });
    finger('pointerdown');
    turn(1);
    turn(1);
    finger('pointerup');
    assert.equal(commands.at(-1), 'resume');
    advance(1100);
    update(11100);
    assert.match(query('#cueHint').textContent, /Spotify didn’t seek/);
    finger('pointerdown');
    assert.equal(query('#scrubTime').textContent, '0:11.1 / 0:30');
  }
});
