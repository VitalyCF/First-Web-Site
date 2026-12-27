import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { setImmediate as tick } from 'node:timers/promises';

// Run the actual click handlers with a silent controller and manually completed
// CSS transitions. No browser, Spotify connection or audio files are required.
async function turntable({ reduced = false } = {}) {
  const noop = () => {};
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
    URL, navigator: { userAgent: 'iPhone' }, matchMedia: () => ({ matches: reduced }),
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
    query, commands, motor, emit, timers,
    track: i => query('#tracklist').children[i].firstChild,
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
