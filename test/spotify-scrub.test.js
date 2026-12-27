import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function playback() {
  let time = 0;
  const commands = [], states = [];
  const RecordStream = runInNewContext(readFileSync('public/vinyl/spotify.js', 'utf8') + ';RecordStream', {
    URL, location: { origin: 'https://example.org' }, document: { querySelector: () => null },
    performance: { now: () => time }, clearTimeout, setTimeout
  });
  const stream = new RecordStream({ state: status => states.push(status) });
  const track = { uri: 'spotify:track:one' };
  const state = { track_window: { current_track: track }, position: 10000, duration: 30000, paused: false };
  stream.device = 'browser';
  stream.tracks = [track.uri];
  stream.intent = true;
  stream.player = {
    async pause() { commands.push('pause'); state.paused = true; stream.onState(state); },
    async seek(ms) { commands.push(ms); state.position = ms; stream.onState(state); },
    async resume() { commands.push('resume'); state.paused = false; stream.onState(state); },
    async getCurrentState() { return state; }
  };
  stream.onState(state);
  time += 350;
  return { stream, commands, states, state, track };
}

test('Premium pauses silently and seeks once, including to zero on the last track', async () => {
  const { stream, commands, states } = playback();
  const hold = stream.beginScrub();
  assert.equal(hold.position, 10350);
  assert.equal(hold.duration, 30000);
  await stream.sequence;
  assert.deepEqual(commands, ['pause']);
  assert.deepEqual(states, ['playing']);
  hold.release(0);
  hold.release(100);
  await stream.sequence;
  assert.deepEqual(commands, ['pause', 0, 'resume']);
  assert.deepEqual(states, ['playing', 'loading', 'playing']);
  assert.equal(stream.beginScrub().position, 0);
  stream.stop();
  await stream.sequence;
});

test('a quick touch resumes without seeking and a rejected seek still resumes', async () => {
  const { stream, commands } = playback();
  stream.beginScrub().release(null);
  await stream.sequence;
  stream.player.seek = async ms => { commands.push(ms); throw Error('restricted'); };
  stream.beginScrub().release(40000);
  await stream.sequence;
  assert.deepEqual(commands, ['pause', 'resume', 'pause', 29999, 'resume']);
});

test('Premium leaves restricted playback and replacement tracks alone', async () => {
  const { stream, commands, state, track } = playback();
  stream.onState({ ...state, disallows: { seeking: true } });
  assert.equal(stream.beginScrub(), null);
  stream.onState(state);
  const hold = stream.beginScrub();
  await stream.sequence;
  track.uri = 'spotify:track:two';
  hold.release(5000);
  await stream.sequence;
  assert.deepEqual(commands, ['pause']);
});

test('a late release and pause event cannot affect the next groove', async () => {
  const { stream, commands, states, state } = playback();
  const next = 'spotify:track:two';
  stream.tracks.push(next);
  const hold = stream.beginScrub();
  await stream.sequence;
  stream.onState({ ...state, track_window: { current_track: { uri: next } }, paused: false });
  hold.release(5000);
  stream.onState({ ...state, position: 0 });
  await stream.sequence;
  assert.deepEqual(commands, ['pause']);
  assert.deepEqual(states, ['playing', 'playing']);
  assert.equal(stream.currentURI, next);
});

test('leaving during a pending SDK seek cannot restart the turntable', async () => {
  const { stream, commands } = playback();
  const pending = Promise.withResolvers(), seeking = Promise.withResolvers();
  stream.player.seek = ms => { commands.push(ms); seeking.resolve(); return pending.promise; };
  stream.beginScrub().release(15001);
  await seeking.promise;
  stream.stop();
  pending.resolve();
  await stream.sequence;
  assert.deepEqual(commands, ['pause', 15001, 'pause']);
});
