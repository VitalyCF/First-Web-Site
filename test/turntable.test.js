import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { setImmediate as tick } from 'node:timers/promises';

// Run the actual input handlers with a silent controller and manually completed
// CSS transitions. No browser, Spotify connection or audio files are required.
async function turntable({ flight = false, webkit = false, reduced = false, link = false, cover = false, ready = true, phone = true, seekable = true } = {}) {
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
      children: [], clientWidth: 180, dataset: {}, lastElementChild: {}, style: { setProperty: noop },
      classList: {
        contains: name => classes.has(name),
        add: name => classes.add(name), remove: name => classes.delete(name),
        toggle(name, on) { if (name === 'on') motor.push(on); on ? classes.add(name) : classes.delete(name); }
      },
      remove: noop,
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
    URL, performance: { now: () => time }, navigator: { userAgent: webkit ? (phone ? 'iPhone AppleWebKit' : 'Macintosh AppleWebKit') : phone ? 'iPhone' : 'Desktop' }, matchMedia: () => ({ matches: reduced }),
    document: { querySelector: query, querySelectorAll: () => [], createElement: element,
      head: { appendChild: noop }, addEventListener: noop },
    window: { addEventListener: noop, scrollTo: noop }, location: { hash: link ? '#record/vinyl-2756' : '' }, innerHeight: 844,
    history: { pushState: noop, replaceState: noop }, Image: class {}, Option: class {},
    RecordStream: class { async start() {} stop() {} }, ResizeObserver: class { observe() {} },
    requestAnimationFrame: () => 1, clearTimeout: fn => timers.delete(fn),
    setTimeout(fn, ms) { if (ms < 600 && ms !== 250) fn(); else timers.set(fn, ms); return fn; }
  });
  for (const name of ['collection', 'guest', 'music']) {
    const filename = 'public/vinyl/' + name + '.js';
    runInContext(readFileSync(filename, 'utf8'), env, { filename });
  }
  await tick();
  if (webkit && !link) {
    assert.equal(query('#put').disabled, true, 'the first tap should only be offered when Spotify can receive it');
    assert.equal(query('#sleeves').firstChild.hidden, true);
    assert.ok([...timers.values()].includes(5500), 'offline playback must not block browsing');
  }
  const handlers = {}, mounts = [];
  const emit = (event, data) => handlers[event]({ data });
  env.window.onSpotifyIframeApiReady({ createController(_, options, done) {
    commands.push('mount');
    mounts.push(options);
    const controller = {
      addListener(name, callback) { handlers[name] = callback; },
      seek(seconds) { if (!seekable) throw Error('Not available'); commands.push(['seek', seconds]); },
      loadEntity(uri) { commands.push(uri); }
    };
    for (const method of ['play', 'resume', 'pause', 'restart', 'destroy']) {
      controller[method] = () => commands.push(method);
    }
    done(controller);
    if (ready) emit('ready', { playingURI: options.uri });
  } });
  if (webkit && !link) {
    if (ready) {
      assert.equal(query('#put').disabled, false);
      assert.equal(query('#sleeves').firstChild.hidden, false);
      assert.equal(timers.size, 0);
    }
    assert.deepEqual(commands, ['mount'], 'browsing can prepare the player but must not play it');
  }
  const transitions = [];
  query('#arm').getAnimations = () => {
    const { promise, resolve } = Promise.withResolvers();
    transitions.push(resolve);
    return [{ finished: promise }];
  };
  const landing = Promise.withResolvers(), flights = [], armPaths = [];
  if (flight) {
    for (const selector of ['#sleeves', '#platter']) {
      query(selector).getBoundingClientRect = () => ({ x: 10, y: 120, width: 180, height: 180 });
    }
    query('#platter').animate = (path, { duration }) => {
      flights.push({ duration, path });
      return { finished: landing.promise };
    };
    query('#arm').animate = (path, { duration }) => {
      const { promise, resolve } = Promise.withResolvers();
      transitions.push(resolve);
      armPaths.push({ duration, path });
      return { finished: promise, cancel: resolve };
    };
    query('#spinning').cloneNode = () => ({ removeAttribute: noop, querySelector: () => ({ getContext: () => ({ drawImage: noop }) }) });
    env.window.innerWidth = 390;
  }
  const control = cover ? query('#sleeves').children[0] : query(link ? '#vinyl' : '#put');
  const placement = control.click();
  const duringClick = commands.slice();
  if (!flight) await placement;
  return {
    flights, armPaths, async land() { landing.resolve(); await placement; },
    query, commands, motor, emit, timers, mounts, duringClick,
    advance(ms) { time += ms; },
    fire(ms) {
      const job = [...timers].find(([, delay]) => delay === ms);
      assert.ok(job, 'missing timer ' + ms);
      timers.delete(job[0]);
      job[0]();
    },
    track: i => query('#tracklist').children[i].firstChild,
    trackURI: runInContext('i => GuestStream.uri(catalog[0].sides[0][i].stream)', env),
    async finishMotion() { transitions.shift()(); await tick(); }
  };
}

test('the record spins during arm travel and playback waits for contact', async () => {
  const { commands, motor, finishMotion } = await turntable({ link: true });
  assert.equal(motor.at(-1), true);
  assert.deepEqual(commands, ['mount']);
  await finishMotion(); // sweep
  assert.deepEqual(commands, ['mount']);
  await finishMotion(); // drop
  assert.deepEqual(commands, ['mount', 'play']);
});

test('cancelling the cue or leaving the deck prevents a delayed start', async () => {
  for (const control of ['#vinyl', '#back']) {
    const { query, commands, motor, finishMotion } = await turntable({ link: true });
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

test('Put it on prepares the compact Embed but never starts or retries before the drop', async () => {
  for (const phone of [true, false]) {
    const { duringClick, motor, mounts, commands, emit, timers, finishMotion } = await turntable({ phone });
    assert.deepEqual(duringClick, ['mount']);
    assert.equal(mounts[0].height, 80);
    assert.equal(motor.at(-1), true);
    const playingURI = mounts[0].uri;
    emit('playback_update', { playingURI, isPaused: true, position: 0 });
    await finishMotion();
    emit('ready', { playingURI });
    assert.deepEqual(commands, ['mount']);
    assert.equal(timers.size, 0);
    await finishMotion();
    assert.deepEqual(commands, ['mount', 'play']);
    emit('playback_update', { playingURI, isPaused: false, position: 1000 });
    assert.equal(timers.size, 0);
  }
});

test('a late ready event recovers a dropped start only after contact', async () => {
  const { mounts, commands, emit, timers, finishMotion } = await turntable({ ready: false });
  await finishMotion();
  await finishMotion();
  assert.deepEqual(commands, ['mount', 'play']);
  emit('ready', { playingURI: mounts[0].uri });
  assert.equal(commands.at(-1), 'resume');
  emit('playback_update', { isPaused: false, position: 1000 });
  assert.equal(timers.size, 0);
});

test('a sleeve tap starts the prepared player once at contact, even with a late ready event', async () => {
  const { query, commands, finishMotion, mounts, emit, timers } = await turntable({ cover: true, ready: false });
  assert.equal(mounts[0].width, '100%');
  assert.equal(query('#motor').lastElementChild.textContent, 'Cueing…');
  await finishMotion();
  assert.deepEqual(commands, ['mount']);
  await finishMotion();
  assert.deepEqual(commands, ['mount', 'play']);
  emit('ready', { playingURI: mounts[0].uri });
  assert.equal(commands.at(-1), 'resume');
  emit('playback_update', { isPaused: false, position: 100 });
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
  assert.equal(timers.size, 0);
});

test('a fresh shelf player retries a missed Play without restarting a buffering track', async () => {
  for (const buffering of [false, true]) {
    const { commands, emit, fire, timers } = await turntable({ cover: true, reduced: true });
    if (buffering) emit('playback_update', { isBuffering: true, position: 0 });
    fire(650);
    assert.deepEqual(commands, ['mount', 'play', buffering ? 'resume' : 'play']);
    emit('playback_update', { isPaused: false, position: 200 });
    assert.equal(timers.size, 0);
  }
});

test('repeated taps during flight, sweep or drop cannot bring playback forward', async () => {
  for (const webkit of [true, false]) {
    const { query, commands, land, finishMotion, timers, fire } = await turntable({ webkit, cover: true, flight: true });
    const check = () => {
      query('#motor').click();
      query('#vinyl').click();
      query('#sleeves').firstChild.click();
      assert.equal(query('#motor').disabled, true);
      assert.equal(query('#receiver').inert, true);
      assert.deepEqual(commands, ['mount']);
      assert.equal(timers.size, 0);
    };
    assert.equal(query('#listen').classList.contains('placing'), true);
    if (webkit) fire(925); // the phone can be slow enough to miss its deadline
    check();
    await land();
    assert.equal(query('.bed').classList.contains(webkit ? 'handling' : 'cueing'), true);
    check();
    if (!webkit) await finishMotion();
    assert.equal(query('.bed').classList.contains('cueing'), false);
    check();
    await finishMotion();
    assert.equal(query('#motor').disabled, false);
    assert.equal(query('#receiver').inert, false);
    assert.deepEqual(commands, ['mount', 'play']);
  }
});

test('ejecting before landing cancels a prepared start even if the flight finishes later', async () => {
  const { query, commands, land, timers } = await turntable({ webkit: true, cover: true, flight: true });
  await query('#back').click();
  await land();
  assert.equal(query('#platter').hidden, true);
  assert.ok(!commands.some(command => ['play', 'resume', 'restart'].includes(command)));
  assert.ok([...timers.values()].every(ms => ms === 250));
});

test('early Spotify progress is paused without losing the pending needle drop', async () => {
  const { query, commands, finishMotion, emit } = await turntable({ cover: true });
  emit('playback_update', { isPaused: false, position: 300 });
  assert.deepEqual(commands, ['mount', 'pause']);
  assert.equal(query('#motor').disabled, true);
  await finishMotion();
  assert.deepEqual(commands, ['mount', 'pause']);
  await finishMotion();
  assert.equal(commands.at(-1), 'play');
});

test('after a blocked shelf start Play retries in the same embed until the track advances', async () => {
  for (const phone of [true, false]) {
    const { query, commands, mounts, fire, emit, timers } = await turntable({ cover: true, reduced: true, phone });
    const button = query('#motor');
    emit('playback_started', { position: 0 });
    emit('playback_update', { isPaused: false, position: 0 });
    assert.equal(button.lastElementChild.textContent, 'Play');
    button.click();
    assert.deepEqual(commands, ['mount', 'play', 'play']);
    fire(650);
    fire(3000);
    assert.match(query('#cueHint').textContent, /Tap Play in Spotify/);
    assert.equal(button.hidden, false);
    button.click();
    assert.equal(commands.at(-1), 'play');
    assert.equal(mounts.length, 1);
    emit('playback_update', { isPaused: false, position: 250 });
    assert.equal(button.lastElementChild.textContent, 'Pause');
    assert.equal(timers.size, 0);
  }
});

test('a list tap during the sweep moves the target but still waits for the drop', async () => {
  const { query, commands, emit, timers, finishMotion, track } = await turntable();
  track(3).click();
  const uri = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  await finishMotion(); // superseded first sweep
  await finishMotion(); // sweep to the selected track
  emit('playback_update', { playingURI: uri, isPaused: true, position: 0 });
  assert.deepEqual(commands, ['mount', uri]);
  assert.equal(timers.size, 0);
  await finishMotion();
  assert.deepEqual(commands, ['mount', uri, 'play']);
});

test('a dropped start gets one recovery without ready, cancelled on pause or exit', async () => {
  for (const action of ['retry', 'pause', 'exit']) {
    const { query, commands, track, fire, timers } = await turntable({ reduced: true });
    track(1).click();
    assert.equal(commands.at(-1), 'play');
    if (action === 'retry') {
      fire(650);
      assert.equal(commands.at(-1), 'resume');
    } else {
      query(action === 'pause' ? '#vinyl' : '#back').click();
      assert.equal(timers.size, 0);
      assert.ok(!commands.includes('resume'));
    }
  }
});

test('changing songs from pause waits for the needle to return to the selected groove', async () => {
  const { query, commands, emit, track, timers, finishMotion } = await turntable();
  await finishMotion();
  await finishMotion();
  emit('playback_update', { isPaused: false, position: 1000 });
  query('#vinyl').click();
  track(2).click();
  const playingURI = commands.at(-1);
  assert.match(playingURI, /^spotify:track:/);
  await finishMotion();
  assert.equal(commands.at(-1), playingURI);
  await finishMotion();
  assert.equal(commands.at(-1), 'play');
  emit('playback_update', { playingURI, isPaused: true, position: 0 });
  assert.equal(commands.at(-1), 'resume');
  emit('playback_update', { playingURI, isPaused: false, position: 500 });
  assert.equal(timers.size, 0);
  assert.equal(track(2)['aria-current'], 'true');
});

test('compact album playback follows the current side and waits for a flip at its end', async () => {
  const { query, commands, emit, track, motor } = await turntable({ reduced: true });
  const arm = query('#arm'), first = arm.style.transform;
  emit('playback_update', { playingURI: 'spotify:track:0phoKTAvwe0pL1yBdKIucn', isPaused: false, position: 1000 });
  assert.equal(track(3)['aria-current'], 'true');
  assert.equal(motor.at(-1), true);
  assert.notEqual(arm.style.transform, first);
  assert.deepEqual(commands, ['mount', 'play']);
  emit('playback_update', { playingURI: 'spotify:track:4CevWKebcrg0qzZCI6vu9c', isPaused: false, position: 1000 });
  assert.equal(track(0).children[0].textContent, 'A1');
  assert.equal(commands.at(-1), 'pause');
  assert.equal(motor.at(-1), false);
});

test('a flip cannot play side B during the turn or the needle sweep', async () => {
  const { query, commands, emit, timers, finishMotion, track } = await turntable();
  await finishMotion();
  await finishMotion();
  emit('playback_update', { isPaused: false, position: 1000 });
  commands.length = 0;
  const flip = query('#flip').click();
  assert.equal(commands[0], 'pause');
  const playingURI = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  emit('ready', { playingURI });
  await flip;
  assert.equal(track(0).children[0].textContent, 'B1');
  await finishMotion();
  assert.deepEqual(commands, ['pause', playingURI]);
  assert.equal(timers.size, 0);
  await finishMotion();
  assert.equal(commands.at(-1), 'play');
});

test('reduced motion starts once on placement without waiting on absent transitions', async () => {
  const { mounts, commands, emit, timers } = await turntable({ phone: false, reduced: true });
  assert.deepEqual(commands, ['mount', 'play']);
  assert.equal(mounts[0].height, 80);
  assert.match(mounts[0].uri, /^spotify:track:/);
  emit('playback_update', { playingURI: mounts[0].uri, isPaused: false, position: 1000 });
  assert.equal(timers.size, 0);
});

test('blocked playback keeps the Spotify control and the selected groove available', async () => {
  const { query, commands, motor, emit, fire, track } = await turntable({ reduced: true });
  const first = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  emit('playback_update', { playingURI: first, isPaused: false, position: 1000 });
  track(1).click();
  const playingURI = commands.at(-2);
  emit('playback_update', { playingURI, isPaused: true, position: 0 });
  fire(650);
  fire(3000);
  assert.match(query('#cueHint').textContent, /Tap Play in Spotify/);
  assert.equal(query('#receiver').hidden, false);
  assert.equal(motor.at(-1), true);
  emit('playback_update', { playingURI, isPaused: false, position: 500 });
  assert.equal(query('#vinyl')['aria-label'], 'Pause record');
  assert.equal(track(1)['aria-current'], 'true');
});

async function playingRecord({ position = 10000, ...options } = {}) {
  const deck = await turntable({ reduced: true, ...options });
  const { query, emit, commands, motor } = deck;
  const playingURI = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  const update = (position, isPaused = false) => emit('playback_update', { playingURI, isPaused, position, duration: 30000 });
  update(position);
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

test('a late Spotify ready event cannot restart playback under a finger', async () => {
  const { commands, emit, finger, mounts, timers, query } = await playingRecord({ phone: false, ready: false, position: 0, cover: true });
  assert.equal(query('#motor').lastElementChild.textContent, 'Play');
  assert.ok(query('#vinyl').classList.contains('playable'), 'prevent scrolling from cancelling the first turn');
  finger('pointerdown');
  emit('ready', { playingURI: mounts[0].uri });
  assert.deepEqual(commands, ['pause']);
  assert.equal(timers.size, 0);
  finger('pointerup');
  assert.deepEqual(commands, ['pause', 'resume']);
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

test('browsing the entire collection leaves a playing record and its needle alone', async () => {
  const { query, commands, motor, emit } = await turntable({ reduced: true });
  const playingURI = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  emit('playback_update', { playingURI, isPaused: false, position: 1000 });
  const jump = query('#jump'), arm = query('#arm'), angle = arm.style.transform;
  const href = query('#trackLink').href;
  const jackets = new Set();
  commands.length = motor.length = 0;
  assert.equal(jump.max, 121);
  for (let i = 1; i <= jump.max; i++) {
    jump.value = String(i);
    jump.oninput();
    assert.equal(+query('#currentNo').textContent, i);
    assert.equal(+query('#total').textContent, jump.max);
    assert.ok(jump['aria-valuetext'].startsWith(i + ' of ' + jump.max + ', '));
    jackets.add(query('#sleeves').children[0].children[0].children[0].src);
    assert.equal(query('#put').hidden, i === 1);
    assert.equal(query('#trackLink').href, href);
    assert.equal(arm.style.transform, angle);
  }
  assert.equal(jackets.size, jump.max);
  assert.deepEqual(commands, []);
  assert.deepEqual(motor, []);
});

test('one swipe on the sleeve or spines moves one place and never activates the record', async () => {
  const { query, commands } = await playingRecord();
  const rack = query('.rack'), sleeve = query('#sleeves').firstChild, jump = query('#jump');
  const before = commands.slice();
  function swipe(target, distance, end = 'pointerup') {
    target.closest = selector => selector === '.record' && target === sleeve ? sleeve : null;
    const event = { target, pointerId: 7, isPrimary: true, clientX: 120, clientY: 72, button: 0 };
    rack.onpointerdown(event);
    assert.equal(target.capture, event.pointerId);
    rack.onpointermove({ ...event, clientX: 120 - distance / 2 });
    rack.onpointermove({ ...event, clientX: 120 - distance });
    rack['on' + end]({ ...event, clientX: 120 - distance, type: end });
    if (target === sleeve && end === 'pointerup') sleeve.click();
    return +jump.value;
  }
  assert.equal(swipe(sleeve, 270), 2);
  assert.equal(swipe(sleeve, 30), 3);
  assert.equal(swipe(rack, -190), 2);
  assert.equal(swipe(sleeve, -35), 1);
  assert.equal(swipe(sleeve, -220), 121);
  assert.equal(swipe(sleeve, 220), 1);
  assert.equal(swipe(sleeve, 180, 'pointercancel'), 1);
  assert.equal(swipe(sleeve, 12), 1);
  assert.deepEqual(commands, before);
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
});

test('WebKit warms the player during selection and plays once after the stylus drops', async () => {
  for (const phone of [true, false]) {
    const { query, commands, motor, emit, mounts, duringClick, timers, finishMotion } = await turntable({ webkit: true, phone, cover: true });
    assert.equal(mounts.length, 1);
    assert.deepEqual(duringClick, ['mount']);
    assert.equal(query('#motor').lastElementChild.textContent, 'Cueing…');
    await finishMotion();
    assert.deepEqual(commands, ['mount']);
    await finishMotion();
    assert.deepEqual(commands, ['mount', 'play']);
    emit('playback_update', { isPaused: false, position: 560, duration: 30000 });
    assert.deepEqual(commands, ['mount', 'play']);
    assert.equal(motor.at(-1), true);
    assert.equal(timers.size, 0);
    assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
    assert.equal(query('#playHint').hidden, true);
    await query('#back').click();
    assert.equal(commands.at(-1), 'destroy');
  }
});

test('the first disc and its replacement take the same path and time, including on iPhone', async () => {
  for (const webkit of [true, false]) {
    const { query, commands, emit, flights, armPaths, land, finishMotion, fire } = await turntable({ webkit, cover: true, flight: true });
    assert.equal(flights[0].duration, webkit ? 565 : 1600);
    if (webkit) {
      const { path, duration } = armPaths[0];
      assert.equal(path[2].offset * duration, flights[0].duration, 'arm waits until the disc lands');
      assert.notEqual(path[2].transform, path[3].transform);
      assert.equal(path[3].transform, path[4].transform);
      assert.ok(path[3].scale < path[4].scale, 'the last part is the stylus drop');
    }
    await land();
    await finishMotion();
    assert.deepEqual(commands, ['mount']);
    if (webkit) fire(925);
    else await finishMotion();
    emit('playback_update', { isPaused: false, position: 800, duration: 30000 });
    const jump = query('#jump');
    for (const value of [2, 9]) { // a second Olivia Dean album, then a search-only release
      jump.value = value;
      jump.oninput();
      const before = commands.filter(cmd => cmd === 'play').length;
      const placement = query('#sleeves').firstChild.click();
      assert.equal(flights.length, value === 2 ? 2 : 3, 'no extra wait on record changes');
      assert.deepEqual(flights.at(-1), flights[0]);
      await placement;
      assert.equal(commands.filter(cmd => cmd === 'play').length, before);
      if (value === 2) {
        await finishMotion();
        assert.equal(commands.filter(cmd => cmd === 'play').length, before);
        if (webkit) fire(925);
        else await finishMotion();
        assert.equal(commands.filter(cmd => cmd === 'play').length, before + 1);
      }
    }
  }
});

test('eject during the WebKit drop leaves no pending Play', async () => {
  const { query, commands, finishMotion } = await turntable({ webkit: true, cover: true });
  await finishMotion();
  await query('#back').click();
  await finishMotion();
  assert.ok(!commands.includes('play'));
});

test('eject after arm contact cancels WebKit’s pending gesture callback', async () => {
  const { query, commands, finishMotion, land, timers } = await turntable({ webkit: true, cover: true, flight: true });
  await land();
  await finishMotion();
  assert.ok([...timers.values()].includes(925));
  await query('#back').click();
  assert.ok(![...timers.values()].includes(925));
  assert.ok(!commands.includes('play'));
});

test('an accepted Spotify start waits for progress without issuing a second start', async () => {
  const { query, commands, emit, fire } = await turntable({ webkit: true, cover: true, reduced: true });
  emit('playback_update', { isPaused: false, isBuffering: true, position: 0 });
  fire(650);
  emit('ready', {});
  assert.deepEqual(commands, ['mount', 'play']);
  emit('playback_update', { isPaused: false, position: 900 });
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
});

test('a blocked preview keeps the standard Play control without a popup on the turntable', async () => {
  const { query, commands, emit, fire, timers, finishMotion } = await turntable({ webkit: true, cover: true });
  await finishMotion();
  await finishMotion();
  emit('playback_update', { isPaused: true, isBuffering: false, position: 0, duration: 29713 });
  fire(650);
  assert.deepEqual(commands, ['mount', 'play']);
  fire(700);
  assert.equal(timers.size, 0);
  const notice = query('#playHint');
  assert.equal(notice.hidden, true);
  assert.equal(query('#motor').lastElementChild.textContent, 'Play');
  query('#motor').click();
  assert.deepEqual(commands, ['mount', 'play', 'play']);
  emit('playback_update', { isPaused: false, position: 2, duration: 29713 });
  assert.equal(notice.hidden, true);
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
  assert.equal(timers.size, 0);
});

test('buffering or leaving the deck cancels the paused-at-zero prompt', async () => {
  for (const action of ['buffer', 'eject']) {
    const { query, emit, timers } = await turntable({ webkit: true, cover: true, reduced: true });
    emit('playback_update', { isPaused: true, position: 0, duration: 29713 });
    assert.ok([...timers.values()].includes(700));
    if (action === 'buffer') emit('playback_update', { isPaused: false, isBuffering: true, position: 0 });
    else query('#back').click();
    assert.ok(![...timers.values()].includes(700));
    assert.equal(query('#playHint').hidden, true);
  }
});

test('WebKit keeps the same controller for a second tap when the embed missed the first', async () => {
  const { query, commands, emit, fire, motor, finishMotion } = await turntable({ webkit: true, cover: true });
  await finishMotion();
  assert.deepEqual(commands, ['mount']);
  await finishMotion();
  emit('playback_update', { isPaused: true, position: 0 });
  fire(3000);
  assert.equal(query('#playHint').hidden, true);
  assert.equal(motor.at(-1), true, 'the needle stays down for a manual retry');
  query('#sleeves').firstChild.click();
  assert.deepEqual(commands, ['mount', 'play', 'play']);
  emit('playback_update', { isPaused: false, position: 1000 });
  assert.equal(query('#playHint').hidden, true);
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
});

test('a WebKit shelf change prepares only the settled choice and keeps the first song running', async () => {
  const { query, emit, fire, commands, mounts, timers } = await turntable({ webkit: true, cover: true, reduced: true });
  emit('playback_update', { isPaused: false, position: 1000 });
  const jump = query('#jump');
  for (const value of [5, 6, 2]) {
    jump.value = value;
    jump.oninput();
  }
  assert.equal(timers.size, 1);
  fire(250);
  assert.deepEqual(commands, ['mount', 'play', 'mount']);
  assert.notEqual(mounts[0].uri, mounts[1].uri);
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
  await query('#sleeves').firstChild.click();
  assert.deepEqual(commands, ['mount', 'play', 'mount', 'pause', 'destroy', 'play']);
  emit('playback_update', { playingURI: 'spotify:track:0phoKTAvwe0pL1yBdKIucn', isPaused: false, position: 2200 });
  assert.equal(query('#motor').lastElementChild.textContent, 'Play', 'the previous album cannot confirm the new start');
  const currentURI = 'spotify:track:' + new URL(query('#trackLink').href).pathname.split('/').pop();
  emit('playback_update', { playingURI: currentURI, isPaused: false, position: 800, duration: 30000 });
  assert.equal(query('#motor').lastElementChild.textContent, 'Pause');
  assert.equal(timers.size, 0);
});

test('a touchscreen release toggles once with or without a subsequent synthetic click', async () => {
  const { query, commands } = await playingRecord();
  const rack = query('.rack'), sleeve = query('#sleeves').firstChild;
  sleeve.closest = selector => selector === '.record' ? sleeve : null;
  const tap = { target: sleeve, pointerType: 'touch', pointerId: 5, isPrimary: true, clientX: 140, clientY: 72, button: 0 };
  rack.onpointerdown(tap);
  rack.onpointerup({ ...tap, type: 'pointerup' });
  assert.deepEqual(commands, ['pause']);
  sleeve.click();
  assert.deepEqual(commands, ['pause']);
  rack.onpointerdown(tap);
  rack.onpointerup({ ...tap, type: 'pointerup' });
  assert.deepEqual(commands, ['pause', 'resume']);
});
