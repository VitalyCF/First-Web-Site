// Floor distances are measured from the centre of the sofa towards the right.
// A positive direction means Fly faces the sofa. Times are in seconds.
const clamp = (x) => Math.min(1, Math.max(0, x));
export function ease(x) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}
export const swing = (t, a, b) => ease((t - a) / (b - a));
export const mix = (a, b, t) => a + (b - a) * t;
const arch = (x) => 4 * clamp(x) * (1 - clamp(x));
const reach = 82; // Horizontal offset of the muzzle in a play bow.
const near = 365;
const landing = 320;
const walkSpeed = 155;

// Start and finish a walk gently without constantly changing stride length.
function travel(t, ramp = 0.18) {
  const k = Math.min(t, 1 - t);
  const x = (k < ramp ? (k * k) / (2 * ramp) : k - ramp / 2) / (1 - ramp);
  return t < 0.5 ? x : 1 - x;
}

export function routine(width) {
  // Leave room for his feathered tail even on a narrow phone.
  const far = Math.max(480, width - 218 - 212);
  const clips = [];
  let duration = 0;
  function add(name, length, sample) {
    clips.push({ name, length, start: duration, sample });
    duration += length;
  }
  // With the rope in his mouth the ball follows the head rig. Otherwise its
  // position is independent, including while he runs after it.
  function walk(from, to, ball, speed = walkSpeed) {
    const d = Math.sign(from - to);
    const length = Math.abs(to - from) / (0.82 * speed);
    add('walk', length, (t, u) => {
      const c = mix(from, to, travel(u));
      return { c, d, ball, distance: Math.abs(c - from), gait: swing(Math.min(u, 1 - u), 0, 0.16) };
    });
  }
  function sniff(c, d, ball) {
    add('sniff', 3.8, (t) => ({
      c,
      d,
      ball,
      bow: swing(t, 0, 0.75) * (1 - swing(t, 2.95, 3.8)) * (0.85 + 0.08 * Math.cos(t * 11)),
    }));
  }
  function pickUp(c, d) {
    add('pick up', 1.65, (t) => ({
      c,
      d,
      bow: swing(t, 0, 0.65) * (1 - swing(t, 0.93, 1.65)),
      ball: t < 0.82 ? c - d * reach : null,
    }));
  }
  function chase(from) {
    const run = (far - from) / 435 + 0.72;
    const length = run + 1.64;
    add('chase', length, (t) => {
      // A nudge, a short delay to watch the ball, then a bounding trot.
      const u = clamp((t - 0.86) / run);
      const distance = (far - from) * travel(u, 0.22);
      const roll = clamp((t - 0.55) / (run + 0.14));
      const ball = from + reach + (far - from) * (1 - (1 - roll) ** 2);
      const hop = 32 * arch((t - 0.55) / 0.48) + 10 * arch((t - 1.03) / 0.28);
      return {
        c: from + distance,
        d: -1,
        distance,
        running: true,
        gait: swing(Math.min(u, 1 - u), 0, 0.18),
        bow:
          swing(t, 0, 0.55) * (1 - swing(t, 0.55, 0.91)) +
          swing(t, length - 1.24, length - 0.78) * (1 - swing(t, length - 0.58, length)),
        ball: t < length - 0.68 ? ball : null,
        hop,
        spin: (ball - from - reach) * 4.1,
      };
    });
  }
  function sit(c, seconds, d, next, ball, drop = false) {
    add('sit', seconds, (t) => {
      const outgoing = t > seconds / 2;
      const frame = {
        c,
        d: outgoing ? next : d,
        ball,
        sit: swing(Math.min(t, seconds - t), 0, 0.76),
      };
      if (drop && t >= 1.3) {
        const f = clamp((t - 1.3) / 1.16);
        frame.ball = c - next * reach * (1 - (1 - f) ** 2);
        frame.hop =
          126 * (1 - clamp((t - 1.3) / 0.5) ** 2) + 22 * arch((t - 1.8) / 0.36) + 6 * arch((t - 2.16) / 0.21);
        frame.spin = next * 325 * f;
      }
      return frame;
    });
  }

  // Start close enough to see the first climb. Subsequent laps walk all the
  // way back from the last catch without cutting or leaving the viewport.
  const approach = (far - 280) / walkSpeed;
  const start = Math.max(0, approach - 3.35);
  add('approach', approach, (t) => {
    const remaining = approach - t;
    return {
      c: 280 + remaining * walkSpeed,
      d: 1,
      distance: t * walkSpeed,
      gait: swing(t, 0, 0.32),
      drop: 0.69 - remaining,
    };
  });

  // Preserve the short physical transitions. Only the time spent in the
  // settled poses expands. Breathing and small movements use real elapsed time.
  const sofa = (t) => ({ sofa: t, drop: 0.69 + t });
  add('climb', 3.4, sofa);
  add('belly up', 34, () => sofa(4));
  add('wake', 1, (t) => sofa(7.6 + t));
  add('perch', 13, () => sofa(8.65));
  add('jump down', 2.3, (t) => sofa(8.9 + t));

  chase(landing);
  sit(far, 17, -1, 1, null, true);
  pickUp(far, 1);
  walk(far, near, null);
  const parked = near - reach;
  add('put down', 1.6, (t) => ({
    c: near,
    d: 1,
    bow: swing(t, 0, 0.68) * (1 - swing(t, 0.9, 1.6)),
    ball: t < 0.78 ? null : parked,
  }));
  add('rest beside sofa', 40, (t) => ({
    c: near + 55 * swing(t, 0.8, 1.95) * (1 - swing(t, 37, 38.3)),
    d: t < 38.6 ? 1 : -1,
    ball: parked,
    sit: swing(t, 0, 0.82) * (1 - swing(t, 39.2, 40)),
    lie: swing(t, 0.95, 2) * (1 - swing(t, 37, 38.1)),
    nap: swing(t, 5, 6.8) * (1 - swing(t, 33, 34.6)),
  }));

  const halfway = mix(near, far, 0.57);
  walk(near, halfway, parked, 114);
  sniff(halfway, -1, parked);
  walk(halfway, far, parked, 123);
  sit(far, 15, -1, 1, parked);
  walk(far, near, parked, 136);
  pickUp(near, 1);
  sit(near, 6, 1, -1, null, true);
  chase(near);
  sit(far, 3.6, -1, 1, null);
  return {
    clips,
    start,
    duration,
    at(time) {
      const t = time % duration;
      const clip = clips.findLast((s) => s.start <= t);
      const elapsed = t - clip.start;
      return { clip, elapsed, ...clip.sample(elapsed, elapsed / clip.length) };
    },
  };
}
