// Five illustrated stops. The distance between stops is narrative, not metric.
export function mountScale(host) {
  const chapters = [
    [
      'The soundboard',
      'I can feel the weight of my Taylor in my hands. Where does that mass come from? Let’s zoom in on the wood.',
    ],
    [
      'Cellulose',
      'Inside the wood, long chains of cellulose form tiny bundles. Pick a carbon atom in one of those chains.',
    ],
    [
      'A carbon atom',
      'Blow that atom up to the size of a concert hall. Its nucleus would be smaller than a guitar pick, yet hold almost all the mass.',
    ],
    [
      'The nucleus',
      'Here’s carbon-12. Six protons in gold, six neutrons in blue. Where does a single proton get its mass?',
    ],
    [
      'Inside a proton',
      'Most of its mass comes from the energy of quarks and gluons moving and interacting. The same goes for a neutron. That’s most of my guitar. And most of my hands.',
    ],
  ];
  const root = document.createElement('div');
  root.className = 'vkZoom';
  root.innerHTML = `
    <div class="vzPlate">
      <canvas width="1000" height="520" aria-hidden="true"></canvas>
      <span aria-hidden="true"></span><small>Illustration · not to scale</small>
    </div>
    <div class="vzTrack">
      <button type="button" aria-label="Zoom out">−</button>
      <input type="range" min="0" max="4" value="0" step="1" aria-label="Zoom into the wood">
      <button type="button" aria-label="Zoom in">+</button>
    </div>
    <div aria-live="polite" aria-atomic="true"><h3></h3><p></p></div>`;
  host.replaceChildren(root);
  const canvas = root.querySelector('canvas'),
    screen = canvas.getContext('2d');
  const range = root.querySelector('input'),
    [minus, plus] = root.querySelectorAll('button');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tau = 2 * Math.PI,
    navy = '#071a2b',
    gold = '#ffbf64',
    ice = '#8edaff';
  const plates = [];
  let seed = 4495;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function paint(step) {
    const plate = canvas.cloneNode(),
      c = plate.getContext('2d');
    c.scale(2, 2);
    c.translate(250, 130);
    const rect = (color) => {
      c.fillStyle = color;
      c.fillRect(-250, -130, 500, 260);
    };
    function circle(x, y, r, color, stroke, w = 1) {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      if (color) {
        c.fillStyle = color;
        c.fill();
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = w;
        c.stroke();
      }
    }
    function line(color, w, ...a) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      if (a.length === 4) c.lineTo(a[2], a[3]);
      else c.bezierCurveTo(...a.slice(2));
      c.stroke();
    }
    function glow(x, y, r, ...colors) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
      return g;
    }
    function pearl(x, y, r, warm) {
      const color = warm ? gold : ice;
      circle(x, y, r * 1.6, glow(x, y, r * 1.6, color + '88', color + '00'));
      circle(
        x,
        y,
        r,
        glow(x - r * 0.35, y - r * 0.42, r * 1.6, '#fffddd', color, warm ? '#a64b20' : '#21679e', navy),
        color,
        0.9,
      );
      for (let i = 0; i < 32; i++) {
        const a = i * 0.058;
        line(
          '#06192955',
          0.7,
          x + Math.cos(a) * r * 0.95,
          y + Math.sin(a) * r * 0.95,
          x + Math.cos(a + 0.04) * r * 0.76,
          y + Math.sin(a + 0.04) * r * 0.76,
        );
      }
    }
    rect(glow(0, 0, 220, '#215a77', '#0d2f49', navy));
    if (step === 0) {
      c.save();
      c.rotate(-0.25);
      c.fillStyle = '#d78a42';
      c.fillRect(-330, -230, 660, 460);
      for (let y = -230; y < 230; y += 0.48 + rand() * 1.9) {
        const offset = Math.sin(y / 16) * 7;
        line(
          rand() < 0.6 ? '#542a1566' : '#ffeaba88',
          rand() * 1.7,
          -330,
          y,
          -140,
          y + offset,
          90,
          y - 13 + offset * 0.5,
          330,
          y + 12,
        );
      }
      for (let i = 0; i < 2500; i++) {
        const x = rand() * 600 - 300,
          y = rand() * 400 - 200;
        line(rand() < 0.5 ? '#5d2f1455' : '#fff1cb66', rand() * 0.9, x, y, x + rand() * 22, y + 0.4);
      }
      // Rosette, sound hole, and the six strings of the instrument.
      const hole = -175;
      for (const [r, w, color] of [
        [145, 1, navy],
        [141, 2, '#763c1e'],
        [132, 10, navy],
        [132, 6, '#efca89'],
        [122, 1, navy],
        [119, 2, navy],
        [111, 4, '#67371e'],
      ])
        circle(hole, 0, r, null, color, w);
      c.setLineDash([2, 4]);
      circle(hole, 0, 132, null, '#193d4a', 5);
      c.setLineDash([]);
      circle(hole, 0, 110, glow(hole, 0, 110, '#214963', navy, '#080e13'));
      for (let i = 0; i < 6; i++) {
        const y = (i - 2.5) * 33,
          w = 2.1 - i * 0.23;
        line('#34190e66', w + 1, -330, y + 5, 330, y + 5);
        line('#55432f', w + 1, -330, y, 330, y);
        line(i < 3 ? '#ffefa8' : '#e1ecfd', w, -330, y - 0.5, 330, y - 0.5);
      }
      c.restore();
    } else if (step === 1) {
      c.save();
      c.rotate(-0.43);
      for (let row = -5; row <= 5; row++) {
        const y = row * 52;
        const col = row === 0 ? gold : ice;
        for (let i = 0; i < 38; i++) {
          const s = rand() * 40 - 20;
          line(
            col + (row === 0 ? '80' : '41'),
            rand() + 0.3,
            -320,
            y + s,
            -90,
            y - s * 2 + 12,
            90,
            y + s * 2 - 12,
            320,
            y - s,
          );
        }
        // Repeating ring motifs suggest chains rather than a chemical formula.
        for (let x = -300; x < 310; x += 30) {
          const cy = y - Math.sin(x / 90) * 6;
          for (let j = 0; j < 6; j++) {
            const a = (j * tau) / 6,
              b = a + tau / 6;
            line(col, 1, x + 11 * Math.cos(a), cy + 11 * Math.sin(a), x + 11 * Math.cos(b), cy + 11 * Math.sin(b));
            circle(x + 11 * Math.cos(a), cy + 11 * Math.sin(a), 1.8, navy, col, 0.8);
          }
          line(col, 1, x + 11, cy, x + 19, y - Math.sin((x + 30) / 90) * 6);
        }
      }
      c.restore();
    } else if (step === 2) {
      // A diffuse electron cloud, with the nucleus exaggerated for visibility.
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12000; i++) {
        const a = rand() * tau,
          r = Math.abs(Math.log(rand())) * 36 + rand() * 43;
        circle(Math.cos(a) * r, Math.sin(a) * r, 0.25 + rand() * 0.65, '#57baff74');
      }
      c.globalCompositeOperation = 'source-over';
      circle(0, 0, 30, glow(0, 0, 30, gold, '#e9984600'));
      pearl(0, 0, 4, true);
    } else if (step === 3) {
      for (const [x, y, warm] of [
        [-12, -73, 0],
        [49, -53, 1],
        [-64, -29, 1],
        [72, 10, 0],
        [-60, 44, 0],
        [10, 72, 1],
        [-26, -34, 0],
        [24, -34, 0],
        [-40, 17, 1],
        [39, 16, 1],
        [0, 40, 0],
        [0, 0, 1],
      ])
        pearl(x, y, 27, warm);
    } else {
      circle(0, 0, 99, glow(0, 0, 99, navy, '#276995', '#14466a', '#103654'), ice, 0.8);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 170; i++) {
        c.rotate(0.39);
        const z = i < 86 ? 85 + rand() * 12 : rand() * 87;
        line(
          i % 3 ? '#64ccff37' : '#ffc76b6a',
          rand() * 1.1,
          -z,
          0,
          -z,
          z * (rand() - 0.5) * 5,
          z,
          z * (rand() - 0.5) * 5,
          z,
          0,
        );
      }
      c.restore();
      for (const [x, y, label] of [
        [-41, -19, 'u'],
        [35, -31, 'u'],
        [13, 47, 'd'],
      ]) {
        pearl(x, y, 16, true);
        c.fillStyle = navy;
        c.font = 'italic 19px RoomSerif, serif';
        c.textAlign = 'center';
        c.fillText(label, x, y + 5);
      }
    }
    rect(glow(0, 0, 245, '#03142100', '#05152710', '#041422bb'));
    for (let i = 0; i < 6500; i++) {
      c.fillStyle = rand() < 0.6 ? '#ffefbc46' : '#05142566';
      c.fillRect(rand() * 500 - 250, rand() * 260 - 130, 0.65, 0.65);
    }
    // Etched lens markings.
    for (let i = 0; i < 120; i++) {
      c.rotate(tau / 120);
      line('#ffefc991', 0.65, 0, 111, 0, i % 5 ? 114 : 119);
    }
    if (step < 4) {
      circle(0, 0, 23, null, '#0615238c', 2.4);
      circle(0, 0, 23, null, '#fff7dd', 1);
      for (let i = 0; i < 4; i++) {
        c.rotate(tau / 4);
        line('#fff7dd', 1.2, 0, 19, 0, 28);
      }
    }
    return plate;
  }

  let position = 0,
    frame;
  function render(value) {
    position = value;
    screen.fillStyle = navy;
    screen.fillRect(0, 0, 1000, 520);
    const lower = Math.floor(value),
      t = value - lower;
    function layer(n, opacity) {
      const scale = Math.exp((value - n) * 1.6);
      screen.globalAlpha = opacity;
      screen.drawImage((plates[n] ??= paint(n)), 500 * (1 - scale), 260 * (1 - scale), 1000 * scale, 520 * scale);
      screen.globalAlpha = 1;
    }
    layer(lower, 1);
    if (t) {
      layer(lower + 1, Math.min(1, t * 1.35));
      // The lens closes over the edges as one drawing gives way to the next.
      const r = 260 * Math.exp((t - 1) * 1.6);
      const mask = screen.createRadialGradient(500, 260, r * 0.55, 500, 260, r);
      mask.addColorStop(0, navy + '00');
      mask.addColorStop(1, navy);
      screen.globalAlpha = Math.min(1, t * 3, (1 - t) * 4);
      screen.fillStyle = mask;
      screen.fillRect(0, 0, 1000, 520);
      screen.globalAlpha = 1;
    }
  }
  function select(index) {
    cancelAnimationFrame(frame);
    const [title, body] = chapters[index];
    range.value = index;
    range.setAttribute('aria-valuetext', title);
    range.style.setProperty('--pos', index * 25 + '%');
    minus.disabled = !index;
    plus.disabled = index === 4;
    root.querySelector('span').textContent = '0' + (index + 1) + ' / 05';
    root.querySelector('h3').textContent = title;
    root.querySelector('p').textContent = body;
    if (reduced.matches || position === index) return render(index);
    const from = position,
      start = performance.now();
    function animate(now) {
      const t = Math.min(1, Math.max(0, now - start) / (530 + Math.abs(index - from) * 110));
      if (t === 1) return render(index);
      render(from + ((index - from) * (1 - Math.cos(t * Math.PI))) / 2);
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }
  range.oninput = () => select(range.valueAsNumber);
  minus.onclick = () => select(range.valueAsNumber - 1);
  plus.onclick = () => select(range.valueAsNumber + 1);
  select(0);
  return () => {
    cancelAnimationFrame(frame);
    root.remove();
  };
}
