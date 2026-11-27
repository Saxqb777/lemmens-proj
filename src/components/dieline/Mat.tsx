import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PACK_BY_ID } from '../../data/catalog'
import type { MatchStatus, PackTypeId } from '../../data/types'
import { geometry, type DimLine, type Geom, type Handle } from './geometry'
import './mat.css'

interface Shape {
  dims: Record<string, number>
  opts: Record<string, string>
}

export interface MatProps {
  type: PackTypeId
  dims: Record<string, number>
  opts: Record<string, string>
  ghost?: Shape | null
  status?: MatchStatus | 'idle'
  diffKeys?: Set<string>
  editable?: boolean
  onDim?: (key: string, value: number) => void
  snap?: Record<string, number>
  compact?: boolean
  header?: ReactNode
  footer?: ReactNode
  className?: string
  padding?: { l: number; r: number; t: number; b: number }
}

type Box = { x: number; y: number; w: number; h: number }

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

/** eases the viewBox toward its target so the drawing glides when sizes change */
function useEasedBox(target: Box, frozen: boolean) {
  const [box, setBox] = useState(target)
  const cur = useRef(target)
  const raf = useRef(0)
  const first = useRef(true)
  useEffect(() => {
    if (frozen) return
    if (first.current || reduced()) {
      first.current = false
      cur.current = target
      setBox(target)
      return
    }
    cancelAnimationFrame(raf.current)
    const step = () => {
      const c = cur.current
      const n = {
        x: c.x + (target.x - c.x) * 0.18,
        y: c.y + (target.y - c.y) * 0.18,
        w: c.w + (target.w - c.w) * 0.18,
        h: c.h + (target.h - c.h) * 0.18,
      }
      const done = Math.abs(n.w - target.w) < 0.05 && Math.abs(n.x - target.x) < 0.05 && Math.abs(n.y - target.y) < 0.05
      cur.current = done ? target : n
      setBox(cur.current)
      if (!done) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [target.x, target.y, target.w, target.h, frozen]) // eslint-disable-line react-hooks/exhaustive-deps
  return box
}

export function Mat({
  type,
  dims,
  opts,
  ghost,
  status = 'idle',
  diffKeys,
  editable,
  onDim,
  snap,
  compact,
  header,
  footer,
  className,
  padding,
}: MatProps) {
  const [wrapRef, size] = useSize<HTMLDivElement>()
  const req = useMemo(() => geometry(type, dims, opts), [type, dims, opts])
  const gh = useMemo(() => (ghost ? geometry(type, ghost.dims, ghost.opts) : null), [type, ghost])
  const [drag, setDrag] = useState<null | { key: string; val: number }>(null)
  const dragRef = useRef<null | { h: Handle; start: number; x: number; y: number; s: number }>(null)

  const wmm = Math.max(req.w, gh?.w ?? 0)
  const hmm = Math.max(req.h, gh?.h ?? 0)
  const pad = padding ?? (compact ? { l: 14, r: 14, t: 14, b: 14 } : { l: 84, r: 64, t: 64, b: 84 })
  const W = Math.max(size.w, 1)
  const H = Math.max(size.h, 1)
  const sFit = Math.min((W - pad.l - pad.r) / wmm, (H - pad.t - pad.b) / hmm)
  const s = Math.max(0.05, Math.min(sFit, compact ? 99 : 5.5))
  const ex = (W - pad.l - pad.r - wmm * s) / 2
  const ey = (H - pad.t - pad.b - hmm * s) / 2
  const target: Box = { x: -(pad.l + ex) / s, y: -hmm - (pad.t + ey) / s, w: W / s, h: H / s }
  const box = useEasedBox(target, !!drag)
  const k = box.w / W // mm per px

  const pt = PACK_BY_ID[type]
  const fieldOf = (key: string) => pt.dims.find((d) => d.key === key)

  const onDown = (h: Handle) => (e: React.PointerEvent) => {
    if (!editable || !onDim) return
    e.preventDefault()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    dragRef.current = { h, start: dims[h.key], x: e.clientX, y: e.clientY, s: 1 / k }
    setDrag({ key: h.key, val: dims[h.key] })
  }
  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d || !onDim) return
    const dpx = d.h.axis === 'x' ? e.clientX - d.x : e.clientY - d.y
    const field = fieldOf(d.h.key)
    let v = d.start + (dpx / d.s) * d.h.sign
    if (field) v = Math.max(field.min, Math.min(field.max, v))
    const std = snap?.[d.h.key]
    const snapMm = Math.max(3, 7 / d.s)
    v = std !== undefined && Math.abs(v - std) <= snapMm ? std : Math.round(v)
    if (v !== dims[d.h.key]) {
      onDim(d.h.key, v)
      if (std !== undefined && v === std && 'vibrate' in navigator) navigator.vibrate?.(8)
    }
    setDrag({ key: d.h.key, val: v })
  }
  const onUp = () => {
    dragRef.current = null
    setDrag(null)
  }
  const onKey = (h: Handle) => (e: React.KeyboardEvent) => {
    if (!editable || !onDim) return
    const step = e.shiftKey ? 10 : 1
    const grow = h.axis === 'x' ? (h.sign > 0 ? 'ArrowRight' : 'ArrowLeft') : h.sign > 0 ? 'ArrowDown' : 'ArrowUp'
    const shrink = h.axis === 'x' ? (h.sign > 0 ? 'ArrowLeft' : 'ArrowRight') : h.sign > 0 ? 'ArrowUp' : 'ArrowDown'
    const field = fieldOf(h.key)
    let v = dims[h.key]
    if (e.key === grow) v += step
    else if (e.key === shrink) v -= step
    else return
    e.preventDefault()
    if (field) v = Math.max(field.min, Math.min(field.max, v))
    onDim(h.key, v)
  }

  const marks = compact
    ? []
    : ([
        [-30 * k, -hmm - 30 * k],
        [wmm + 30 * k, -hmm - 30 * k],
        [-30 * k, 30 * k],
        [wmm + 30 * k, 30 * k],
      ] as [number, number][])

  const ready = size.w > 2
  return (
    <div className={`mat mat--${status} ${compact ? 'mat--compact' : ''} ${drag ? 'is-dragging' : ''} ${className ?? ''}`}>
      {header}
      <div className="mat__stage" ref={wrapRef}>
        {ready && (
          <svg
            className="mat__svg"
            viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            role="img"
            aria-label={`${pt.name} drawing, ${pt.dims.map((d) => `${d.label} ${dims[d.key]} millimetres`).join(', ')}`}
          >
            <defs>
              <pattern id={`g10-${type}`} width="10" height="10" patternUnits="userSpaceOnUse" x="0" y="0">
                <path d="M10,0 L0,0 L0,10" className="mat__grid" />
              </pattern>
              <pattern id={`g50-${type}`} width="50" height="50" patternUnits="userSpaceOnUse" x="0" y="0">
                <path d="M50,0 L0,0 L0,50" className="mat__grid mat__grid--major" />
              </pattern>
            </defs>
            <rect x={box.x - 200} y={box.y - 200} width={box.w + 400} height={box.h + 400} fill={`url(#g10-${type})`} />
            {!compact && <rect x={box.x - 200} y={box.y - 200} width={box.w + 400} height={box.h + 400} fill={`url(#g50-${type})`} />}

            {gh && status !== 'standard' && (
              <g className="mat__ghost">
                <path d={gh.cut} />
                <path d={gh.fold} />
              </g>
            )}

            <g className="mat__req">
              {req.accent && <path className="mat__accent" d={req.accent} />}
              <path className="mat__detail" d={req.detail} />
              <path className="mat__fold" d={req.fold} />
              <path className="mat__cut" d={req.cut} />
            </g>

            {!compact && req.labels?.map((l, i) => (
              <text key={i} x={l.at[0]} y={l.at[1]} className="mat__viewlabel" style={{ fontSize: 9.5 * k, letterSpacing: 1.4 * k }}>
                {l.text}
              </text>
            ))}

            {!compact && <Dims g={req} k={k} wmm={wmm} dims={dims} snap={snap} diffKeys={diffKeys} dragKey={drag?.key} />}

            {marks.map(([x, y], i) => (
              <g key={i} className="mat__reg" transform={`translate(${x} ${y})`}>
                <circle r={7.5 * k} />
                <path d={`M${-12 * k},0 L${12 * k},0 M0,${-12 * k} L0,${12 * k}`} />
              </g>
            ))}

            {editable &&
              req.handles.map((h) => {
                const isStd = snap?.[h.key] !== undefined && dims[h.key] === snap[h.key]
                const active = drag?.key === h.key
                const field = fieldOf(h.key)
                return (
                  <g
                    key={h.key}
                    className={`mat__handle ${active ? 'is-active' : ''} ${isStd ? 'is-std' : ''}`}
                    transform={`translate(${h.at[0]} ${h.at[1]})`}
                    onPointerDown={onDown(h)}
                    onKeyDown={onKey(h)}
                    tabIndex={0}
                    role="slider"
                    aria-label={`${field?.label ?? h.key} — drag or use arrow keys`}
                    aria-valuenow={dims[h.key]}
                    aria-valuemin={field?.min}
                    aria-valuemax={field?.max}
                    style={{ cursor: h.axis === 'x' ? 'ew-resize' : 'ns-resize' }}
                  >
                    <circle className="mat__handle-hit" r={18 * k} />
                    <circle className="mat__handle-dot" r={(active ? 8 : 6.5) * k} />
                    <path
                      className="mat__handle-arrows"
                      d={
                        h.axis === 'x'
                          ? `M${-2.6 * k},${-2.4 * k} L${-4.6 * k},0 L${-2.6 * k},${2.4 * k} M${2.6 * k},${-2.4 * k} L${4.6 * k},0 L${2.6 * k},${2.4 * k}`
                          : `M${-2.4 * k},${-2.6 * k} L0,${-4.6 * k} L${2.4 * k},${-2.6 * k} M${-2.4 * k},${2.6 * k} L0,${4.6 * k} L${2.4 * k},${2.6 * k}`
                      }
                    />
                    {active && (
                      <g transform={`translate(${h.axis === 'x' ? 16 * k : 0} ${h.axis === 'y' ? -18 * k : -16 * k})`}>
                        <rect
                          className={`mat__tip ${isStd ? 'is-std' : ''}`}
                          x={h.axis === 'x' ? 0 : -46 * k}
                          y={-11 * k}
                          width={92 * k}
                          height={20 * k}
                          rx={4 * k}
                        />
                        <text
                          className="mat__tiptext"
                          x={h.axis === 'x' ? 46 * k : 0}
                          y={3.4 * k}
                          style={{ fontSize: 10.5 * k }}
                        >
                          {isStd ? `STANDARD ${dims[h.key]}` : `${dims[h.key]} MM`}
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}
          </svg>
        )}
      </div>
      {footer}
    </div>
  )
}

function Dims({
  g,
  k,
  wmm,
  dims,
  snap,
  diffKeys,
  dragKey,
}: {
  g: Geom
  k: number
  wmm: number
  dims: Record<string, number>
  snap?: Record<string, number>
  diffKeys?: Set<string>
  dragKey?: string
}) {
  void wmm
  return (
    <g className="mat__dims">
      {g.dims.map((dl: DimLine) => {
        const off = (26 + (dl.tier ?? 0) * 24) * k
        const v = dims[dl.key]
        const std = snap?.[dl.key]
        const diff = diffKeys?.has(dl.key) && std !== undefined && std !== v
        const lbl = diff ? `${v} → ${std}` : `${v}`
        const tw = (lbl.length * 6.6 + 12) * k
        const th = 16 * k
        const ar = 4.5 * k
        let a = dl.a, b = dl.b
        let ext = ''
        let tx = 0, ty = 0, vert = false
        if (dl.side === 'bottom') {
          const y = Math.max(a[1], b[1]) + off
          ext = `M${a[0]},${a[1] + 4 * k} L${a[0]},${y + 5 * k} M${b[0]},${b[1] + 4 * k} L${b[0]},${y + 5 * k}`
          a = [a[0], y]
          b = [b[0], y]
          tx = (a[0] + b[0]) / 2
          ty = y
        } else if (dl.side === 'left' || dl.side === 'right') {
          const x = dl.side === 'left' ? Math.min(a[0], b[0]) - off : Math.max(a[0], b[0]) + off
          const s = dl.side === 'left' ? -1 : 1
          ext = `M${a[0] + s * 4 * k},${a[1]} L${x + s * 5 * k},${a[1]} M${b[0] + s * 4 * k},${b[1]} L${x + s * 5 * k},${b[1]}`
          a = [x, a[1]]
          b = [x, b[1]]
          tx = x
          ty = (a[1] + b[1]) / 2
          vert = true
        }
        const arrows = vert
          ? `M${a[0] - ar * 0.6},${a[1] + ar} L${a[0]},${a[1]} L${a[0] + ar * 0.6},${a[1] + ar} M${b[0] - ar * 0.6},${b[1] - ar} L${b[0]},${b[1]} L${b[0] + ar * 0.6},${b[1] - ar}`
          : `M${a[0] + ar},${a[1] - ar * 0.6} L${a[0]},${a[1]} L${a[0] + ar},${a[1] + ar * 0.6} M${b[0] - ar},${b[1] - ar * 0.6} L${b[0]},${b[1]} L${b[0] - ar},${b[1] + ar * 0.6}`
        return (
          <g key={dl.key} className={`mat__dim ${diff ? 'is-diff' : ''} ${dragKey === dl.key ? 'is-live' : ''}`}>
            <path className="mat__dimext" d={ext} />
            <path className="mat__dimline" d={`M${a[0]},${a[1]} L${b[0]},${b[1]}`} />
            <path className="mat__dimline" d={arrows} />
            <rect className="mat__dimpill" x={tx - tw / 2} y={ty - th / 2} width={tw} height={th} rx={3 * k} />
            <text className="mat__dimtext" x={tx} y={ty + 3.6 * k} style={{ fontSize: 10.5 * k }}>
              {lbl}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** small line drawing for tiles and lists — same geometry, no chrome */
export function PackGlyph({
  type,
  dims,
  opts,
  size = 56,
  className,
}: {
  type: PackTypeId
  dims: Record<string, number>
  opts: Record<string, string>
  size?: number
  className?: string
}) {
  const g = useMemo(() => geometry(type, dims, opts), [type, dims, opts])
  const m = Math.max(g.w, g.h) * 0.06
  return (
    <svg
      className={`glyph ${className ?? ''}`}
      width={size}
      height={size}
      viewBox={`${-m - (Math.max(g.w, g.h) - g.w) / 2} ${-g.h - m - (Math.max(g.w, g.h) - g.h) / 2} ${Math.max(g.w, g.h) + 2 * m} ${Math.max(g.w, g.h) + 2 * m}`}
      aria-hidden
    >
      {g.accent && <path className="glyph__accent" d={g.accent} />}
      <path className="glyph__detail" d={g.detail} />
      <path className="glyph__fold" d={g.fold} />
      <path className="glyph__cut" d={g.cut} />
    </svg>
  )
}
