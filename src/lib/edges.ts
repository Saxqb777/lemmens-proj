// Snaps a rough card outline (from the AI) onto the real edges visible in the photo.
// Works on a grayscale copy of the photo. Pure maths, no browser APIs, so it can be tested anywhere.

export type P = { x: number; y: number };
type Gray = { data: Float32Array; w: number; h: number };
type Cand = { x: number; y: number; g: number; sign: number; sample: number };
type Line = { p: P; d: P }; // a point on the line and its unit direction

function at(img: Gray, x: number, y: number) {
  const xi = Math.max(0, Math.min(img.w - 2, Math.floor(x)));
  const yi = Math.max(0, Math.min(img.h - 2, Math.floor(y)));
  const fx = Math.min(1, Math.max(0, x - xi));
  const fy = Math.min(1, Math.max(0, y - yi));
  const i = yi * img.w + xi;
  const d = img.data;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + img.w] * (1 - fx) + d[i + img.w + 1] * fx) * fy;
}

const sub = (a: P, b: P) => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: P) => Math.hypot(a.x, a.y);
const unit = (a: P) => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};

// Strong brightness steps across the side, in a band around where the AI put it.
function candidates(img: Gray, a: P, b: P, out: P, band: number) {
  const d = unit(sub(b, a));
  const n = out;
  const found: Cand[] = [];
  const SAMPLES = 44;
  for (let k = 0; k < SAMPLES; k++) {
    const t = 0.07 + (0.86 * k) / (SAMPLES - 1);
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const prof: number[] = [];
    for (let s = -band; s <= band; s++) {
      let g = 0;
      // Average a few pixels along the side so print and noise count less than a long straight edge.
      for (let u = -3; u <= 3; u++) {
        const qx = p.x + n.x * s + d.x * u;
        const qy = p.y + n.y * s + d.y * u;
        g += at(img, qx + n.x * 1.5, qy + n.y * 1.5) - at(img, qx - n.x * 1.5, qy - n.y * 1.5);
      }
      prof.push(g / 7);
    }
    // Keep the three strongest local peaks.
    const peaks: { s: number; g: number }[] = [];
    for (let i = 1; i < prof.length - 1; i++) {
      const v = Math.abs(prof[i]);
      if (v >= Math.abs(prof[i - 1]) && v >= Math.abs(prof[i + 1]) && v > 6) peaks.push({ s: i - band, g: prof[i] });
    }
    peaks.sort((x, y) => Math.abs(y.g) - Math.abs(x.g));
    for (const pk of peaks.slice(0, 3)) {
      found.push({ x: p.x + n.x * pk.s, y: p.y + n.y * pk.s, g: Math.abs(pk.g), sign: Math.sign(pk.g), sample: k });
    }
  }
  return { found, samples: SAMPLES };
}

const distToLine = (c: P, l: Line) => Math.abs((c.x - l.p.x) * l.d.y - (c.y - l.p.y) * l.d.x);

// Best straight line through the candidates (RANSAC), then a least-squares refit.
function fitLine(cands: Cand[], samples: number, dir: P, seed: number): Line | null {
  if (cands.length < 6) return null;
  let rnd = seed;
  const rand = () => {
    rnd = (rnd * 1103515245 + 12345) & 0x7fffffff;
    return rnd / 0x7fffffff;
  };
  let best: { score: number; inl: Cand[] } = { score: 0, inl: [] };
  for (let it = 0; it < 400; it++) {
    const a = cands[Math.floor(rand() * cands.length)];
    const b = cands[Math.floor(rand() * cands.length)];
    if (a.sample === b.sample || a.sign !== b.sign) continue;
    const d = unit(sub(b, a));
    if (Math.abs(d.x * dir.x + d.y * dir.y) < Math.cos((12 * Math.PI) / 180)) continue;
    const line = { p: a, d };
    const inl = cands.filter((c) => c.sign === a.sign && distToLine(c, line) < 1.6);
    const covered = new Set(inl.map((c) => c.sample)).size;
    const score = covered * 10 + inl.reduce((s, c) => s + c.g, 0) / 50;
    if (score > best.score) best = { score, inl };
  }
  const covered = new Set(best.inl.map((c) => c.sample)).size;
  if (covered < samples * 0.4) return null;
  // Total least squares on the inliers.
  const pts = best.inl;
  const mx = pts.reduce((s, c) => s + c.x, 0) / pts.length;
  const my = pts.reduce((s, c) => s + c.y, 0) / pts.length;
  let sxx = 0, sxy = 0, syy = 0;
  for (const c of pts) {
    sxx += (c.x - mx) ** 2;
    sxy += (c.x - mx) * (c.y - my);
    syy += (c.y - my) ** 2;
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { p: { x: mx, y: my }, d: { x: Math.cos(ang), y: Math.sin(ang) } };
}

function intersect(l1: Line, l2: Line): P | null {
  const den = l1.d.x * l2.d.y - l1.d.y * l2.d.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((l2.p.x - l1.p.x) * l2.d.y - (l2.p.y - l1.p.y) * l2.d.x) / den;
  return { x: l1.p.x + l1.d.x * t, y: l1.p.y + l1.d.y * t };
}

/** quad in pixels (TL, TR, BR, BL). Returns the snapped quad in pixels; sides it cannot find stay as they were. */
export function snapQuadPx(img: Gray, quad: P[]): P[] {
  const c = { x: quad.reduce((s, p) => s + p.x, 0) / 4, y: quad.reduce((s, p) => s + p.y, 0) / 4 };
  const size = Math.max(len(sub(quad[1], quad[0])), len(sub(quad[3], quad[0])));
  const band = Math.round(Math.max(8, size * 0.07));
  const lines: (Line | null)[] = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const dir = unit(sub(b, a));
    let n = { x: dir.y, y: -dir.x };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if ((mid.x - c.x) * n.x + (mid.y - c.y) * n.y < 0) n = { x: -n.x, y: -n.y };
    const { found, samples } = candidates(img, a, b, n, band);
    lines.push(fitLine(found, samples, dir, 7 + i * 31) ?? { p: a, d: dir });
  }
  // Corner i sits where side (i-1) meets side i.
  const out = quad.map((orig, i) => {
    const p = intersect(lines[(i + 3) % 4]!, lines[i]!);
    if (!p || len(sub(p, orig)) > band * 1.6) return orig;
    return p;
  });
  return out;
}

/** Builds the grayscale copy from RGBA pixels, shrinking so the long side is at most `max`. */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, channels = 4): Gray {
  const data = new Float32Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += channels) data[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return { data, w, h };
}
