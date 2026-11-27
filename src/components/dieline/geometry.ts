import type { PackTypeId } from '../../data/types'

/**
 * Every drawing is bottom-left anchored: x ∈ [0, w], y ∈ [-h, 0], units = mm.
 * That way a request and its standard spec share a corner, and any size
 * difference shows up on the right and top edges — where the handles live.
 */

export type Pt = [number, number]

export interface DimLine {
  key: string
  a: Pt
  b: Pt
  side: 'bottom' | 'left' | 'right' | 'top'
  /** extra distance from the drawing edge, in "tiers" (each tier ≈ 22px) */
  tier?: number
}

export interface Handle {
  key: string
  at: Pt
  axis: 'x' | 'y'
  /** +1: moving along +axis grows the dimension; -1: moving along -axis grows it */
  sign: 1 | -1
}

export interface Geom {
  w: number
  h: number
  cut: string
  fold: string
  detail: string
  /** optional fill-only region (foil, window, eyemark) */
  accent?: string
  dims: DimLine[]
  handles: Handle[]
  labels?: { at: Pt; text: string }[]
}

const f = (n: number) => +n.toFixed(2)
const poly = (pts: Pt[], close = true) => 'M' + pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L') + (close ? ' Z' : '')
const line = (a: Pt, b: Pt) => `M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])}`
const rrect = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2))
  return `M${f(x + r)},${f(y)} H${f(x + w - r)} A${f(r)},${f(r)} 0 0 1 ${f(x + w)},${f(y + r)} V${f(y + h - r)} A${f(r)},${f(r)} 0 0 1 ${f(x + w - r)},${f(y + h)} H${f(x + r)} A${f(r)},${f(r)} 0 0 1 ${f(x)},${f(y + h - r)} V${f(y + r)} A${f(r)},${f(r)} 0 0 1 ${f(x + r)},${f(y)} Z`
}
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${f(cx - rx)},${f(cy)} A${f(rx)},${f(ry)} 0 1 0 ${f(cx + rx)},${f(cy)} A${f(rx)},${f(ry)} 0 1 0 ${f(cx - rx)},${f(cy)} Z`

/* ── stand-up pouch: front view + side profile ───────── */
function pouch(d: Record<string, number>, o: Record<string, string>): Geom {
  const W = d.w, H = d.h, G = Math.max(d.g, 0)
  const top = -H
  const cut = poly([
    [0, top], [W, top], [W, top + 16], [W - 3, top + 18], [W, top + 20], [W, 0], [0, 0], [0, top + 20], [3, top + 18], [0, top + 16],
  ])
  const sealEnd = G > 0 ? -G * 0.5 : 0
  let detail = line([0, top + 10], [W, top + 10]) + line([8, top + 10], [8, sealEnd]) + line([W - 8, top + 10], [W - 8, sealEnd])
  if (o.closure === 'Zip') detail += line([8, top + 30], [W - 8, top + 30]) + line([8, top + 33.5], [W - 8, top + 33.5])
  let accent: string | undefined
  if (o.window === 'Clear window') {
    const ww = W * 0.46, wh = H * 0.28
    accent = rrect(W / 2 - ww / 2, -H * 0.32 - wh, ww, wh, 10)
  }
  const x0 = W + 28
  const pg = Math.max(G, 4)
  let fold = ''
  if (G > 0) fold += `M0,${f(-G * 0.55)} Q${f(W / 2)},${f(G * 0.1)} ${f(W)},${f(-G * 0.55)}`
  const cx = x0 + pg / 2
  const profile =
    `M${f(cx - 2)},${f(top)} L${f(cx + 2)},${f(top)} ` +
    `Q${f(x0 + pg * 0.86)},${f(-H * 0.42)} ${f(x0 + pg)},0 ` +
    `L${f(x0)},0 Q${f(x0 + pg * 0.14)},${f(-H * 0.42)} ${f(cx - 2)},${f(top)} Z`
  if (G > 0) fold += line([x0 + pg / 2, 0], [x0 + pg / 2, -G * 0.5])
  return {
    w: x0 + pg,
    h: H,
    cut: cut + profile,
    fold,
    detail,
    accent,
    dims: [
      { key: 'w', a: [0, 0], b: [W, 0], side: 'bottom' },
      { key: 'h', a: [0, top], b: [0, 0], side: 'left' },
      { key: 'g', a: [x0, 0], b: [x0 + pg, 0], side: 'bottom' },
    ],
    handles: [
      { key: 'w', at: [W, -H * 0.5], axis: 'x', sign: 1 },
      { key: 'h', at: [W * 0.5, top], axis: 'y', sign: -1 },
      { key: 'g', at: [x0 + pg, 0], axis: 'x', sign: 1 },
    ],
    labels: [
      { at: [W / 2, -H - 8], text: 'FRONT' },
      { at: [x0 + pg / 2, -H - 8], text: 'SIDE' },
    ],
  }
}

/* ── flow-wrap pillow pack: front view with crimp seals ─ */
function flowwrap(d: Record<string, number>): Geom {
  const C = d.c, W = d.w
  const crimp = Math.min(12, C * 0.12)
  const teeth = Math.max(4, Math.round(W / 4))
  const zig = (x: number, dir: 1 | -1): Pt[] => {
    const pts: Pt[] = []
    for (let i = 0; i <= teeth; i++) {
      const y = -W + (W * i) / teeth
      pts.push([x + (i % 2 ? dir * 1.6 : 0), y])
    }
    return pts
  }
  const right = zig(C, 1)
  const left = zig(0, -1).reverse()
  const cut = poly([...right, ...left])
  let detail = line([crimp, -W], [crimp, 0]) + line([C - crimp, -W], [C - crimp, 0])
  for (let x = 2; x < crimp - 1; x += 2) detail += line([x, -W + 1], [x, -1]) + line([C - x, -W + 1], [C - x, -1])
  const fold = line([crimp, -W / 2], [C - crimp, -W / 2])
  const accent = rrect(C - crimp - 10, -W + 3, 6, 4, 0.5)
  return {
    w: C,
    h: W,
    cut,
    fold,
    detail,
    accent,
    dims: [
      { key: 'c', a: [0, 0], b: [C, 0], side: 'bottom' },
      { key: 'w', a: [0, -W], b: [0, 0], side: 'left' },
    ],
    handles: [
      { key: 'c', at: [C, -W * 0.5], axis: 'x', sign: 1 },
      { key: 'w', at: [C * 0.5, -W], axis: 'y', sign: -1 },
    ],
    labels: [{ at: [C / 2, -W - 8], text: 'FRONT · FIN SEAL ON BACK' }],
  }
}

/* ── folding carton: flat dieline ───────────────────── */
function carton(d: Record<string, number>, o: Record<string, string>): Geom {
  const L = d.l, W = d.w, H = d.h
  const g = 14, tuck = 15
  const df = Math.min(W * 0.62, L * 0.5)
  const T = W + tuck
  const B = o.style === 'Crash-lock base' ? W * 0.78 : W + tuck
  const p1 = g, p2 = g + L, p3 = p2 + W, p4 = p3 + L, end = p4 + W
  const yT = -(B + H) // body top
  const yB = -B // body bottom
  const topY = yT - T
  const pts: Pt[] = []
  // top edge, left → right
  pts.push([p1, yT], [p2, yT])
  pts.push([p2, yT - 3], [p2 + 2, yT - df], [p3 - df * 0.55, yT - df], [p3, yT - 3], [p3, yT])
  pts.push([p3, yT - W], [p3 + 4, topY + 2], [p3 + 8, topY], [p4 - 8, topY], [p4 - 4, topY + 2], [p4, yT - W], [p4, yT])
  pts.push([p4, yT - 3], [p4 + df * 0.55, yT - df], [end - 2, yT - df], [end, yT - 3])
  pts.push([end, yB])
  const fold: string[] = [line([p1, yT], [p1, yB]), line([p2, yT], [p2, yB]), line([p3, yT], [p3, yB]), line([p4, yT], [p4, yB])]
  fold.push(line([p2, yT], [end, yT]), line([p3, yT - W], [p4, yT - W]))
  // bottom edge, right → left
  if (o.style === 'Crash-lock base') {
    const bh = B, sh = B * 0.8
    pts.push([end, yB + 3], [end - 3, yB + sh], [p4 + W * 0.3, yB + sh], [p4, yB + 3], [p4, yB])
    pts.push([p4, yB + bh], [p3 + L * 0.35, yB + bh], [p3, yB + 3], [p3, yB])
    pts.push([p3, yB + 3], [p2 + W * 0.7, yB + sh], [p2 + 3, yB + sh], [p2, yB + 3], [p2, yB])
    pts.push([p2, yB + bh], [p1 + L * 0.35, yB + bh], [p1, yB + 3], [p1, yB])
    fold.push(line([p1, yB], [end, yB]))
    fold.push(line([p1, yB], [p1 + L * 0.35, yB + bh]), line([p3, yB], [p3 + L * 0.35, yB + bh]))
  } else {
    pts.push([end - 2, yB + df], [p4 + df * 0.55, yB + df], [p4, yB + 3], [p4, yB])
    const lidOn3 = o.style === 'Straight tuck end'
    if (lidOn3) {
      pts.push([p4, yB + W], [p4 - 4, yB + W + tuck - 2], [p4 - 8, yB + W + tuck], [p3 + 8, yB + W + tuck], [p3 + 4, yB + W + tuck - 2], [p3, yB + W], [p3, yB])
      fold.push(line([p3, yB + W], [p4, yB + W]))
    } else pts.push([p3, yB])
    pts.push([p3, yB + 3], [p3 - df * 0.55, yB + df], [p2 + 2, yB + df], [p2, yB + 3], [p2, yB])
    if (!lidOn3) {
      pts.push([p2, yB + W], [p2 - 4, yB + W + tuck - 2], [p2 - 8, yB + W + tuck], [p1 + 8, yB + W + tuck], [p1 + 4, yB + W + tuck - 2], [p1, yB + W], [p1, yB])
      fold.push(line([p1, yB + W], [p2, yB + W]))
      fold.push(line([p1, yB], [p3, yB]), line([p4, yB], [end, yB]))
    } else {
      pts.push([p1, yB])
      fold.push(line([p2, yB], [end, yB]))
    }
  }
  // glue flap
  pts.push([p1, yB], [0, yB - 6], [0, yT + 6], [p1, yT])
  // shift so the lowest flap sits on y = 0
  const lowest = o.style === 'Crash-lock base' ? yB + B : yB + W + tuck
  const dy = -lowest
  const mv = (s: string) => s.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${x},${f(+y + dy)}`)
  const total = -(topY) + lowest
  const accent = o.finish === 'Matt lam + hot foil' ? rrect(p1 + L * 0.3, yT + H * 0.3 + dy, L * 0.4, Math.min(14, H * 0.12), 1) : undefined
  return {
    w: end,
    h: total,
    cut: mv(poly(pts)),
    fold: mv(fold.join('')),
    detail: '',
    accent,
    dims: [
      { key: 'l', a: [p1, 0], b: [p2, 0], side: 'bottom' },
      { key: 'w', a: [p2, 0], b: [p3, 0], side: 'bottom' },
      { key: 'h', a: [end, yT + dy], b: [end, yB + dy], side: 'right' },
    ],
    handles: [
      { key: 'l', at: [p2, yT + H * 0.5 + dy], axis: 'x', sign: 1 },
      { key: 'w', at: [p3, yT + H * 0.5 + dy], axis: 'x', sign: 1 },
      { key: 'h', at: [p1 + L * 0.5, yT + dy], axis: 'y', sign: -1 },
    ],
    labels: [{ at: [p3 + L / 2, yT + H / 2 + dy], text: 'BACK' }],
  }
}

/* ── rigid box: front view + top view ───────────────── */
function rigid(d: Record<string, number>, o: Record<string, string>): Geom {
  const L = d.l, W = d.w, H = d.h
  const gap = 26
  const ty = -H - gap // top view bottom edge
  const cut = rrect(0, -H, L, H, 1.5) + rrect(0, ty - W, L, W, 2)
  let detail = ''
  let fold = ''
  if (o.construction === 'Lid & base') detail += line([0, -H * 0.58], [L, -H * 0.58])
  if (o.construction === 'Magnetic book') {
    detail += line([0, -H + 2.5], [L, -H + 2.5])
    fold += line([0, -H * 0.3], [L, -H * 0.3])
    detail += line([L * 0.5 - 8, -H * 0.3 - 3], [L * 0.5 + 8, -H * 0.3 - 3])
  }
  if (o.construction === 'Drawer') {
    detail += `M${f(L / 2 - 9)},${f(-H * 0.5)} A9,9 0 0 0 ${f(L / 2 + 9)},${f(-H * 0.5)}`
    detail += line([3, -H + 3], [3, -3])
  }
  // top view: wall + insert
  const inset = 5
  detail += rrect(inset, ty - W + inset, L - inset * 2, W - inset * 2, 1.5)
  if (o.insert === 'PET tray') {
    const cols = Math.max(2, Math.round(L / 60)), rows = Math.max(1, Math.round(W / 60))
    const cw = (L - inset * 2 - 6) / cols, rh = (W - inset * 2 - 6) / rows
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++)
        detail += ellipse(inset + 3 + cw * (i + 0.5), ty - W + inset + 3 + rh * (j + 0.5), cw * 0.38, rh * 0.36)
  } else if (o.insert === 'Card divider') {
    const n = Math.max(1, Math.round(L / 90))
    for (let i = 1; i <= n; i++) fold += line([(L * i) / (n + 1), ty - W + inset], [(L * i) / (n + 1), ty - inset])
  }
  let accent: string | undefined
  if (o.finish !== 'None') accent = rrect(L * 0.32, -H * 0.85 + (o.construction === 'Magnetic book' ? H * 0.2 : 0), L * 0.36, Math.max(4, H * 0.18), 1)
  return {
    w: L,
    h: H + gap + W,
    cut,
    fold,
    detail,
    accent,
    dims: [
      { key: 'l', a: [0, 0], b: [L, 0], side: 'bottom' },
      { key: 'h', a: [0, -H], b: [0, 0], side: 'left' },
      { key: 'w', a: [0, ty - W], b: [0, ty], side: 'left' },
    ],
    handles: [
      { key: 'l', at: [L, -H * 0.5], axis: 'x', sign: 1 },
      { key: 'h', at: [L * 0.82, -H], axis: 'y', sign: -1 },
      { key: 'w', at: [L * 0.5, ty - W], axis: 'y', sign: -1 },
    ],
    labels: [
      { at: [L / 2, -H - 7], text: 'FRONT' },
      { at: [L / 2, ty - W - 7], text: 'TOP' },
    ],
  }
}

/* ── thermoformed tray: top view + section ──────────── */
const CAV: Record<string, [number, number]> = { '1': [1, 1], '4': [2, 2], '6': [3, 2], '9': [3, 3], '12': [4, 3] }
function tray(d: Record<string, number>, o: Record<string, string>): Geom {
  const L = d.l, W = d.w, D = d.d
  const gap = 24
  const ty = -D - gap
  const fl = 7
  const cut = rrect(0, ty - W, L, W, 9)
  let detail = rrect(fl, ty - W + fl, L - fl * 2, W - fl * 2, 6)
  const [c, r] = CAV[o.cavities] ?? [1, 1]
  const cw = (L - fl * 2 - 4) / c, rh = (W - fl * 2 - 4) / r
  for (let i = 0; i < c; i++)
    for (let j = 0; j < r; j++) detail += rrect(fl + 2 + cw * i + 2, ty - W + fl + 2 + rh * j + 2, cw - 4, rh - 4, Math.min(cw, rh) * 0.28)
  let fold = ''
  if (o.lid === 'Hinged clamshell') fold += line([4, ty - W], [L - 4, ty - W])
  // section
  const dr = Math.min(6, D * 0.25)
  const section = poly([[0, -D], [fl, -D], [fl + dr, 0], [L - fl - dr, 0], [L - fl, -D], [L, -D]], false)
  if (o.lid === 'Film seal') detail += line([0, -D - 1.2], [L, -D - 1.2])
  return {
    w: L,
    h: D + gap + W,
    cut: cut + section,
    fold,
    detail,
    dims: [
      { key: 'l', a: [0, 0], b: [L, 0], side: 'bottom' },
      { key: 'd', a: [L, -D], b: [L, 0], side: 'right' },
      { key: 'w', a: [0, ty - W], b: [0, ty], side: 'left' },
    ],
    handles: [
      { key: 'l', at: [L, ty - W * 0.5], axis: 'x', sign: 1 },
      { key: 'w', at: [L * 0.5, ty - W], axis: 'y', sign: -1 },
      { key: 'd', at: [L * 0.5, -D], axis: 'y', sign: -1 },
    ],
    labels: [
      { at: [L / 2, ty - W - 7], text: 'TOP' },
      { at: [L / 2, -D - 7], text: 'SECTION' },
    ],
  }
}

/* ── label: shape with bleed + safe area ────────────── */
function label(d: Record<string, number>, o: Record<string, string>): Geom {
  const W = d.w, H = d.h
  const shape = (x: number, y: number, w: number, h: number) =>
    o.shape === 'Oval' ? ellipse(x + w / 2, y + h / 2, w / 2, h / 2) : rrect(x, y, w, h, o.shape === 'Rounded rectangle' ? Math.min(8, h * 0.18) : 0.6)
  const cut = shape(0, -H, W, H)
  const bleed = shape(-3, -H - 3, W + 6, H + 6)
  const safe = shape(3, -H + 3, W - 6, H - 6)
  return {
    w: W,
    h: H,
    cut,
    fold: safe,
    detail: bleed,
    accent: o.finish === 'Hot foil' ? rrect(W * 0.12, -H * 0.72, W * 0.3, H * 0.22, 1) : undefined,
    dims: [
      { key: 'w', a: [0, 0], b: [W, 0], side: 'bottom' },
      { key: 'h', a: [0, -H], b: [0, 0], side: 'left' },
    ],
    handles: [
      { key: 'w', at: [W, -H * 0.5], axis: 'x', sign: 1 },
      { key: 'h', at: [W * 0.5, -H], axis: 'y', sign: -1 },
    ],
    labels: [{ at: [W / 2, -H - 9], text: 'CUT · BLEED 3 MM · SAFE 3 MM' }],
  }
}

/* ── shipper: regular slotted container, flat ───────── */
function shipper(d: Record<string, number>, o: Record<string, string>): Geom {
  const L = d.l, W = d.w, H = d.h
  const F = W / 2
  const glue = 35, s = 3
  const xs = [0, L, L + W, 2 * L + W, 2 * L + 2 * W]
  const end = xs[4]
  const top = -(H + 2 * F), bodyT = -(H + F), bodyB = -F
  const pts: Pt[] = [[0, bodyT], [0, top]]
  for (let i = 1; i < 4; i++) pts.push([xs[i] - s, top], [xs[i] - s, bodyT], [xs[i] + s, bodyT], [xs[i] + s, top])
  pts.push([end, top], [end, bodyT], [end + glue, bodyT + 8], [end + glue, bodyB - 8], [end, bodyB], [end, 0])
  for (let i = 3; i >= 1; i--) pts.push([xs[i] + s, 0], [xs[i] + s, bodyB], [xs[i] - s, bodyB], [xs[i] - s, 0])
  pts.push([0, 0], [0, bodyB])
  let fold = line([0, bodyT], [end, bodyT]) + line([0, bodyB], [end, bodyB])
  for (let i = 1; i <= 4; i++) fold += line([xs[i], bodyT], [xs[i], bodyB])
  let accent: string | undefined
  if (o.print !== 'Plain') accent = rrect(L * 0.25, bodyT + H * 0.3, L * 0.5, Math.min(40, H * 0.22), 2)
  const detail = o.board === '5-ply BC flute' ? line([end + 4, bodyT + 10], [end + 4, bodyB - 10]) : ''
  return {
    w: end + glue,
    h: H + 2 * F,
    cut: poly(pts),
    fold,
    detail,
    accent,
    dims: [
      { key: 'l', a: [0, 0], b: [L, 0], side: 'bottom' },
      { key: 'w', a: [L, 0], b: [L + W, 0], side: 'bottom' },
      { key: 'h', a: [0, bodyT], b: [0, bodyB], side: 'left' },
    ],
    handles: [
      { key: 'l', at: [L, -F - H * 0.5], axis: 'x', sign: 1 },
      { key: 'w', at: [L + W, -F - H * 0.5], axis: 'x', sign: 1 },
      { key: 'h', at: [L * 0.5, bodyT], axis: 'y', sign: -1 },
    ],
    labels: [{ at: [L + W + L / 2, bodyT + H * 0.5], text: 'SIDE B' }],
  }
}

export function geometry(type: PackTypeId, dims: Record<string, number>, opts: Record<string, string>): Geom {
  switch (type) {
    case 'pouch':
      return pouch(dims, opts)
    case 'flowwrap':
      return flowwrap(dims)
    case 'carton':
      return carton(dims, opts)
    case 'rigid':
      return rigid(dims, opts)
    case 'tray':
      return tray(dims, opts)
    case 'label':
      return label(dims, opts)
    case 'shipper':
      return shipper(dims, opts)
  }
}
