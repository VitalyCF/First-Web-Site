// The two surfaces share the same groove spacing, pressing and studio lights.
export function drawVinyl(canvas, print) {
  const size = canvas.width,
    ctx = canvas.getContext('2d');
  const film = ctx.createImageData(size, size),
    pixels = film.data;
  let seed = 719;
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5;
  const bell = (t) => Math.exp(-t * t);

  // Sample the cutting profile at subpixel resolution on a 600-unit radius.
  const grooves = new Float32Array(4801);
  let phase = 0,
    pitch = 1.5,
    grain = 0;
  for (let i = 0; i < grooves.length; i++) {
    const r = i / 8;
    if (i % 32 === 0) pitch = 1.6 + noise() * 0.93;
    if (i % 11 === 0) grain = noise() * 0.36;
    phase += pitch / 8;
    const cut = Math.sin(phase);
    let g =
      1 + 0.32 * cut + 0.12 * Math.sin(phase * 2) + grain + 0.12 * Math.cos(r * 0.71) + 0.05 * Math.sin(r * 0.37);
    for (const gap of [246, 307, 376, 422, 504, 578]) {
      const d = Math.abs(r - gap);
      if (d < 4) g = 0.1 + 0.95 * bell((d - 2.85) / 0.75) + 0.57 * bell(d / 0.55);
    }
    if (r < 205) g = 0.1 + 0.85 * bell((r - 203) / 0.9);
    else if (r < 242) g = 0.13 + 1.15 * bell((r - 208) / 0.97);
    else if (r > 581) g = 0.15 + 0.7 * Math.sin(r * 0.92) ** 2;
    grooves[i] = g;
  }

  // Broad and narrow strip lights reflected by opposite walls of the cut.
  const lights = new Float32Array(4097);
  for (let i = 0; i < lights.length; i++) {
    const a = (i * 360) / 4096 - 180;
    lights[i] =
      48 * bell((a + 137) / 22) +
      33 * bell((a + 143) / 6) +
      17 * bell((a + 119) / 10) +
      43 * bell((a - 42) / 24) +
      27 * bell((a - 37) / 5) +
      17 * bell((a - 52) / 8) +
      19 * bell((a - 144) / 17) +
      13 * bell((a + 35) / 20) +
      6 * bell((a + 51) / 4);
  }
  const textureMap = Float32Array.from({ length: 65536 }, noise);
  for (let y = 0, p = 0; y < size; y++) {
    const dy = ((y + 0.5) * 1200) / size - 600;
    for (let x = 0; x < size; x++, p += 4) {
      const dx = ((x + 0.5) * 1200) / size - 600;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r >= 600) continue;
      const a = Math.atan2(dy, dx) / Math.PI;
      const specular = lights[Math.round((a + 1) * 2048)];
      const tilt = -(dx + dy) / 850;
      let g = grooves[Math.round(r * 8)];
      // Widely spaced lead-out spiral around the label.
      if (r > 205 && r < 242) {
        const spiral = (r - a * 6 + 120) % 12;
        g += 0.92 * bell(spiral - 6);
      }
      const texture = textureMap[(p >>> 2) & 65535];
      const light = (g + 0.11 * texture) * (10 + specular * (1 + tilt * 0.09));
      let v = 6 + light + 3 * texture + 2 * tilt;
      let alpha = 255;
      if (r >= 591) {
        v = 5 + (78 + 65 * tilt + specular) * bell((r - 596) / 1.35) + (36 + specular) * bell(r - 591);
        alpha = Math.min(1, ((600 - r) * size) / 1200) * 255;
      } else if (print === 'work') {
        // Slightly metallic grooves over the black engraving. Keep the ink visible.
        alpha = 18 + light * 0.94 + 30 * Math.max(0, 1 - g);
        v = (255 * (light + 4)) / alpha;
      } else if (print === 'life') {
        alpha = light + 8 + 42 * Math.max(0, 1 - g);
        v = (255 * light) / alpha;
      }
      const tint = Math.min(1, specular / 46) * tilt;
      pixels[p] = v + 4 * tint;
      pixels[p + 1] = v + 0.6;
      pixels[p + 2] = v + 1.25 - 6 * tint;
      pixels[p + 3] = alpha;
    }
  }
  ctx.putImageData(film, 0, 0);
}
