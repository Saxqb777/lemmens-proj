import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './charts.css'

/* validated with the dataviz palette checker (light surface #fff):
   outcome  #0f7a4c · #62c08f · #1b7fb5  — all checks pass, relief via legend + table
   urgency  #cf4426 · #e9a93a · #2f8f63  — all checks pass, relief via labels */
export const OUTCOME_COLORS = ['#0f7a4c', '#62c08f', '#1b7fb5']
export const URGENCY_COLORS = ['#cf4426', '#e9a93a', '#2f8f63']
export const BAR = '#2e5248'
export const BAR_ACCENT = '#d6136e'

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(600)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** column with 4px rounded data-end, square at the baseline */
function colPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return ''
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`
}

function niceMax(v: number) {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => n <= x) ?? 10
  return m * p
}

export function Legend({ items }: { items: { label: string; color: string; value?: ReactNode }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label} className="legend__item">
          <i style={{ background: i.color }} />
          {i.label}
          {i.value !== undefined && <b className="mono">{i.value}</b>}
        </span>
      ))}
    </div>
  )
}

function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.max(8, Math.min(x, w - 8))
  return (
    <div className="tip" style={{ left, top: y, transform: `translate(${left > w - 190 ? '-100%' : left < 190 ? '0' : '-50%'}, -100%)` }}>
      {children}
    </div>
  )
}

/* ── weekly column chart with reference lines ───────── */
export function WeeklyColumns({
  labels,
  values,
  refs,
  fmt,
  tip,
  height = 230,
  unit,
}: {
  labels: string[]
  values: number[]
  refs?: { value: number; label: string; tone: 'muted' | 'ok' }[]
  fmt: (v: number) => string
  tip: (i: number) => ReactNode
  height?: number
  unit?: string
}) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hov, setHov] = useState<number | null>(null)
  const padL = 40, padR = 12, padT = 18, padB = 26
  const iw = Math.max(10, W - padL - padR)
  const ih = height - padT - padB
  const max = niceMax(Math.max(...values, ...(refs?.map((r) => r.value) ?? [0])) * 1.08)
  const ticks = [0, max / 4, max / 2, (max * 3) / 4, max]
  const band = iw / values.length
  const bw = Math.min(24, band * 0.55)
  const y = (v: number) => padT + ih - (v / max) * ih
  const last = values.length - 1
  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHov(null)}>
      <svg width={W} height={height} role="img" aria-label="Weekly column chart">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} className="chart__grid" />
            <text x={padL - 8} y={y(t) + 4} className="chart__tick" textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        {values.map((v, i) => {
          const x = padL + band * i + (band - bw) / 2
          return (
            <g key={i}>
              <rect x={padL + band * i} y={padT} width={band} height={ih} fill="transparent" onMouseEnter={() => setHov(i)} />
              <path d={colPath(x, y(v), bw, padT + ih - y(v))} fill={i === last ? BAR_ACCENT : BAR} opacity={hov === null || hov === i ? 1 : 0.45} style={{ pointerEvents: 'none' }} />
              {(i === last || i === 0) && (
                <text x={x + bw / 2} y={y(v) - 6} textAnchor="middle" className="chart__val">
                  {fmt(v)}
                  {unit}
                </text>
              )}
              <text x={padL + band * i + band / 2} y={height - 8} textAnchor="middle" className="chart__tick">
                {labels[i]}
              </text>
            </g>
          )
        })}
        {refs?.map((r) => (
          <g key={r.label} className={`chart__ref chart__ref--${r.tone}`}>
            <line x1={padL} x2={W - padR} y1={y(r.value)} y2={y(r.value)} />
            <text x={W - padR} y={y(r.value) - 6} textAnchor="end">
              {r.label}
            </text>
          </g>
        ))}
      </svg>
      {hov !== null && (
        <Tip x={padL + band * hov + band / 2} y={y(values[hov]) - 10} w={W}>
          {tip(hov)}
        </Tip>
      )}
    </div>
  )
}

/* ── stacked weekly columns ─────────────────────────── */
export function StackedColumns({
  labels,
  series,
  colors,
  height = 230,
  tip,
}: {
  labels: string[]
  series: number[][]
  colors: string[]
  height?: number
  tip: (i: number) => ReactNode
}) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hov, setHov] = useState<number | null>(null)
  const padL = 34, padR = 12, padT = 14, padB = 26
  const iw = Math.max(10, W - padL - padR)
  const ih = height - padT - padB
  const totals = labels.map((_, i) => series.reduce((a, s) => a + s[i], 0))
  const max = niceMax(Math.max(...totals) * 1.05)
  const band = iw / labels.length
  const bw = Math.min(24, band * 0.55)
  const y = (v: number) => padT + ih - (v / max) * ih
  const ticks = [0, max / 2, max]
  return (
    <div className="chart" ref={ref} onMouseLeave={() => setHov(null)}>
      <svg width={W} height={height} role="img" aria-label="Stacked weekly columns">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} className="chart__grid" />
            <text x={padL - 8} y={y(t) + 4} className="chart__tick" textAnchor="end">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) => {
          const x = padL + band * i + (band - bw) / 2
          let acc = 0
          const top = series.length - 1 - [...series].reverse().findIndex((s) => s[i] > 0)
          return (
            <g key={i} opacity={hov === null || hov === i ? 1 : 0.45}>
              <rect x={padL + band * i} y={padT} width={band} height={ih} fill="transparent" onMouseEnter={() => setHov(i)} />
              {series.map((s, si) => {
                const v = s[i]
                if (!v) return null
                const y0 = y(acc + v)
                const h = y(acc) - y(acc + v)
                acc += v
                const gap = si > 0 ? 2 : 0
                return si === top ? (
                  <path key={si} d={colPath(x, y0, bw, Math.max(0, h - gap))} fill={colors[si]} style={{ pointerEvents: 'none' }} />
                ) : (
                  <rect key={si} x={x} y={y0} width={bw} height={Math.max(0, h - gap)} fill={colors[si]} style={{ pointerEvents: 'none' }} />
                )
              })}
              <text x={padL + band * i + band / 2} y={height - 8} textAnchor="middle" className="chart__tick">
                {l}
              </text>
            </g>
          )
        })}
      </svg>
      {hov !== null && (
        <Tip x={padL + band * hov + band / 2} y={y(totals[hov]) - 10} w={W}>
          {tip(hov)}
        </Tip>
      )}
    </div>
  )
}

/* ── horizontal bars with labels at the tip ─────────── */
export function HBars({
  rows,
  max,
  fmt,
  accentIndex,
}: {
  rows: { label: ReactNode; value: number; note?: ReactNode; title?: string }[]
  max?: number
  fmt: (v: number) => string
  accentIndex?: number[]
}) {
  const m = max ?? niceMax(Math.max(...rows.map((r) => r.value)))
  return (
    <div className="hbars">
      {rows.map((r, i) => (
        <div key={i} className="hbars__row" title={r.title}>
          <div className="hbars__label">{r.label}</div>
          <div className="hbars__track">
            <i style={{ width: `${Math.max(0, Math.min(100, (r.value / m) * 100))}%`, background: accentIndex?.includes(i) ? BAR_ACCENT : BAR }} />
          </div>
          <div className="hbars__val mono">{fmt(r.value)}</div>
          {r.note && <div className="hbars__note">{r.note}</div>}
        </div>
      ))}
    </div>
  )
}

/* ── tall segmented bars (100% split) ───────────────── */
export function SplitBars({ rows, colors, names }: { rows: { label: ReactNode; parts: number[] }[]; colors: string[]; names: string[] }) {
  const [hov, setHov] = useState<string | null>(null)
  return (
    <div className="split">
      {rows.map((r, ri) => {
        const total = r.parts.reduce((a, b) => a + b, 0) || 1
        return (
          <div key={ri} className="split__row">
            <div className="split__label">{r.label}</div>
            <div className="split__bar" role="img" aria-label={names.map((n, i) => `${n} ${Math.round((r.parts[i] / total) * 100)}%`).join(', ')}>
              {r.parts.map((p, i) => {
                const pct = (p / total) * 100
                if (!p) return null
                const key = `${ri}-${i}`
                return (
                  <div
                    key={i}
                    className={`split__part ${hov && hov !== key ? 'is-dim' : ''}`}
                    style={{ width: `${pct}%`, background: colors[i], color: i === 1 ? '#2a1a00' : '#fff' }}
                    onMouseEnter={() => setHov(key)}
                    onMouseLeave={() => setHov(null)}
                    title={`${names[i]}: ${p} (${Math.round(pct)}%)`}
                  >
                    {pct >= 14 && <span className="mono">{Math.round(pct)}%</span>}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
