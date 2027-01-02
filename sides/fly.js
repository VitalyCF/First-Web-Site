// Foot contacts, furniture and the click target share a 256-unit high stage.
// All motion is procedural. Each leg has its own stance phase and joint chain.
const radians = Math.PI / 180;
const tau = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const limit = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => limit(t) ** 2 * (3 - 2 * limit(t));
const swing = (t, a, b) => ease((t - a) / (b - a));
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
    const [u, v] = joint(x - bx, y - by, 40, 46, -1);
    bone(lower, bx, by, bx + u, by + v, 40);
    bone(ankle, bx + u, by + v, x, y, 46);
  } else {
    const X = x - 8 - (x - bx) * 0.31,
      Y = y - 20;
    const [u, v] = joint(X - bx, Y - by, 41, 34, 1);
    bone(upper, bx, by, bx + u, by + v, 41);
    bone(lower, bx + u, by + v, X, Y, 34);
    bone(ankle, X, Y, x, y, 22);
  }
}
function step(phase, front, far) {
  const f = (phase + (far ? 0.5 : 0) + (front ? 0 : 0.73)) % 1;
  const k = limit((f - 0.52) / 0.48),
    lift = Math.sin(Math.PI * k);
  const x = f < 0.52 ? 36 - 138 * f : mix(-35.76, 36, ease(k));
  return [
    (front ? 104 : 0) + x + (far ? 4 : 0),
    75 - (far ? 5 : 0) - lift * (front ? 24 : 19),
    lift * (front ? 32 : 17),
  ];
}
function rotate(x, y, a) {
  const c = Math.cos(a * radians),
    s = Math.sin(a * radians);
  return [x * c - y * s, x * s + y * c];
}
// Hip x, hip y, tilt, head y. The front paws catch the bolster first;
// the hind legs push off the floor before curling above the cushion.
const climb = [
  [0, -332, 163, 0, -38],
  [0.22, -295, 170, -4, -34],
  [0.39, -271, 158, -17, -24],
  [0.57, -245, 141, -27, -18],
  [0.7, -223, 116, -24, -14],
  [0.88, -196, 94, -16, -11],
  [1.01, -172, 80, -7, -13],
  [1.16, -151, 73, 4, -21],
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
  [1.46, -226, 169, 13, 1],
  [1.53, -239, 172, 7, -6],
  [1.7, -268, 162, 0, -38],
];

export function mountFly(stage) {
  const svg = stage.querySelector('svg');
  const button = stage.querySelector('.sd-dog');
  const parts = Object.fromEntries(
    [...stage.querySelectorAll('[data-fly]')].map((node) => [node.dataset.fly, node]),
  );
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const run = 162,
    stride = 138;
  let width = 960,
    sofa = 0,
    scale = 1,
    time = 0,
    paused = false;
  let running = false,
    visible = true,
    frame = 0,
    last = 0,
    started = false;
  const { walker, rest, shadow, cushionShadow, ball } = parts;
  const hit = (x, y, w, h) => {
    const left = Math.max(0, Math.min(width - 44 / scale, width - sofa - x - w / 2)),
      top = Math.max(0, y - h / 2);
    button.style.transform = 'translate(' + round(left * scale) + 'px,' + round(top * scale) + 'px)';
    button.style.width = round(scale * Math.min(w, width - left)) + 'px';
    button.style.height = round(scale * Math.min(h, 256 - top)) + 'px';
  };
  function measure() {
    if (!stage.clientHeight || !stage.clientWidth) return;
    scale = stage.clientHeight / 256;
    width = stage.clientWidth / scale;
    sofa = width - 218;
    svg.setAttribute('viewBox', '0 0 ' + width + ' 256');
    move(parts.world, 218, 0, 0, -1, 1);
    move(parts.sofa, 0, 0);
    // Begin close enough to see the climb even on a widescreen display.
    if (!started) {
      time = -Math.min(3.35, Math.max(0.5, (sofa - 455) / run));
      started = true;
    }
    if (time < 0) time = Math.max(time, -Math.max(0.5, (sofa - 204) / run));
    draw();
  }
  function draw() {
    const approach = (sofa + 210 - 332) / run;
    const exit = (sofa + 152 - 268) / run;
    const end = 11.2 + exit;
    if (time > end) time = -approach;
    const t = motion.matches ? 5.8 : time;
    const forward = t < 8.8;
    const d = forward ? 1 : -1;
    const climbing = t >= 0 && t < 2.23;
    const dropping = t >= 9.5 && t < 11.2;
    const sleeping = t > 2.16 && t < 9.55;
    const resting = Number(sleeping);
    const phase = (((((t - (forward ? 0 : 11.2)) * run) / stride) % 1) + 1) % 1;
    const bounce = Math.cos(phase * tau * 2);
    const p =
      t < 0
        ? [-332 + run * t, 162 + bounce * 2, 0, -38 + bounce * 2]
        : t < 8.8
          ? pose(t, climb)
          : t <= 11.2
            ? pose(t - 9.5, down)
            : [-268 - (t - 11.2) * run, 162 + bounce * 2, 0, -38 + bounce * 2];
    const [x, y, angle, headY] = p;
    shadow.setAttribute('cx', x + d * 38);
    shadow.setAttribute('opacity', limit((y - 92) / 72));
    cushionShadow.setAttribute('opacity', limit((169 - y) / 48));
    walker.setAttribute('opacity', 1 - resting);
    rest.setAttribute('opacity', resting);
    const drop = swing(t, -0.69, -0.57);
    const pickup = 1 - swing(t, 10.6, 10.9);
    const carried = 1 - drop * pickup;
    if (resting < 1) {
      move(walker, x, y, d * angle, d, 1);
      const low = swing(t, 1.56, 2.23) * (1 - swing(t, 9.5, 10.02));
      const headX = 149 + low * 8;
      const nod =
        Math.sin(t * tau * 1.25) * 2 +
        8 * low +
        7 * Math.sin(Math.PI * carried) +
        10 * swing(t, 10.67, 10.92) * (1 - swing(t, 10.96, 11.18));
      move(parts.head, headX, headY, nod);
      pivot(parts.ear, -24, -23, 4 * Math.sin(t * tau * 2.35) - angle * 0.58);
      pivot(parts.tongue, 14, 21, 5 * Math.sin(t * tau * 2.4));
      parts.tongue.setAttribute('opacity', 1 - carried);
      const blink = 1 - 0.96 * Math.pow(Math.max(0, Math.cos(((t - 0.05) * tau) / 3.5)), 150);
      move(parts.eyes, 0, -8 * (1 - blink), 0, 1, blink);
      move(
        parts.tail,
        -24,
        -11,
        11 + Math.sin(t * tau * 1.15) * 12 + low * 16,
        1 - 0.08 * Math.cos(t * tau * 1.15),
        1,
      );
      for (const front of [false, true])
        for (const far of [false, true]) {
          const group = parts[(front ? 'front' : 'back') + (far ? 'Far' : '')];
          const ground = step(phase, front, far);
          ground[1] += 163 - y;
          let goal = ground;
          if (climbing || dropping || low > 0) {
            const f = far ? 0.115 : 0;
            const k = forward ? t - f : t - 9.5 - f;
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
            // Tuck a paw underneath the body instead of folding a joint through it.
            const under = Math.max(v, (front ? 22 : 34) - (far ? 5 : 0));
            goal = [
              mix(ground[0], u, influence),
              mix(ground[1], under, influence),
              mix(ground[2], A - angle, influence),
            ];
          }
          leg(group, front, far, goal);
        }
    }
    const [mouthX, mouthY] = rotate(165, headY + 27, angle);
    // Deflect the ball off the bolster, then let its two bounces die away.
    const release = limit((t + 0.69) / 0.44);
    const rollBall = limit((t + 0.25) / 1.7);
    const hop = limit((t + 0.25) / 0.43),
      hopAgain = limit((t - 0.18) / 0.27);
    const bx = -278 + 90 * release - 187 * (1 - (1 - rollBall) ** 2);
    const by = 151 + release * release * 86 - 24 * Math.sin(hop * Math.PI) - 6 * Math.sin(hopAgain * Math.PI);
    const holding = t < -0.69 ? 1 : swing(t, 10.88, 10.97);
    move(
      ball,
      mix(bx, x + d * mouthX, holding),
      mix(by, y + mouthY, holding),
      holding ? 17 * Math.sin(phase * tau) : 180 * release + 5 * (bx + 188),
    );
    parts.ballShadow.setAttribute('cx', bx);
    parts.ballShadow.setAttribute('opacity', holding ? 0 : limit((by - 170) / 70));
    // The paw curl, shoulder roll, lolling head and breath have separate arcs.
    if (sleeping) {
      const roll = swing(t, 2.15, 3.01),
        wake = swing(t, 7.7, 8.52),
        turn = swing(t, 9, 9.55);
      const flop = Math.sin((t - 3.01) * 14) * Math.exp(-Math.max(0, t - 3.01) * 4) * (t >= 3.01 ? 1 : 0);
      const calm = roll * (1 - wake);
      const twitch = Math.sin(t * tau * 3) * Math.pow(Math.max(0, Math.cos(t * 2.1)), 8);
      const breath = Math.sin(((t - 0.7) * tau) / 3.1) * calm;
      const seated = wake - turn;
      const frontal = swing(t, 8.1, 8.4) * (1 - swing(t, 9.25, 9.55));
      const headX = 102 * (1 - wake - turn);
      const neckY = mix(-7, 42, calm) + flop * 6 - seated * 45;
      const tilt =
        mix(10, 169, calm) - turn * 23 + Math.sin(roll * Math.PI) * 12 + seated * (-10 + 5 * Math.sin(t * 7));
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
      move(parts.hello, 0, 0, 0, 1, 1 + Math.sin(t * 12) * 0.03);
      pivot(parts.leftFlap, -34, -19, -42 * seated);
      pivot(parts.rightFlap, 34, -19, 42 * seated);
      move(parts.sleepBack, 0, 0, 0, 1, 1 + breath * 0.033);
      pivot(parts.hindUp, -79, -9, -66 * (1 - calm) + flop * 8 + twitch * 7);
      pivot(parts.frontUp, 42, -16, 89 * (1 - calm) + breath * 3 + flop * 11);
      pivot(parts.pawUp, -65, 0, -54 * (1 - calm) - breath * 1.4 - twitch * 3);
      pivot(parts.sleepTail, -87, 15, -26 * (1 - calm) + twitch * 9 + Math.sin(t * 4) * 2);
      move(parts.sleepHead, headX, neckY + Math.sin(t * 8) * seated * 2, tilt, 1 + 0.2 * calm + 0.12 * seated);
      pivot(parts.foreFold, 40, 13, 105 * (1 - calm) - breath * 4 + flop * 10);
    }
    hit(mix(x + d * 48, 0, resting), mix(y - 3, 131, resting), mix(305, 383, resting), mix(181, 205, resting));
  }
  function tick(stamp) {
    if (last) time += Math.min(0.055, (stamp - last) / 1000);
    last = stamp;
    draw();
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
