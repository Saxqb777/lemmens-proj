import { snapQuadPx, toGray } from "./edges";

// Cuts a card out of a photo and flattens it, even when the photo was taken at an angle.
// Corners are given as fractions of the photo (0..1), in order: top-left, top-right, bottom-right, bottom-left.

export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// A centred box shaped like a business card: used when the AI could not find the edges.
export function defaultQuad(photoAspect: number): Quad {
  const w = 0.84;
  const h = Math.min(0.84, (w * photoAspect) / 1.75);
  const x0 = (1 - w) / 2;
  const y0 = (1 - h) / 2;
  return [
    { x: x0, y: y0 },
    { x: x0 + w, y: y0 },
    { x: x0 + w, y: y0 + h },
    { x: x0, y: y0 + h },
  ];
}

// Turns the AI's 0..1000 points into a usable quad, or null if they make no sense.
export function quadFromAI(points: { x: number; y: number }[] | undefined | null): Quad | null {
  if (!points || points.length !== 4) return null;
  const q = points.map((p) => ({ x: clamp01(p.x / 1000), y: clamp01(p.y / 1000) })) as Quad;
  const area = Math.abs(polyArea(q));
  if (area < 0.02) return null;
  return q;
}

function polyArea(q: Quad) {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i];
    const n = q[(i + 1) % 4];
    a += p.x * n.y - n.x * p.y;
  }
  return a / 2;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

// Width/height of the card, measured on the photo in pixels.
export function quadAspect(q: Quad, photoW: number, photoH: number) {
  const px = q.map((p) => ({ x: p.x * photoW, y: p.y * photoH }));
  const w = (dist(px[0], px[1]) + dist(px[3], px[2])) / 2;
  const h = (dist(px[0], px[3]) + dist(px[1], px[2])) / 2;
  const r = w / Math.max(h, 1);
  // Business cards and ID cards sit between about 1.4 and 1.8; allow upright cards too.
  if (r >= 1) return Math.min(2, Math.max(1.3, r));
  return Math.min(0.8, Math.max(0.5, r));
}

// Solves for the 3x3 projective transform that maps the output rectangle onto the quad.
function homography(src: Pt[], dst: Pt[]) {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  // Gaussian elimination with partial pivoting.
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k];
    h[r] = s / A[r][r];
  }
  return [...h, 1];
}

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load the photo."));
    img.src = src;
  });
}

// Returns the flattened card as a JPEG, plus its width/height ratio.
export async function cutOut(photoSrc: string, q: Quad, longSide = 1400) {
  const img = await loadImage(photoSrc);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const src = document.createElement("canvas");
  src.width = W;
  src.height = H;
  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0);
  const sdata = sctx.getImageData(0, 0, W, H).data;

  const aspect = quadAspect(q, W, H);
  // Never blow the card up past the pixels the photo really has: that only adds blur.
  const cardPx = Math.max(Math.hypot((q[1].x - q[0].x) * W, (q[1].y - q[0].y) * H), Math.hypot((q[3].x - q[0].x) * W, (q[3].y - q[0].y) * H));
  longSide = Math.round(Math.min(longSide, Math.max(700, cardPx * 1.15)));
  const outW = Math.round(aspect >= 1 ? longSide : longSide * aspect);
  const outH = Math.round(aspect >= 1 ? longSide / aspect : longSide);
  const quadPx = q.map((p) => ({ x: p.x * W, y: p.y * H }));
  const m = homography(
    [
      { x: 0, y: 0 },
      { x: outW, y: 0 },
      { x: outW, y: outH },
      { x: 0, y: outH },
    ],
    quadPx,
  );

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const octx = out.getContext("2d")!;
  const odata = octx.createImageData(outW, outH);
  const d = odata.data;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const z = m[6] * x + m[7] * y + 1;
      const sx = (m[0] * x + m[1] * y + m[2]) / z;
      const sy = (m[3] * x + m[4] * y + m[5]) / z;
      // Bilinear sampling keeps text sharp.
      const x0 = Math.max(0, Math.min(W - 2, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(H - 2, Math.floor(sy)));
      const fx = Math.min(1, Math.max(0, sx - x0));
      const fy = Math.min(1, Math.max(0, sy - y0));
      const i00 = (y0 * W + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + W * 4;
      const i11 = i01 + 4;
      const o = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = sdata[i00 + c] * (1 - fx) + sdata[i10 + c] * fx;
        const bot = sdata[i01 + c] * (1 - fx) + sdata[i11 + c] * fx;
        d[o + c] = top * (1 - fy) + bot * fy;
      }
      d[o + 3] = 255;
    }
  }
  octx.putImageData(odata, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not cut out the card."))), "image/jpeg", 0.9));
  return { blob, url: URL.createObjectURL(blob), aspect: outW / outH };
}

// Moves a rough outline onto the card's real edges in the photo. Falls back to the rough outline side by side.
export async function snapQuad(photoSrc: string, q: Quad): Promise<Quad> {
  try {
    const img = await loadImage(photoSrc);
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const gray = toGray(ctx.getImageData(0, 0, w, h).data, w, h);
    const px = snapQuadPx(gray, q.map((p) => ({ x: p.x * w, y: p.y * h })));
    const out = px.map((p) => ({ x: clamp01(p.x / w), y: clamp01(p.y / h) })) as Quad;
    return Math.abs(polyArea(out)) > 0.02 ? out : q;
  } catch {
    return q;
  }
}
