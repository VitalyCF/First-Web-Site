import { ease, mix, routine, swing } from './fly-routine.js';

// Foot contacts, furniture and the click target share a 256-unit high stage.
// All motion is procedural. Each leg has its own stance phase and joint chain.
const radians = Math.PI / 180;
const tau = Math.PI * 2;
const limit = (v) => Math.min(1, Math.max(0, v));
const round = (v) => Math.round(v * 100) / 100;
const move = (node, x, y, angle = 0, sx = 1, sy = sx) =>
  node.setAttribute(
    'transform',
    'translate(' +
      round(x) +
      ' ' +
      round(y) +
      ') rotate(' +
      round(angle) +
      ') scale(' +
      round(sx) +
      ' ' +
      round(sy) +
      ')',
  );
function pivot(node, x, y, a) {
  node.setAttribute('transform', 'rotate(' + round(a) + ' ' + x + ' ' + y + ')');
}

// Interpolated keys mark a change in contact or a shift in the dog's weight.
function pose(t, keys) {
  let i = 1;
  while (i < keys.length - 1 && t > keys[i][0]) i++;
  const a = keys[i - 1],
    b = keys[i],
    f = limit((t - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, n) => mix(v, b[n + 1], f));
}
function joint(x, y, a, b, direction) {
  const l = Math.max(1, Math.hypot(x, y));
  const reach = Math.min(a + b - 0.001, Math.max(Math.abs(a - b) + 0.01, l));
  const h = (a * a - b * b + reach * reach) / (2 * reach);
  const k = Math.sqrt(Math.max(0, a * a - h * h)) * direction;
  return [(x * h + y * k) / l, (y * h - x * k) / l];
}
function bone(node, x, y, X, Y, size) {
  move(node, x, y, Math.atan2(x - X, Y - y) / radians, 1, Math.hypot(X - x, Y - y) / size);
}
function leg(group, front, far, target) {
  const [foot, ankle, lower, upper] = group.children;
  const [x, y, a] = target;
  const bx = (front ? 104 : 0) + (far ? 4 : 0),
    by = far ? -5 : 0;
  move(foot, x, y, a);
  if (front) {
    const [u, v] = joint(x - bx, y - by, 46, 57, -1);
    bone(lower, bx, by, bx + u, by + v, 40);
    bone(ankle, bx + u, by + v, x, y, 46);
  } else {
    const X = x - 8 - (x - bx) * 0.31,
      Y = y - 27;
    const [u, v] = joint(X - bx, Y - by, 45, 37, 1);
    bone(upper, bx, by, bx + u, by + v, 41);
    bone(lower, bx + u, by + v, X, Y, 34);
    bone(ankle, X, Y, x, y, 22);
  }
}

// Heel strike, planted paw, toe-off and recovery. Trot in diagonal pairs and
// shorten the contact phase to let all four legs leave the ground briefly.
function step(f, front, far, y, angle) {
  const { gait = 0, distance = 0, running = false, bow = 0, sit = 0 } = f;
  const stride = running ? 190 : 142;
  const stance = running ? 0.41 : 0.54;
  const phase = (distance / stride + (far ? 0.5 : 0) + (front ? 0 : running ? 0.5 : 0.73)) % 1;
  const k = limit((phase - stance) / (1 - stance));
  const lift = Math.sin(k * Math.PI) * gait;
  const reach = (stride * stance) / 2;
  const x = phase < stance ? reach - stride * phase : mix(-reach, reach, ease(k));
  const stand = front ? (far ? -7 : 5) + 18 * bow - 37 * sit : (far ? 6 : -9) + 26 * sit;
  const groundX = (front ? 104 : 0) + mix(stand, x, gait) + (far ? 4 : 0);
  const groundY = 238 - (far ? 5 : 0) - lift * (running ? 36 : front ? 25 : 20) - y;
  const [u, v] = rotate(groundX, groundY, -angle);
  return [u, v, lift * (front ? 32 : 17) - angle];
}
function rotate(x, y, a) {
  const c = Math.cos(a * radians),
    s = Math.sin(a * radians);
  return [x * c - y * s, x * s + y * c];
}
// Hip x, hip y, tilt, head y. The front paws catch the bolster first;
// the hind legs push off the floor before curling above the cushion.
const climb = [
  [0, -332, 137, 0, -38],
  [0.22, -295, 151, -4, -34],
  [0.39, -271, 149, -17, -24],
  [0.57, -245, 141, -27, -18],
  [0.7, -223, 124, -24, -14],
  [0.88, -196, 98, -16, -11],
  [1.01, -172, 84, -7, -13],
  [1.16, -151, 80, 4, -21],
  [1.33, -123, 79, 6, -29],
  [1.5, -102, 84, 5, -27],
  [1.76, -77, 92, 1, -26],
  [1.96, -58, 101, -1, -20],
  [2.23, -48, 118, 0, -7],
];
const down = [
  [0, 48, 116, 0, -7],
  [0.25, 28, 95, 0, -20],
  [0.46, -5, 89, -1, -25],
  [0.64, -44, 93, -4, -22],
  [0.78, -78, 91, -8, -19],
  [0.94, -112, 96, 7, -24],
  [1.12, -153, 114, 19, -20],
  [1.32, -199, 152, 16, -24],
  [1.46, -226, 158, 13, 1],
  [1.53, -239, 155, 7, -6],
  [1.7, -268, 137, 0, -38],
];

// Contact cues for the floor, sofa arm and cushion are in world space.
// Convert each ankle target back into the moving hip frame before solving.
function climbStep(t, front, far, x, y, angle, d, ground) {
  const forward = d === 1;
  const k = (forward ? t : t - 9.5) - (far ? 0.115 : 0);
  const [X, Y, A] = forward
    ? front
      ? pose(k, [
          [0, -207, 238, 0],
          [0.17, -193, 215, 16],
          [0.35, -177, 148, -21],
          [0.48, -166, 108, -28],
          [0.59, -158, 111, 0],
          [0.75, -119, 113, 15],
          [0.94, -87, 145, 0],
          [1.06, -87, 145, 0],
          [1.24, -39, 117, 17],
          [1.42, -20, 145, 3],
          [1.6, 8, 146, 0],
          [1.86, 64, 132, 22],
          [2.1, 97, 145, 0],
          [2.23, 109, 147, 0],
        ])
      : pose(k, [
          [0, -304, 238, 0],
          [0.27, -283, 238, 0],
          [0.55, -265, 238, 8],
          [0.72, -252, 219, 23],
          [0.93, -226, 156, 42],
          [1.09, -196, 116, 30],
          [1.31, -141, 120, 5],
          [1.48, -105, 144, 0],
          [1.72, -95, 144, 0],
          [2.05, -39, 140, 9],
          [2.23, -28, 148, 5],
        ])
    : front
      ? pose(k, [
          [0, -108, 147, 0],
          [0.22, -100, 146, 0],
          [0.42, -121, 117, 6],
          [0.56, -148, 110, 0],
          [0.76, -158, 110, 0],
          [0.91, -225, 125, 24],
          [1.17, -307, 202, -14],
          [1.32, -325, 238, -12],
          [1.56, -325, 238, 0],
          [1.7, -365, 238, 0],
        ])
      : pose(k, [
          [0, 34, 148, 0],
          [0.25, 15, 144, 6],
          [0.46, -14, 144, 0],
          [0.71, -66, 124, 14],
          [0.89, -113, 144, 0],
          [1.02, -154, 109, 0],
          [1.22, -173, 128, 26],
          [1.36, -198, 181, 31],
          [1.56, -244, 238, 0],
          [1.7, -269, 238, 0],
        ]);
  const [u, v] = rotate((X - x) * d + (far ? 4 : 0), Y - y - (far ? 5 : 0), -angle);
  const influence = swing(t, 0, 0.2) * (1 - swing(t, 11, 11.2));
  const under = Math.max(v, (front ? 22 : 34) - (far ? 5 : 0));
  return [mix(ground[0], u, influence), mix(ground[1], under, influence), mix(ground[2], A - angle, influence)];
}
const blinkAt = (t) => 1 - 0.97 * Math.max(0, Math.cos((t * tau) / 4.7)) ** 207;
const look = (t) => 7 * Math.sin(t * 0.83) * Math.max(0, Math.cos(t * 0.58)) ** 2;
function sitAndLie(parts, f, time, blink, ready) {
  const { c, sit, lie = 0, nap = 0, ball } = f;
  const breath = Math.sin((time * tau) / 3.2);
  const curious = look(time);
  const wag = (1 + Math.sin(time * 7.9)) * Math.max(0, Math.cos(time * 1.1)) ** 2;
  const x = -c;
  const sitY = -166 + breath * 1.6;
  const blend = swing(lie, 0.44, 0.56);
  const sx = 1 - 0.12 * (1 - sit);
  const sy = 1 - 0.12 * (1 - sit) - 0.29 * lie;
  move(parts.sit, x, 250, 0, sx, sy);
  // Keep the muzzle on a single arc as the shoulders turn to face us.
  const turn = f.d * 48 * (1 - swing(sit, 0.42, 0.94));
  const headX = turn + 57 * swing(lie, 0.06, 0.48);
  move(parts.sitHead, headX, sitY + lie * 22, curious);
  move(parts.sitEyes, 0, -26 * (1 - blink), 0, 1, blink);
  move(parts.sitTongue, 0, 0, 0, 1, 0.96 + 0.04 * Math.sin(time * 11));
  parts.sitTongue.setAttribute('opacity', ball == null ? 0 : 1);
  pivot(parts.sitTail, -43, -29, 7.5 * wag);
  if (lie > 0) {
    const openness = blink * (1 - nap);
    move(parts.lie, x, 250, 0, 1, 1 + 0.013 * breath);
    move(parts.lieHead, 57 + 10 * nap, -86 + 50 * nap - 91 * (1 - lie), curious * (1 - nap) - 4 * nap);
    parts.lieEyes.setAttribute('opacity', openness);
    parts.lieClosed.setAttribute('opacity', 1 - openness);
    pivot(parts.lieTail, -77, -27, 4.7 * wag * (1 - 0.82 * nap));
  }
  parts.sit.setAttribute('opacity', ready * (1 - blend));
  parts.lie.setAttribute('opacity', blend);
  return [x + sx * headX, 250 + (sitY + 27) * sy];
}
export function mountFly(stage) {
  const svg = stage.querySelector('svg');
  const button = stage.querySelector('.sd-dog');
  const parts = Object.fromEntries(
    [...stage.querySelectorAll('[data-fly]')].map((node) => [node.dataset.fly, node]),
  );
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let day;
  let width = 960,
    scale = 1,
    time = 0,
    paused = false;
  let running = false,
    visible = true,
    frame = 0,
    last = 0,
    resting = false;
  const { walker, rest, shadow, cushionShadow, ball } = parts;
  const hit = (x, y, w, h) => {
    const left = Math.max(0, Math.min(width - 44 / scale, 218 - x - w / 2)),
      top = Math.max(0, y - h / 2);
    button.style.transform = 'translate(' + round(left * scale) + 'px,' + round(top * scale) + 'px)';
    button.style.width = round(scale * Math.min(w, width - left)) + 'px';
    button.style.height = round(scale * Math.min(h, 256 - top)) + 'px';
  };

  function measure() {
    if (!stage.clientHeight || !stage.clientWidth) return;
    scale = stage.clientHeight / 256;
    width = stage.clientWidth / scale;
    svg.setAttribute('viewBox', '0 0 ' + width + ' 256');
    move(parts.world, 218, 0, 0, -1, 1);
    // Keep his current activity and progress through it on rotation.
    const next = routine(width);
    if (day) {
      const current = day.at(time);
      const clip = next.clips[day.clips.indexOf(current.clip)];
      time = clip.start + (clip.length * current.elapsed) / current.clip.length;
    } else time = next.start;
    day = next;
    draw();
  }
  function draw() {
    if (!day) return;
    const clock = motion.matches ? 1 : time;
    const f = motion.matches ? { sofa: 5.8, drop: 6.49 } : day.at(time);
    const { sofa: t, gait = 0, running: fast = false, distance = 0, bow = 0, sit = 0, lie = 0 } = f;
    const onSofa = t !== undefined;
    const sleeping = onSofa && t > 2.16 && t < 9.55;
    const seated = swing(sit, 0.44, 0.57);
    const d = onSofa ? (t < 8.8 ? 1 : -1) : f.d;
    const blink = blinkAt(clock);
    const phase = distance / (fast ? 190 : 142);
    const bounce = gait * (fast ? -9 * Math.cos(phase * tau * 2) : 2 * Math.cos(phase * tau * 2));
    const body = onSofa
      ? d > 0
        ? pose(t, climb)
        : pose(t - 9.5, down)
      : [-f.c - d * 52, 137 + bounce + 2 * bow + 42 * sit, 32 * bow - 18 * sit, -38 + 20 * bow];
    const [x, y, angle, headY] = body;
    shadow.setAttribute('cx', onSofa ? x + d * 38 : -f.c);
    shadow.setAttribute('rx', 144 - 54 * sit + 52 * lie);
    shadow.setAttribute('opacity', sleeping ? 0 : limit((y - 86) / 56));
    cushionShadow.setAttribute('opacity', sleeping ? 1 : onSofa ? limit((164 - y) / 60) : 0);
    walker.setAttribute('opacity', sleeping ? 0 : 1 - seated);
    rest.setAttribute('opacity', sleeping ? 1 : 0);
    // Slow down only once the weight has settled and the ball has stopped.
    resting = (sleeping && (t === 4 || t === 8.65)) || (sit === 1 && !f.hop && (lie === 0 || lie === 1));
    let mouthX = x,
      mouthY = y;
    const carried = f.drop !== undefined ? 1 - swing(f.drop, 0, 0.12) : Number(f.ball == null);
    if (!sleeping && seated < 1) {
      const narrow = 1 - 0.8 * sit;
      const hip = x + d * 52 * (1 - narrow);
      move(walker, hip, y, d * angle, d * narrow, 1);
      const low = onSofa ? swing(t, 1.56, 2.23) * (1 - swing(t, 9.5, 10.02)) : 0;
      const headX = 149 + low * 8 + bow * 7 - 27 * sit;
      const nod =
        (2 * Math.sin(clock * 4.25) + 3 * gait * Math.sin(phase * tau * 2)) * (1 - bow) +
        12 * bow +
        8 * low +
        7 * Math.sin(Math.PI * carried);
      move(parts.head, headX, headY, nod, 1 / narrow, 1);
      pivot(parts.ear, -24, -23, (4 + gait * 5) * Math.sin(clock * 10) - angle * 0.58);
      pivot(parts.tongue, 14, 21, 5 * Math.sin(clock * 14));
      parts.tongue.setAttribute('opacity', (1 - carried) * (1 - bow));
      move(parts.eyes, 0, -12 * (1 - blink), 0, 1, blink);
      const wag = Math.sin(clock * tau * (fast ? 1.7 : 1.04));
      move(parts.tail, -24, -11, 6 + wag * (10 + gait * 4) + low * 16 - 14 * bow, 1 - 0.056 * wag, 1);
      for (const front of [false, true])
        for (const far of [false, true]) {
          const group = parts[(front ? 'front' : 'back') + (far ? 'Far' : '')];
          const target = step(f, front, far, y, angle);
          leg(group, front, far, onSofa ? climbStep(t, front, far, x, y, angle, d, target) : target);
        }
      const [mx, my] = rotate(16, 27, nod);
      const [u, v] = rotate(headX * narrow + mx, headY + my, angle);
      mouthX = hip + d * u;
      mouthY = y + v;
    }
    if (sit > 0) {
      const [sx, sy] = sitAndLie(parts, f, clock, blink, seated);
      mouthX = mix(mouthX, sx, seated);
      mouthY = mix(mouthY, sy, seated);
    } else {
      parts.sit.setAttribute('opacity', 0);
      parts.lie.setAttribute('opacity', 0);
    }
    // Carry, release, roll and retrieve the same ball. Its centre sits one
    // radius above the floor when it's neither bouncing nor in Fly's mouth.
    let bx = mouthX,
      by = mouthY,
      spin = 8 * Math.sin(phase * tau);
    if (f.drop >= 0) {
      const release = limit(f.drop / 0.44),
        roll = limit((f.drop - 0.44) / 1.7);
      const first = limit((f.drop - 0.44) / 0.43),
        next = limit((f.drop - 0.87) / 0.27);
      bx = mix(-274, -188, release) - 214 * (1 - (1 - roll) ** 2);
      by = 126 + release * release * 111 - 24 * Math.sin(first * Math.PI) - 6 * Math.sin(next * Math.PI);
      spin = 180 * release + 4.1 * (bx + 188);
    } else if (f.ball != null) {
      bx = -f.ball;
      by = 237 - (f.hop || 0);
      spin = f.spin || 0;
    }
    move(ball, bx, by, spin);
    parts.ballShadow.setAttribute('cx', bx);
    parts.ballShadow.setAttribute('opacity', limit((by - 170) / 70));
    // The paw curl, shoulder roll, lolling head and breath have separate arcs.
    if (sleeping) {
      const roll = swing(t, 2.15, 3.01),
        wake = swing(t, 7.7, 8.52),
        turn = swing(t, 9, 9.55);
      const flop = Math.sin((t - 3.01) * 14) * Math.exp(-Math.max(0, t - 3.01) * 4) * (t >= 3.01 ? 1 : 0);
      const calm = roll * (1 - wake);
      const twitch = Math.sin(clock * 10) * Math.max(0, Math.cos(clock * 0.92)) ** 16;
      const breath = Math.sin(((clock - 0.7) * tau) / 3.1) * calm;
      const seated = wake - turn;
      const frontal = swing(t, 8.1, 8.4) * (1 - swing(t, 9.25, 9.55));
      const headX = 102 * (1 - wake - turn);
      const neckY = mix(-7, 42, calm) + flop * 6 - seated * 45;
      const tilt = mix(10, 169, calm) - turn * 23 + Math.sin(roll * Math.PI) * 12 + seated * (-10 + look(clock));
      const sideScale = (1 - 0.6 * seated) * (t < 8.7 ? 1 : -1);
      move(rest, 0, 121 + breath * 1.8);
      move(parts.sleepBody, 0, 0, 0, sideScale, 1);
      move(parts.fold, 0, 0, 0, sideScale, 1);
      parts.seated.setAttribute('opacity', frontal);
      parts.hello.setAttribute('opacity', wake > 0.9 ? 1 : 0);
      parts.grin.setAttribute('opacity', wake > 0.9 ? 0 : 1);
      parts.fold.setAttribute('opacity', 1 - frontal);
      parts.sleepTail.setAttribute('opacity', 1 - frontal);
      parts.pawUp.setAttribute('opacity', 1 - frontal);
      parts.hindUp.setAttribute('opacity', 1 - frontal);
      parts.frontUp.setAttribute('opacity', 1 - frontal);
      move(parts.hello, 0, 0, 0, 1, 1 + Math.sin(clock * 3) * 0.03);
      move(parts.sofaEyes, 0, -26 * (1 - blink), 0, 1, blink);
      pivot(parts.leftFlap, -34, -19, -42 * seated);
      pivot(parts.rightFlap, 34, -19, 42 * seated);
      move(parts.sleepBack, 0, 0, 0, 1, 1 + breath * 0.033);
      pivot(parts.hindUp, -79, -9, -66 * (1 - calm) + flop * 8 + twitch * 7);
      pivot(parts.frontUp, 42, -16, 89 * (1 - calm) + breath * 3 + flop * 11);
      pivot(parts.pawUp, -65, 0, -54 * (1 - calm) - breath * 1.4 - twitch * 3);
      pivot(parts.sleepTail, -87, 15, -26 * (1 - calm) + twitch * 9 + Math.sin(clock * 1.6) * 2);
      move(
        parts.sleepHead,
        headX,
        neckY + Math.sin(clock * 2.3) * seated * 2,
        tilt,
        1 + 0.2 * calm + 0.12 * seated,
      );
      pivot(parts.foreFold, 40, 13, 105 * (1 - calm) - breath * 4 + flop * 10);
    }

    if (sleeping) hit(0, 131, 383, 213);
    else if (seated) hit(-f.c, 135 + lie * 42, 190 + 130 * lie, 225 - 73 * lie);
    else hit(x + d * 48, y + 4, 337, 212);
  }
  function tick(stamp) {
    const delta = last ? stamp - last : 0;
    // Quiet poses only need a handful of frames for breathing and blinks.
    if (!last || delta >= (resting ? 65 : 15)) {
      time += Math.min(0.125, delta / 1000);
      last = stamp;
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    last = 0;
    if (!running || !visible || document.hidden) return;
    draw();
    if (!paused && !motion.matches) frame = requestAnimationFrame(tick);
  }
  function hold(flag) {
    paused = flag;
    update();
  }
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') hold(true);
  });
  button.addEventListener('pointerleave', () => hold(false));
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) hold(true);
  });
  button.addEventListener('blur', () => hold(false));
  motion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new ResizeObserver(measure).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(stage);
  return {
    setActive(active) {
      running = active;
      paused = false;
      if (active) measure();
      update();
    },
  };
}
