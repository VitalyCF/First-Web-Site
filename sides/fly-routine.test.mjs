import test from 'node:test';
import assert from 'node:assert/strict';
import { routine } from './fly-routine.js';

for (const width of [960, 1180, 3150, 3900]) {
  const { at, clips, duration, start } = routine(width);
  test(`Fly settles, chases the ball and takes a walk before repeating at width ${width}`, () => {
    const find = (name) => clips.find((clip) => clip.name === name);
    assert.ok(duration > 150);
    assert.equal(at(start).clip.name, 'approach');
    assert.equal(at(start + 7).clip.name, 'belly up');
    assert.ok(find('belly up').length >= 30);
    assert.ok(find('perch').length >= 10);
    assert.ok(find('sit').length >= 10);
    const rest = find('rest beside sofa');
    assert.ok(rest.length >= 30);
    assert.equal(at(rest.start + 3).lie, 1);
    assert.equal(at(rest.start + 12).nap, 1);
    assert.equal(at(rest.start + 36).nap, 0);
    assert.ok(clips.some((c) => c.name === 'walk' && c.sample(0.1, 0.2).ball != null));
    const runs = clips.filter((c) => c.name === 'chase');
    assert.equal(runs.length, 2);
    for (const run of runs) {
      const halfway = at(run.start + run.length / 2);
      assert.ok(halfway.running && halfway.gait > 0.9);
      assert.ok(halfway.ball > halfway.c + 82, 'ball leads the dog');
      assert.equal(at(run.start + run.length - 0.1).ball, null, 'caught the ball');
    }
    assert.deepEqual(at(duration), at(0));
  });

  test(`Fly and the ball stay on stage without jumping between floor activities at width ${width}`, () => {
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      const next = clips[(i + 1) % clips.length];
      const end = clip.sample(clip.length, 1);
      const begin = next.sample(0, 0);
      if (end.sofa != null || begin.sofa != null) continue;
      assert.equal(end.c, begin.c, clip.name);
      assert.equal(end.d, begin.d, clip.name);
      assert.equal(end.ball ?? null, begin.ball ?? null, clip.name);
    }
    for (let time = 0; time < duration; time += 0.1) {
      const frame = at(time);
      if (frame.sofa != null) continue;
      assert.ok(frame.c >= 280 && frame.c <= width - 218 - 211);
      if (frame.ball != null) assert.ok(frame.ball > 200 && frame.ball < width - 218);
      assert.ok(Object.values(frame).every((v) => typeof v !== 'number' || Number.isFinite(v)));
    }
  });
}
